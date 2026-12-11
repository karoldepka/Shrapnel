// Shrapnel server – Snapshots, the bots, and the WebSocket server (joining, player messages, leaving).
'use strict';

const r1 = (v) => Math.round(v * 10) / 10;

function snapshot() {
  const ps = [];
  for (const p of players.values()) {
    if (!p.joined) continue;
    ps.push({
      id: p.id, n: p.name, c: p.color, sk: p.skin || 0, al: p.alive ? 1 : 0, hp: Math.max(0, Math.round(p.hp)), mh: p.maxHp || C.MAX_HP,
      x: r1(p.x), y: r1(p.y), vx: r1(p.vx), vy: r1(p.vy), a: r1(p.aim * 100) / 100, w: p.weapon,
      ch: Math.round(p.charge * 100) / 100, f: p.facing, r: p.alive ? p.rope : null, k: p.kills, d: p.deaths, b: p.bot ? 1 : 0, gm: p.gems, lz: p.alive ? p.beam : null, ht: heatInfo(p), fl: p.alive && p.flameOn ? 1 : 0, jt: p.alive && p.jet ? 1 : 0, fu: Math.round((p.fuel ?? 1) * 100) / 100, bn: p.alive && p.burnT > 0 ? 1 : 0, le: Math.round((p.laserEnergy ?? 1) * 100) / 100,
      tm: p.team, am: Math.round(p.armor || 0), st: p.streak || 0, cp: p.caps || 0, kh: mode === 'koth' ? Math.floor(p.hill || 0) : undefined, pw: p.alive && p.pw ? p.pw : 0, pt: p.pw ? Math.max(0, Math.round((p.pwUntil - now()) / 100) / 10) : 0,
      sb: bubbleOn(p) ? Math.round((p.bubbleUntil - now()) / 100) / 10 : 0, sd: p.alive && p.defOn ? 1 : 0, ln: lanceOn(p) ? p.lanceDir : 0, bz: berserkOn(p) ? Math.round((p.bersUntil - now()) / 100) / 10 : 0, bd: Math.round((bonusStats(p).dmg - 1) * 100), se: Math.round((p.defEnergy ?? 1) * 100) / 100,
    });
  }
  return {
    t: 'snap',
    p: ps,
    pr: projectiles.map((q) => [q.id, q.type === 'vortexDone' ? 'vortex' : q.type, r1(q.x), r1(q.y), r1(q.vx), r1(q.vy), q.fuse ? r1(q.fuse - q.age) : -1, q.owner, q.flag || 0, ...(q.type === 'axe' && q.stuck ? [Math.round(q.rot * 100) / 100] : [])]),
    cr: crates.map((c) => [c.id, r1(c.x), r1(c.y), c.landed ? 1 : 0]),
    gm: S.hasGems(mode) ? gems.map((g) => [g.id, r1(g.x), r1(g.y), g.v, g.embedded ? 1 : 0, g.spill ? 1 : 0, g.chute ? 1 : 0]) : null,
    fg: mode === 'ctf' ? flags.map((f) => [f.team, r1(f.x), r1(f.y), f.carrier, f.home ? 1 : 0, r1(f.hx), r1(f.hy)]) : null,
    ts: S.isTeamMode(mode) ? teamScore : null,
    ...modeSnapshot(),
    ar: armors.filter((a) => !a.taken).map((a) => [a.id, r1(a.x), r1(a.y)]),
    pu: powers.filter((a) => !a.taken).map((a) => [a.id, r1(a.x), r1(a.y), a.kind]),
    br: barrels.map((b) => [b.id, r1(b.x), r1(b.y), b.boomAt ? 1 : 0]),
    pz: pausedAt ? pausedBy : 0,
    ev: event ? [event.k, Math.round((event.until - now()) / 100) / 10] : 0,
    rb: rollers.length ? rollers.map((b) => [b.id, r1(b.x), r1(b.y), r1(b.r), Math.round(b.rot * 100) / 100]) : undefined,
    sn: sentries.length ? sentries.map((s) => [s.id, r1(s.x), r1(s.y), Math.round(s.aim * 100) / 100, Math.round((s.hp / SENTRY.hp) * 100) / 100, s.target && s.lockT < SENTRY.lock ? 1 : 0, s.target]) : undefined,
    wd: Math.round(wind),
    fi: fires.length ? fires.map((f) => [r1(f.x), r1(f.y), Math.round((1 - f.age / f.life) * 100) / 100, f.sticky ? 1 : 0]) : undefined,
    mv: terrain.movers.length ? terrain.movers.map((m) => [Math.round(m.a * 1000) / 1000, m.dir]) : undefined,
  };
}
// heat of the overheating weapons: { weaponIndex: [heat, locked] } (only the ones not cold)
function heatInfo(p) {
  let out = null;
  for (const k in p.heat) if (p.heat[k] > 0 || p.locked[k]) (out || (out = {}))[k] = [Math.round(p.heat[k] * 100) / 100, p.locked[k] ? 1 : 0];
  return out;
}

