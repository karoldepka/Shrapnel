// Shrapnel client – Networking: the WebSocket connection, server messages and snapshots.
'use strict';

function net(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
const r1 = (v) => Math.round(v * 10) / 10;

function sendState() {
  if (!me.alive) return;
  net({ t: 's', x: r1(me.x), y: r1(me.y), vx: r1(me.vx), vy: r1(me.vy), a: Math.round(me.aim * 100) / 100, w: me.weapon, ch: me.charging ? Math.round(me.charge * 100) / 100 : 0, f: me.facing, r: Phys.ropeToNet(me), j: me.jetting ? 1 : 0, mx: Math.round(cam.x + mouse.x / zoom), my: Math.round(cam.y + mouse.y / zoom) });
}

// A token for this tab: if the connection drops and comes back, the server gives you your score back
// (and keeps the map and bots for a while when you were the only player).
let sessionTok = sessionStorage.getItem('shrapnel.tok');
if (!sessionTok) { sessionTok = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('shrapnel.tok', sessionTok); }
let reconnectTries = 0, reconnectTimer = 0;
function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  statusEl.textContent = reconnectTries ? `Connection lost, reconnecting… (${reconnectTries})` : 'Connecting…';
  ws.onopen = () => {
    connected = true;
    statusEl.textContent = 'Generating terrain…';
    net({ t: 'join', name: me.name, color: me.color, skin: me.skin, bots: Number(botsEl.value), diff: document.getElementById('diff').value, cfg: withMyBuild(joinForm.get()), tok: sessionTok, build: myBuild });
  };
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    handle(m);
  };
  ws.onclose = () => {
    connected = false;
    const wasPlaying = !!myId;
    myId = 0; me.alive = false; terrain = null;
    remotes.clear(); projs.clear(); crates.clear();
    // dropped mid-game (or still trying): reconnect on our own for a while, then give up
    if ((wasPlaying || reconnectTries) && reconnectTries < 40) {
      reconnectTries++;
      statusEl.textContent = `Connection lost, reconnecting… (${reconnectTries})`;
      joinEl.classList.remove('hidden');
      playBtn.disabled = true;
      clearTimeout(reconnectTimer);
      reconnectTimer = setTimeout(connect, Math.min(5000, 600 * reconnectTries));
      return;
    }
    reconnectTries = 0;
    joinEl.classList.remove('hidden');
    playBtn.disabled = false;
    statusEl.textContent = wasPlaying ? 'Disconnected from server.' : 'Could not connect to server.';
  };
}

function nameOf(id) {
  if (id === myId) return { n: me.name, c: me.color };
  const r = remotes.get(id);
  return r ? { n: r.name, c: r.color } : { n: '?', c: '#aaa' };
}
function posOf(id) {
  if (id === myId) return me.alive ? { x: me.x, y: me.y } : null;
  const r = remotes.get(id);
  return r ? { x: r.x, y: r.y } : null;
}

function handle(m) {
  switch (m.t) {
    case 'welcome':
      reconnectTries = 0;
      myId = m.id;
      buildTerrain(m.seed, m.style | 0, m.carves, m.opts);
      applyMatchInfo(m);
      feed.push({ parts: [['Map: ' + (STYLES[m.style | 0] || STYLES[0]).name + ' · ' + (MODE_NAMES[gameMode] || 'Deathmatch') + (gameMode === 'harvest' || gameMode === 'thv' ? ` (first to ${harvestTarget})` : ''), '#ffd59a']], t: 6 });
      joinEl.classList.add('hidden');
      statusEl.textContent = '';
      break;
    case 'spawn':
      me.x = m.x; me.y = m.y; me.vx = 0; me.vy = 0; me.lanceT = 0; me.bz = 0; me.bd = 0;
      takeBuild(); // your character build is taken at each spawn
      me.alive = true; me.hp = Math.max(1, Math.round(me.maxHp * me.mods.start)); me.drownSent = false; me.jetFuel = 1; me.jetting = false;
      me.charging = false; me.charge = 0;
      resetRope();
      cam.x = me.x - W / zoom / 2; cam.y = me.y - H / zoom / 2;
      for (let i = 0; i < 24; i++) {
        const a = Math.random() * TAU;
        particles.push({ type: 'spark', x: me.x, y: me.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.5, max: 0.5, size: 2, grav: 0, color: '#fff6c8' });
      }
      break;
    case 'snap': onSnap(m); break;
    case 'map':
      buildTerrain(m.seed, m.style | 0, [], m.opts);
      applyMatchInfo(m);
      projs.clear(); crates.clear(); gems.clear(); particles.length = 0; fires = [];
      winBanner = null; leadState = null;
      feed.push({ parts: [['New round · ' + (STYLES[m.style | 0] || STYLES[0]).name, '#ffd59a']], t: 6 });
      break;
    case 'pause':
      if (m.on) { paused = m.by || '?'; pausedLeft = roundEndAt ? Math.max(0, roundEndAt - Date.now()) : 0; releaseFire(); setDig(false); }
      else { paused = null; if (m.endsIn) roundEndAt = Date.now() + m.endsIn; feed.push({ parts: [[`${m.by} resumed the game`, '#b8afcf']], t: 4 }); }
      sfx.click();
      break;
    case 'near': { // someone is close to winning the round
      let txt, col = '#ffcf3a';
      if (m.time) txt = '30 seconds left!';
      else if (m.team >= 0 && gameMode === 'ctf') { txt = m.team === me.team ? 'One more capture to win!' : `${TEAM_NAMES[m.team]} team needs one more capture!`; col = TEAM_COLORS[m.team]; }
      else if (m.team >= 0) { // Team Harvester (crystals) or Domination (points)
        const u = m.unit === 'pts' ? 'point' : 'crystal', us = `${m.left} ${u}${m.left === 1 ? '' : 's'}`;
        txt = m.team === me.team ? `Your team is ${us} from winning!` : `${TEAM_NAMES[m.team]} team is ${us} from winning!`; col = TEAM_COLORS[m.team];
      }
      else if (m.unit === 's') { // King of the Hill: seconds on the hill
        if (m.id === myId) txt = `${m.left} s more on the hill to win!`; else { const w = nameOf(m.id); txt = `${w.n} is ${m.left} s from winning the hill!`; col = w.c; }
      }
      else if (m.id === myId) txt = `${m.left} crystal${m.left === 1 ? '' : 's'} to win!`;
      else { const w = nameOf(m.id); txt = `${w.n} is ${m.left} crystal${m.left === 1 ? '' : 's'} from winning!`; col = w.c; }
      showAnnounce(txt, col, 2.4);
      feed.push({ parts: [[txt, col]], t: 6 });
      bell(0.2, 880, 0.5, 0, METAL); bell(0.2, 880, 0.5, 0.25, METAL);
      break;
    }
    case 'event':
      if (m.k && EVENT_INFO[m.k]) {
        const E = EVENT_INFO[m.k];
        setEvent(m.k, m.d);
        showAnnounce(E.name, E.col, 3, E.desc);
        [392, 523.3, 392, 523.3].forEach((f, i) => bell(0.16, f, 0.35, i * 0.16, METAL)); thump(0.35, 80, 40, 0.5);
      } else { setEvent(null); feed.push({ parts: [['The event is over', '#b8afcf']], t: 3 }); }
      break;
    case 'win':
      slowMo = 2.2;
      winBanner = { name: m.name, me: m.id === myId, none: !m.id && !(m.team >= 0), team: m.team ?? -1, t: 6, mode: m.mode || gameMode, reason: m.reason };
      roundEndAt = 0;
      if (winBanner.me || (winBanner.team >= 0 && winBanner.team === me.team)) sfx.victory(); else sfx.pickup(me.x, me.y);
      break;
    case 'settings':
      applyMatchInfo(m);
      if (menuOpen()) fillMatchForm();
      break;
    case 'boom': {
      if (m.r > 0) applyCarve(m.x, m.y, m.r, m.k !== 2);
      if (curEvent && curEvent.k === 'dark' && m.r > 0 && m.k !== 2 && m.k !== 3) { flashes.push({ x: m.x, y: m.y, r: m.r * 4, t: 0.6 }); if (flashes.length > 30) flashes.shift(); }
      if (m.k === 4) { // bullet impact: a few sparks and a tick
        for (let i = 0; i < 4; i++) { const a = Math.random() * TAU, sp = rand(60, 160); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.15, max: 0.15, size: 1.3, grav: 0.5, color: m.h && m.h.length ? '#ff6b5a' : '#ffd27a' }); }
        if (time - lastRicSfx > 0.05) { lastRicSfx = time; sfx.ric(m.x, m.y, !!(m.h && m.h.length)); }
      }
      // other diggers (our own bites already chomped locally)
      if (m.k === 3 && time - lastRemoteDigSfx > 0.3 && !(me.digging && Math.hypot(m.x - me.x, m.y - me.y) < 30)) { lastRemoteDigSfx = time; sfx.dig(m.x, m.y, false); }
      if (m.k !== 2 && m.k !== 3 && m.k !== 4 && m.k !== 5) explosionFx(m.x, m.y, m.r, m.k === 1, m.k === 6); // digging (k 3), laser (k 2), flame scorch (5) aren't explosions
      if (m.h) for (const [id, d] of m.h) {
        const p = posOf(id);
        if (p) particles.push({ type: 'text', x: p.x, y: p.y - 18, vx: 0, vy: -40, life: 1.4, max: 1.4, text: '-' + d, color: '#ff5b4a', grav: 0 });
      }
      break;
    }
    case 'hm': // our shot hurt someone
      hitMark = 1; hitKill = !!m.k;
      sfx.hitmark(m.d, !!m.k);
      break;
    case 'tp': // teleported (or there was no room at the target)
      if (m.fail) { me.cd[TELEPORT] = 0; noise(0.25, 0.1, 'bandpass', 400, 200, 3); break; }
      me.x = m.x; me.y = m.y; me.vx = 0; me.vy = 0; resetRope();
      break;
    case 'hit':
      if (!me.alive) break;
      me.vx += m.vx; me.vy += m.vy;
      me.jumpLock = 0.1;
      if (m.d > 0) { me.hurtFlash = 0.5; sfx.hurt(); }
      break;
    case 'kill': {
      const v = nameOf(m.v), k = m.k ? nameOf(m.k) : null;
      let entry;
      if (k) entry = [[k.n, k.c], [' ' + weaponLabel(m.w) + ' ', '#9a92b0'], [v.n, v.c]];
      else if (m.w === 'water') entry = [[v.n, v.c], [' drowned', '#9a92b0']];
      else if (m.w === 'meteor') entry = [[v.n, v.c], [' was hit by a meteor', '#9a92b0']];
      else if (m.w === 'sentry') entry = [[v.n, v.c], [' was gunned down by a sentry', '#9a92b0']];
      else if (m.w === 'boulder') entry = [[v.n, v.c], [' was flattened by a boulder', '#9a92b0']];
      else entry = [[v.n, v.c], [' blew themselves up', '#9a92b0']];
      feed.push({ parts: entry, t: 6 });
      const p = posOf(m.v);
      if (p) deathFx(p.x, p.y, v.c);
      if (m.k === myId && m.v !== myId) {
        sfx.kill();
        const vp = posOf(m.v);
        if (vp) particles.push({ type: 'text', x: vp.x, y: vp.y - 26, vx: 0, vy: -30, life: 1.8, max: 1.8, text: 'KILL!', color: '#ffd24a', grav: 0 });
        const MULTI = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'RAMPAGE'];
        const STREAK = { 3: 'KILLING SPREE', 5: 'UNSTOPPABLE', 8: 'GODLIKE', 12: 'LEGENDARY' };
        if (m.ks) { showAnnounce('KINGSLAYER!', '#ffcf3a', 2.4, `You took down the leader, ${v.n}`); sfx.fanfare(4); }
        else if (m.rv) { showAnnounce('REVENGE!', '#ff6a4a', 2.2, `Payback on ${v.n}`); sfx.fanfare(2); }
        else if (m.m >= 2) { showAnnounce(MULTI[Math.min(5, m.m)], '#ffd24a', 2); sfx.fanfare(m.m); }
        else if (m.fb) { showAnnounce('FIRST BLOOD', '#ff4a4a', 2); sfx.fanfare(2); }
        else if (STREAK[m.s]) { showAnnounce(STREAK[m.s], '#ff9a3c', 2.2); sfx.fanfare(3); }
      } else if (m.k && m.k !== myId && (m.s === 5 || m.s === 8 || m.s === 12)) {
        const k2 = nameOf(m.k);
        feed.push({ parts: [[k2.n, k2.c], [m.s >= 12 ? ' is LEGENDARY' : m.s >= 8 ? ' is GODLIKE' : ' is UNSTOPPABLE', '#ff9a3c']], t: 5 });
      }
      if (m.k && (m.fb || m.rv || m.ks)) { // everyone hears about these
        const k3 = nameOf(m.k);
        if (m.ks) feed.push({ parts: [[k3.n, k3.c], [' dethroned ', '#ffcf3a'], [v.n, v.c]], t: 5 });
        else if (m.rv) feed.push({ parts: [[k3.n, k3.c], [' took revenge on ', '#ff8a6a'], [v.n, v.c]], t: 5 });
        if (m.fb) feed.push({ parts: [[k3.n, k3.c], [' drew first blood', '#ff6a6a']], t: 5 });
      }
      if (m.v === myId) sfx.death();
      if (m.v === myId) { me.alive = false; me.deadAt = time; resetRope(); me.charging = false; stopLaser(); }
      break;
    }
    case 'fx': fx(m); break;
    case 'info': feed.push({ parts: [[m.m, '#b8afcf']], t: 4 }); break;
    case 'leave': remotes.delete(m.id); break;
  }
  while (feed.length > 6) feed.shift();
}