function newPlayer(ws) {
  return {
    id: nextId++, ws, joined: false, bot: false, name: 'Ninja', color: '#e74c3c',
    x: 0, y: 0, vx: 0, vy: 0, aim: 0, weapon: 0, charge: 0, facing: 1, rope: null,
    hp: 0, alive: false, kills: 0, deaths: 0, lastFire: {}, respawnAt: 0, spawnedAt: 0,
    lastHitBy: 0, lastHitAt: 0, lastHitWeapon: '', gems: 0,
    laserOn: false, laserEnergy: 1, beam: null,
    heat: {}, heatIdle: {}, locked: {}, team: -1, armor: 0, streak: 0,
  };
}

function drown(p) {
  if (!p.alive) return;
  const recent = p.lastHitBy && now() - p.lastHitAt < 7000;
  killPlayer(p, recent ? p.lastHitBy : 0, recent ? p.lastHitWeapon : 'water');
  broadcast({ t: 'fx', k: 'splash', x: p.x, y: C.WATER_Y });
}

const bots = createBots({
  players,
  terrain: () => terrain,
  crates: () => crates,
  gems: () => gems,
  armors: () => armors,
  powers: () => powers,
  projectiles: () => projectiles,
  now,
  weaponOff: (wi, p) => !canUse(p, wi),
  event: () => (event ? event.k : null),
  wind: () => wind,
  flags: () => flags,
  hill: () => hill,
  domPoints: () => domPoints,
  mode: () => mode,
  fire: (p, msg) => handleFire(p, msg),
  drown,
  addPlayer(opts) {
    const p = newPlayer(null);
    p.bot = true; p.joined = true; p.name = opts.name; p.color = p.baseColor = opts.color; p.skin = opts.skin || 0;
    p.ai = {};
    players.set(p.id, p);
    joinTeam(p);
    spawnPlayer(p);
    broadcast({ t: 'info', m: `${p.name} joined` });
    return p;
  },
  removePlayer(p) {
    dropFlag(p);
    players.delete(p.id);
    broadcast({ t: 'leave', id: p.id });
    broadcast({ t: 'info', m: `${p.name} left` });
  },
});
const DEFAULT_BOTS = Math.max(0, Math.min(50, Number(process.env.BOTS) || 3));

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  const p = newPlayer(ws);
  players.set(p.id, p);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    switch (msg.t) {
      case 'join': {
        if (p.joined) return;
        p.rawName = String(msg.name || 'Ninja').replace(/[<>]/g, '').trim().slice(0, 16) || 'Ninja';
        p.color = p.baseColor = /^#[0-9a-fA-F]{6}$/.test(msg.color) ? msg.color : '#e74c3c';
        p.skin = [1, 2, 3].includes(msg.skin) ? msg.skin : 0; // 0 ninja, 1 winged hussar, 2 centurion, 3 viking
        let firstHuman = ![...players.values()].some((q) => q.joined && !q.bot);
        if (firstHuman && emptySince) firstHuman = false; // back within the grace period: the game goes on as it was
        emptySince = 0;
        p.tok = typeof msg.tok === 'string' ? msg.tok.slice(0, 40) : '';
        setBuild(p, msg.build);
        const back = p.tok && recentPlayers.get(p.tok);
        if (back && back.until > now()) { p.kills = back.kills; p.deaths = back.deaths; p.gems = back.gems; p.caps = back.caps; }
        if (p.tok) recentPlayers.delete(p.tok);
        // the first player to arrive decides the match + map settings and bots; later joiners keep them
        if (firstHuman) {
          const restart = applySettings(msg.cfg || {});
          if (restart || !terrain) newMap();
          roundOverAt = 0; roundStart = now(); roundEndAt = cfg.time ? roundStart + cfg.time * 60000 : 0;
          teamScore[0] = teamScore[1] = 0;
        }
        p.name = displayName(p.rawName);
        p.joined = true;
        joinTeam(p);
        if (back && back.until > now() && S.isTeamMode(mode) && (back.team === 0 || back.team === 1)) p.team = back.team;
        send(p, { t: 'welcome', id: p.id, seed, style, carves, ...settingsInfo() });
        spawnPlayer(p);
        broadcast({ t: 'info', m: `${p.name} joined` });
        if (firstHuman) bots.setCount(msg.bots === undefined ? DEFAULT_BOTS : Number(msg.bots), msg.diff);
        else bots.maintain();
        console.log(`[join] ${p.name} (#${p.id}), ${players.size} connected`);
        break;
      }
      case 's': {
        if (!p.alive) return;
        const x = Number(msg.x), y = Number(msg.y);
        if (!isFinite(x) || !isFinite(y)) return;
        p.x = x; p.y = y;
        p.vx = Number(msg.vx) || 0; p.vy = Number(msg.vy) || 0;
        p.aim = Number(msg.a) || 0;
        p.weapon = Math.max(0, Math.min(WEAPONS.length - 1, msg.w | 0));
        p.charge = Math.max(0, Math.min(1, Number(msg.ch) || 0));
        p.facing = msg.f === -1 ? -1 : 1;
        if (isFinite(msg.mx) && isFinite(msg.my)) { p.cursorX = Number(msg.mx); p.cursorY = Number(msg.my); }
        p.rope = msg.r && typeof msg.r === 'object' ? sanitizeRope(msg.r) : null;
        p.jet = !!msg.j;
        break;
      }
      case 'pause': if (p.joined) setPause(!pausedAt, p.name); break;
      case 'build': // a new character build: in force from the next respawn
        if (!p.joined) break;
        setBuild(p, msg.build);
        send(p, { t: 'info', m: 'Your new character takes effect when you respawn' });
        break;
      case 'round': { // anyone can restart the match on this map, or skip to the next map
        if (!p.joined) break;
        const same = msg.k === 'restart';
        if (pausedAt) setPause(false, p.name);
        startRound(same);
        broadcast({ t: 'info', m: same ? `${p.name} restarted the match` : `${p.name} skipped to the next map` });
        break;
      }
      case 'fire': if (!pausedAt) handleFire(p, msg); break;
      case 'drown': drown(p); break;
      case 'dig': p.digOn = !!msg.on && p.alive; break;
      case 'settings': {
        if (!p.joined) break;
        const restart = applySettings(msg.cfg || msg);
        broadcast({ t: 'settings', ...settingsInfo() });
        broadcast({ t: 'info', m: `${p.name} changed the match settings` });
        if (restart) startRound();
        break;
      }
      case 'dg': { // a human's dig bite, carved locally first so their character can move straight in
        const x = +msg.x, y = +msg.y, t = now();
        if (pausedAt || !p.alive || !Number.isFinite(x) || !Number.isFinite(y)) break;
        if (Math.hypot(x - p.x, y - p.y) > C.PLAYER_R + 3 + 30 || t - (p.lastDg || 0) < 45) break;
        p.lastDg = t;
        if (terrain.circleHit(x, y, DIG_RADIUS)) carveOnly(x, y, DIG_RADIUS, 3);
        break;
      }
      case 'flame':
        if (msg.on && p.alive) p.weapon = FLAME; // the state update saying so may not have arrived yet
        p.flameOn = !!msg.on && p.alive && (p.fuel ?? 1) > 0.05 && canUse(p, FLAME);
        break;
      case 'shield':
        if (!msg.on) p.defOn = false;
        else {
          const wi = WEAPONS[msg.w | 0] && WEAPONS[msg.w | 0].hold ? msg.w | 0 : DEFLECT; // which shield: deflector or scutum
          if (p.alive && (p.defEnergy ?? 1) > 0.1 && canUse(p, wi)) { p.weapon = wi; p.defOn = true; }
        }
        break;
      case 'laser':
        if (!msg.on) p.laserOn = false;
        else if (p.alive && p.laserEnergy > 0.1 && canUse(p, LASER)) p.laserOn = true;
        break;
      case 'bots': {
        if (!p.joined) return;
        const before = bots.count;
        bots.setCount(before + (msg.d > 0 ? 1 : -1));
        if (bots.count !== before) broadcast({ t: 'info', m: `${p.name} set bots to ${bots.count} (${bots.difficulty})` });
        break;
      }
      case 'rope': broadcast({ t: 'fx', k: msg.k === 'hook' ? 'hook' : 'rope', x: Number(msg.x) || 0, y: Number(msg.y) || 0, id: p.id }); break;
    }
  });

  ws.on('close', () => {
    dropFlag(p);
    players.delete(p.id);
    if (p.joined) {
      broadcast({ t: 'leave', id: p.id });
      broadcast({ t: 'info', m: `${p.name} left` });
      console.log(`[leave] ${p.name} (#${p.id}), ${players.size} connected`);
    }
    if (p.joined && !p.bot) {
      // keep their score for a while: a dropped connection that comes back picks up where it left off
      if (p.tok) recentPlayers.set(p.tok, { kills: p.kills, deaths: p.deaths, gems: p.gems, caps: p.caps || 0, team: p.team, until: now() + 120000 });
      // the last human gone: keep the map and bots a little longer in case they reconnect
      if (![...players.values()].some((q) => q.joined && !q.bot)) emptySince = now();
    }
    if (pausedAt && ![...players.values()].some((q) => q.joined && !q.bot)) setPause(false, p.name); // nobody left to resume it
    if (!emptySince) bots.maintain();
    if (players.size === 0) newMap(); // nobody at all (not even bots): fresh terrain for the next session
  });
});

function sanitizeRope(r) {
  const st = r.s | 0;
  if (st !== 1 && st !== 2) return null;
  const out = { s: st, hx: r1(Number(r.hx) || 0), hy: r1(Number(r.hy) || 0), a: [] };
  if (Array.isArray(r.a)) {
    for (let i = 0; i < Math.min(r.a.length, 64); i++) out.a.push(r1(Number(r.a[i]) || 0));
  }
  return out;
}