// Where you stand: 'lead' (alone in front), 'tied' (sharing the top score) or 'behind'. Changes get a
// sound and a short announcement: you took the lead, you're tied for it, you lost it.
let leadState = null;
function leadOf(m) {
  if (isTeamMode(gameMode)) {
    if (!m.ts || !(me.team >= 0)) return null;
    const a = m.ts[me.team], b = m.ts[1 - me.team];
    return a === 0 && b === 0 ? 'none' : a > b ? 'lead' : a === b ? 'tied' : 'behind';
  }
  const score = (k, g, h) => (gameMode === 'harvest' ? g || 0 : gameMode === 'koth' ? h || 0 : k || 0);
  const mine = score(me.kills, me.gems, me.hill);
  let top = 0;
  for (const r of remotes.values()) top = Math.max(top, score(r.kills, r.gems, r.hill));
  if (!remotes.size || (mine === 0 && top === 0)) return 'none';
  return mine > top ? 'lead' : mine === top ? 'tied' : 'behind';
}
function checkLead(m) {
  const s = leadOf(m);
  if (s === null || roundOverAt()) return;
  const was = leadState;
  leadState = s;
  if (was === null || was === s || s === 'none') return;
  const team = isTeamMode(gameMode);
  const say = (txt, col) => { if (!announce || announce.t <= 0.3) showAnnounce(txt, col, 1.6); }; // (not over a more important one)
  if (s === 'lead') { say(team ? 'YOUR TEAM LEADS' : 'YOU TOOK THE LEAD', '#ffd34a'); sfx.lead('lead'); }
  else if (s === 'tied') { say(team ? 'SCORES TIED' : 'TIED FOR THE LEAD', '#cfd6ff'); sfx.lead('tied'); }
  else if (was === 'lead' || was === 'tied') { say(team ? 'YOUR TEAM IS BEHIND' : 'YOU LOST THE LEAD', '#ff7a6a'); sfx.lead('lost'); }
}
const roundOverAt = () => !!winBanner;
function showAnnounce(text, color, t, sub) { announce = { text, color, t, max: t, sub }; }
function flagFx(m) {
  const who = m.id ? nameOf(m.id) : null, fc = TEAM_COLORS[m.team], fname = TEAM_NAMES[m.team] + ' flag';
  const mineTeam = me.team === m.team;
  if (m.e === 'take') {
    feed.push({ parts: [[who ? who.n : '?', who ? who.c : '#aaa'], [' took the ', '#9a92b0'], [fname, fc]], t: 6 });
    sfx.flag(mineTeam ? 'alarm' : 'take');
    if (m.id === myId) showAnnounce('YOU HAVE THE FLAG!', fc, 2); else if (mineTeam) showAnnounce('OUR FLAG WAS TAKEN', fc, 2);
  } else if (m.e === 'drop') {
    feed.push({ parts: [[who ? who.n : '?', who ? who.c : '#aaa'], [' dropped the ', '#9a92b0'], [fname, fc]], t: 5 });
  } else if (m.e === 'return') {
    feed.push({ parts: [[fname, fc], [' returned', '#9a92b0']].concat(who ? [[' by ' + who.n, who.c]] : []), t: 5 });
    sfx.flag('return');
  } else if (m.e === 'cap') {
    const team = 1 - m.team;
    feed.push({ parts: [[who ? who.n : '?', who ? who.c : '#aaa'], [' captured the ', '#9a92b0'], [fname, fc], ['!', '#fff']], t: 7 });
    showAnnounce(`${TEAM_NAMES[team].toUpperCase()} SCORES!`, TEAM_COLORS[team], 2.5);
    sfx.flag(me.team === team ? 'cap' : 'lose');
    for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, sp = rand(80, 300); particles.push({ type: 'spark', x: m.x, y: m.y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, life: rand(0.6, 1.2), max: 1.2, size: 2.2, grav: 0.5, color: i % 2 ? TEAM_COLORS[team] : '#ffffff' }); }
  }
}

function weaponLabel(key) {
  if (key === 'water') return '→ water →';
  if (key === 'barrel') return '[Barrel]';
  if (key === 'sentry') return '[Sentry]';
  if (key === 'meteor') return '[Meteor]';
  if (key === 'boulder') return '[Boulder]';
  const w = WEAPONS.find((w) => w.key === key);
  return w ? `[${w.name}]` : '→';
}

function onSnap(m) {
  const nowT = performance.now();
  if (m.mv && terrain) terrain.syncMovers(m.mv);
  fires = m.fi || [];
  const seen = new Set();
  for (const p of m.p) {
    if (p.id === myId) {
      me.hp = p.hp; me.maxHp = p.mh || C.MAX_HP; me.kills = p.k; me.deaths = p.d;
      me.laserEnergy = p.le ?? 1;
      me.heat = p.ht || {};
      me.armor = p.am || 0; me.team = p.tm ?? -1; me.streak = p.st || 0;
      if (p.pw && me.pw !== p.pw) announcePower(p.pw);
      me.pw = p.pw || 0; me.pt = p.pt || 0;
      if (p.c) me.color = p.c;
      me.fuel = p.fu ?? 1; me.burning = !!p.bn;
      if (me.flaming && me.fuel <= 0) stopFlame();
      me.gems = p.gm || 0; me.hill = p.kh || 0;
      if (me.lasering && p.le <= 0) stopLaser();
      me.defEnergy = p.se ?? 1;
      if (me.shielding && p.se <= 0) stopLaser();
      me.bubble = p.sb || 0;
      me.bz = p.bz || 0; me.bd = p.bd || 0;
      if (!p.al && me.alive && time - me.deadAt > 0.5) { /* server says dead; kill msg will follow */ }
      continue;
    }
    seen.add(p.id);
    let r = remotes.get(p.id);
    if (!r) { r = { id: p.id, x: p.x, y: p.y, walkPhase: 0 }; remotes.set(p.id, r); }
    const wasDead = !r.alive;
    r.name = p.n; r.color = p.c; r.skin = p.sk || 0; r.alive = !!p.al; r.hp = p.hp; r.maxHp = p.mh || C.MAX_HP;
    r.tx = p.x; r.ty = p.y; r.tvx = p.vx; r.tvy = p.vy; r.t = nowT;
    r.aim = p.a; r.weapon = p.w; r.charge = p.ch; r.facing = p.f; r.rope = p.r; r.kills = p.k; r.deaths = p.d; r.beam = p.lz; r.gems = p.gm || 0; r.hill = p.kh || 0; r.flaming = !!p.fl; r.jet = !!p.jt; r.burning = !!p.bn;
    r.team = p.tm ?? -1; r.armor = p.am || 0; r.bot = !!p.b; r.pw = p.pw || 0; r.bubble = p.sb || 0; r.def = !!p.sd; r.lance = p.ln || 0; r.bz = p.bz || 0; r.bd = p.bd || 0;
    if (wasDead && r.alive) { r.x = p.x; r.y = p.y; }
  }
  for (const id of remotes.keys()) if (!seen.has(id)) remotes.delete(id);
  checkLead(m);

  const pseen = new Set();
  for (const q of m.pr) {
    const [id, type, x, y, vx, vy, fuse, owner, flag, rot] = q;
    pseen.add(id);
    let p = projs.get(id);
    if (!p) { p = { id, type, x, y }; projs.set(id, p); }
    p.tx = x; p.ty = y; p.tvx = vx; p.tvy = vy; p.t = nowT; p.fuse = fuse; p.owner = owner; p.flag = flag || 0; p.rot = rot || 0;
  }
  for (const id of projs.keys()) if (!pseen.has(id)) projs.delete(id);

  const cseen = new Set();
  for (const c of m.cr) {
    cseen.add(c[0]);
    let cr = crates.get(c[0]);
    if (!cr) { cr = { id: c[0], x: c[1], y: c[2] }; crates.set(c[0], cr); }
    cr.tx = c[1]; cr.ty = c[2]; cr.landed = c[3];
  }
  for (const id of crates.keys()) if (!cseen.has(id)) crates.delete(id);

  const gseen = new Set();
  for (const g of m.gm || []) {
    gseen.add(g[0]);
    let gm = gems.get(g[0]);
    if (!gm) { gm = { id: g[0], x: g[1], y: g[2] }; gems.set(g[0], gm); }
    gm.tx = g[1]; gm.ty = g[2]; gm.v = g[3]; gm.embedded = g[4]; gm.spill = g[5];
    if (gm.chute && !g[6] && gm.ty < gm.y + 40) particles.push({ type: 'debris', x: gm.x, y: gm.y - 16, vx: rand(-30, 30), vy: -40, life: 0.8, max: 0.8, size: 2.5, grav: 0.6, color: '#e8e0d0' }); // chute gone
    gm.chute = !!g[6];
  }
  for (const id of gems.keys()) if (!gseen.has(id)) gems.delete(id);
  flags.length = 0;
  for (const f of m.fg || []) flags.push({ team: f[0], x: f[1], y: f[2], carrier: f[3], home: !!f[4], hx: f[5], hy: f[6] });
  if (m.ts) { teamScore[0] = m.ts[0]; teamScore[1] = m.ts[1]; }
  hillZone = m.hl ? { x: m.hl[0], y: m.hl[1], r: m.hl[2], holder: m.hl[3], contested: !!m.hl[4] } : null;
  domPts = m.dp ? m.dp.map((a) => ({ name: a[0], x: a[1], y: a[2], r: a[3], owner: a[4], team: a[5], amt: a[6] / 100 })) : [];
  const aseen = new Set();
  for (const a of m.ar || []) {
    aseen.add(a[0]);
    let am = armors.get(a[0]);
    if (!am) { am = { id: a[0], x: a[1], y: a[2] }; armors.set(a[0], am); }
    am.x = a[1]; am.y = a[2];
  }
  for (const id of armors.keys()) if (!aseen.has(id)) armors.delete(id);
  const syncMap = (map, list, upd) => { const seen = new Set(); for (const a of list || []) { seen.add(a[0]); let o = map.get(a[0]); if (!o) { o = { id: a[0] }; map.set(a[0], o); } upd(o, a); } for (const id of map.keys()) if (!seen.has(id)) map.delete(id); };
  syncMap(powerups, m.pu, (o, a) => { o.x = a[1]; o.y = a[2]; o.kind = a[3]; });
  syncMap(barrels, m.br, (o, a) => { o.x = a[1]; o.y = a[2]; o.lit = a[3]; });
  syncMap(rollers, m.rb, (o, a) => { o.tx = a[1]; o.ty = a[2]; o.r = a[3]; o.trot = a[4]; if (o.x === undefined) { o.x = o.tx; o.y = o.ty; o.rot = o.trot; } });
  syncMap(sentries, m.sn, (o, a) => { o.x = a[1]; o.y = a[2]; o.taim = a[3]; if (o.aim === undefined) o.aim = a[3]; o.hp = a[4]; o.locking = a[5]; o.target = a[6]; });
  // the crown: most kills (Deathmatch) or crystals (Harvester), if someone is ahead alone
  let best = 0, bestId = 0, tie = false;
  const score = (k, g, h) => (gameMode === 'harvest' ? g : gameMode === 'dm' ? k : gameMode === 'koth' ? h : 0);
  for (const p of m.p) { const s = score(p.k, p.gm || 0, p.kh || 0); if (s > best) { best = s; bestId = p.id; tie = false; } else if (s === best && s > 0) tie = true; }
  leaderId = tie ? 0 : bestId;
  if (m.wd !== undefined) windNow = m.wd;
  if (m.ev) setEvent(m.ev[0], m.ev[1]); else if (curEvent) setEvent(null);
  if (m.pz && !paused) { paused = m.pz; pausedLeft = roundEndAt ? Math.max(0, roundEndAt - Date.now()) : 0; } // joined while paused
  else if (!m.pz && paused) paused = null;
}
