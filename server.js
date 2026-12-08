// Shrapnel – multiplayer ninja-rope artillery game server.
// Clients simulate their own movement (responsive rope swinging); the server is
// authoritative for projectiles, explosions, terrain destruction, damage and score.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const S = require('./public/shared.js');
const createBots = require('./bots.js');

const { C, WEAPONS, Phys } = S;
const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

// ---------------------------------------------------------------- static files
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.normalize(path.join(PUBLIC_DIR, urlPath));
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end(); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------------------------------------------------------------- world state
let seed, terrain, carves, style = -1, mapStart = Date.now();
// match + map settings (see SETTINGS in shared.js). The first player picks them on join; anyone can
// change them from the in-game menu. Changing a `map` setting (mode, style, land...) starts a new round.
let cfg = S.cleanSettings({});
let mode = cfg.mode;
let wOff = S.weaponsOff(cfg); // per weapon index: switched off in the settings
const GEM_GRAB = 50;   // pickup distance from a player's centre
const BIG_GRAB = 72; // big crystals are easier to grab
// loose crystals closer than cfg.magnet px fly to the player (big ones from 1.4x further); 0 = off
let roundOverAt = 0;
let roundStart = Date.now(), roundEndAt = 0;
const TEAM_COLORS = ['#e8453c', '#3d8bfd'], TEAM_NAMES = ['Red', 'Blue'];
const teamScore = [0, 0];
const flags = [];
const armors = [];
let nextArmorId = 1;
// power-ups: Overdrive (double damage), Haste (speed), Ghost (nearly invisible)
const POWERS = { od: { name: 'Overdrive', dur: 12 }, ha: { name: 'Haste', dur: 15 }, gh: { name: 'Ghost', dur: 15 } };
const POWER_KEYS = Object.keys(POWERS);
const powers = [];
let nextPowerId = 1;
const barrels = [];
let nextBarrelId = 1;
const sentries = [];
let nextSentryId = 1;
const rollers = [];
let nextRollerId = 1;
let firstBlood = false;
const recentPlayers = new Map(); // reconnect token -> score of a player who dropped out recently
const EMPTY_GRACE = 45000;
let emptySince = 0; // when the last human left (the game is kept for EMPTY_GRACE ms)
let windBase = 0, wind = 0; // px/s² sideways push on thrown and launched things

const mapOpts = () => ({ cover: cfg.cover, land: cfg.land, hard: cfg.hard, water: cfg.water, roof: cfg.roof, movers: cfg.movers, rocks: cfg.rocks, pads: cfg.pads, portals: cfg.portals });
function settingsInfo() {
  return { cfg, mode, target: cfg.target, timeLimit: cfg.time, loss: cfg.loss, endsIn: roundEndAt ? Math.max(0, roundEndAt - now()) : 0, opts: mapOpts() };
}
// Returns true if a setting that needs a new map changed (the caller then restarts the round).
function applySettings(msg) {
  const next = S.cleanSettings(msg.cfg || msg, cfg);
  const restart = S.SETTINGS.some((st) => st.map && next[st.key] !== cfg[st.key]);
  const timeChanged = next.time !== cfg.time, filterChanged = next.filter !== cfg.filter;
  cfg = next;
  wOff = S.weaponsOff(cfg);
  for (const p of players.values()) if (wOff[p.weapon]) { p.laserOn = false; p.flameOn = false; p.defOn = false; }
  if (timeChanged) {
    roundEndAt = cfg.time ? roundStart + cfg.time * 60000 : 0;
    if (roundEndAt && roundEndAt < now() + 10000) roundEndAt = now() + 10000; // don't end a round instantly
  }
  if (filterChanged) for (const p of players.values()) if (!p.bot) p.name = displayName(p.rawName || p.name);
  if (restart) setMode(cfg.mode);
  return restart;
}
// Round over: announce the winner (id 0 = nobody scored) and start a new map 6 s later.
function finishRound(winner, reason) {
  if (roundOverAt) return;
  roundOverAt = now() + 6000;
  roundEndAt = 0;
  const team = winner && winner.team !== undefined && winner.isTeam ? winner.team : -1;
  broadcast({ t: 'win', id: winner && !winner.isTeam ? winner.id : 0, name: winner ? winner.name : '', team, reason, mode });
  console.log(`[round] ${winner ? winner.name : 'nobody'} wins (${reason})`);
}
function leader() {
  if (mode === 'ctf') {
    if (teamScore[0] === teamScore[1]) return null;
    const t = teamScore[0] > teamScore[1] ? 0 : 1;
    return { isTeam: true, team: t, name: TEAM_NAMES[t] + ' team' };
  }
  let best = null;
  for (const p of players.values()) {
    if (!p.joined) continue;
    const score = mode === 'harvest' ? p.gems * 1000 + p.kills : p.kills * 1000 - p.deaths;
    if (!best || score > best.score) best = { p, score };
  }
  if (!best || (mode === 'harvest' ? best.p.gems : best.p.kills) <= 0) return null;
  return best.p;
}

// ---------------------------------------------------------------- name filter
const BAD_WORDS = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fag', 'whore', 'slut', 'dick', 'cock', 'pussy', 'rape', 'nazi', 'hitler', 'kurw', 'chuj', 'pierdol', 'jeb', 'pizd', 'cipa', 'dziwk', 'spierd'];
function displayName(raw) {
  if (!cfg.filter) return raw;
  let out = raw;
  const folded = raw.toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't');
  for (const w of BAD_WORDS) {
    let i = folded.indexOf(w);
    while (i >= 0) { out = out.slice(0, i) + '*'.repeat(w.length) + out.slice(i + w.length); i = folded.indexOf(w, i + 1); }
  }
  return out;
}

function newMap() {
  seed = (Math.random() * 0xffffffff) >>> 0;
  const forced = S.STYLES.findIndex((st) => st.key === process.env.MAP_STYLE);
  if (cfg.style >= 0) style = cfg.style;
  else if (forced >= 0) style = forced;
  else { let n; do { n = (Math.random() * S.STYLES.length) | 0; } while (n === style && S.STYLES.length > 1); style = n; }
  terrain = new S.Terrain(seed, style, mapOpts());
  mapStart = now();
  carves = [];
  projectiles.length = 0;
  flames.length = 0;
  fires.length = 0;
  crates.length = 0;
  gems.length = 0;
  armors.length = 0;
  powers.length = 0;
  barrels.length = 0;
  sentries.length = 0;
  rollers.length = 0;
  firstBlood = false;
  if (event) endEvent(true);
  scheduleEvent();
  windBase = (Math.random() * 2 - 1) * (cfg.wind || 0) * 70;
  if (mode === 'harvest') for (let i = 0; i < cfg.gems; i++) placeGem(true);
  for (let i = 0; i < cfg.armor; i++) placeArmor();
  for (let i = 0; i < cfg.powerups; i++) placePower();
  for (let i = 0; i < cfg.barrels; i++) placeBarrel();
  for (let i = 0; i < cfg.sentries; i++) placeSentry();
  for (let i = 0; i < cfg.rollers; i++) placeRoller();
  setupFlags();
  console.log(`[map] ${S.STYLES[style].name}, seed ${seed}, mode ${mode}`);
}

function setMode(m) {
  mode = ['dm', 'harvest', 'ctf'].includes(m) ? m : 'dm';
  assignTeams();
}

// New map + reset scores for everyone currently in the game.
function startRound() {
  roundOverAt = 0;
  roundStart = now();
  roundEndAt = cfg.time ? roundStart + cfg.time * 60000 : 0;
  teamScore[0] = teamScore[1] = 0;
  assignTeams();
  newMap();
  broadcast({ t: 'map', seed, style, ...settingsInfo() });
  timeWarned = false;
  for (const p of players.values()) {
    if (!p.joined) continue;
    p.kills = 0; p.deaths = 0; p.gems = 0; p.streak = 0; p.armor = 0; p.warnedLeft = 0;
    spawnPlayer(p);
  }
}

// ---------------------------------------------------------------- teams + capture the flag
function teamCounts() {
  const n = [0, 0];
  for (const p of players.values()) if (p.joined && p.team >= 0) n[p.team]++;
  return n;
}
function joinTeam(p) {
  if (mode !== 'ctf') { p.team = -1; p.color = p.baseColor || p.color; return; }
  p.team = -1;
  const n = teamCounts();
  p.team = n[0] < n[1] ? 0 : n[1] < n[0] ? 1 : Math.random() < 0.5 ? 0 : 1;
  p.color = TEAM_COLORS[p.team];
}
// Balanced teams with the humans spread over both sides first.
function assignTeams() {
  const list = [...players.values()].filter((p) => p.joined).sort((a, b) => (a.bot - b.bot) || (a.id - b.id));
  list.forEach((p, i) => {
    if (mode !== 'ctf') { p.team = -1; p.color = p.baseColor || p.color; return; }
    p.team = i % 2;
    p.color = TEAM_COLORS[p.team];
  });
}
function setupFlags() {
  flags.length = 0;
  if (mode !== 'ctf') return;
  for (const team of [0, 1]) {
    const s = findSpawn(team === 0 ? [140, 420] : [C.MAP_W - 420, C.MAP_W - 140], true);
    flags.push({ team, hx: s.x, hy: s.y, x: s.x, y: s.y, vy: 0, carrier: 0, home: true, dropAt: 0 });
  }
}
function flagHome(f) { f.x = f.hx; f.y = f.hy; f.vy = 0; f.carrier = 0; f.home = true; }
function dropFlag(p) {
  for (const f of flags) {
    if (f.carrier !== p.id) continue;
    f.carrier = 0; f.x = p.x; f.y = p.y; f.vy = -120; f.dropAt = now();
    broadcast({ t: 'fx', k: 'flag', e: 'drop', team: f.team, id: p.id, x: f.x, y: f.y });
  }
}
function updateFlags(dt) {
  if (mode !== 'ctf') return;
  for (const f of flags) {
    if (f.carrier) {
      const c = players.get(f.carrier);
      if (!c || !c.alive) { if (c) dropFlag(c); else { f.carrier = 0; f.dropAt = now(); } continue; }
      f.x = c.x; f.y = c.y;
      continue;
    }
    if (!f.home) {
      // dropped: falls to the ground; goes home by itself after a while or if it lands in the water
      if (!terrain.solid(f.x, f.y + 12)) { f.vy = Math.min(500, f.vy + C.GRAVITY * dt); f.y += f.vy * dt; }
      else { f.vy = 0; while (terrain.solid(f.x, f.y + 11)) f.y -= 1; }
      if (f.y > C.WATER_Y || now() - f.dropAt > 25000) { flagHome(f); broadcast({ t: 'fx', k: 'flag', e: 'return', team: f.team, x: f.x, y: f.y }); continue; }
    } else if (!terrain.solid(f.hx, f.hy + 12)) { // the ground under the base was blown away
      f.hy = Math.min(C.WATER_Y - 20, f.hy + 200 * dt); f.x = f.hx; f.y = f.hy;
    }
    for (const p of players.values()) {
      if (!p.alive || p.team < 0 || Math.hypot(p.x - f.x, p.y - f.y) > 18) continue;
      if (p.team !== f.team) {
        f.carrier = p.id; f.home = false;
        broadcast({ t: 'fx', k: 'flag', e: 'take', team: f.team, id: p.id, x: f.x, y: f.y });
        break;
      }
      if (!f.home) { flagHome(f); broadcast({ t: 'fx', k: 'flag', e: 'return', team: f.team, id: p.id, x: f.x, y: f.y }); break; }
      // at our own flag, at home, carrying theirs: capture
      const theirs = flags.find((o) => o.carrier === p.id);
      if (theirs) {
        flagHome(theirs);
        teamScore[p.team]++;
        p.caps = (p.caps || 0) + 1;
        broadcast({ t: 'fx', k: 'flag', e: 'cap', team: theirs.team, id: p.id, x: f.x, y: f.y, s: teamScore.slice() });
        if (teamScore[p.team] >= cfg.caps) finishRound({ isTeam: true, team: p.team, name: TEAM_NAMES[p.team] + ' team' }, 'caps');
        else if (cfg.caps - teamScore[p.team] === 1) broadcast({ t: 'near', team: p.team, left: 1 });
      }
    }
  }
}

// ---------------------------------------------------------------- armor pickups
function placeArmor() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(150, C.MAP_W - 150), y = terrain.surfaceBelow(x, cfg.roof ? 30 : 60);
    if (y === null || terrain.solid(x, y - 14)) continue;
    armors.push({ id: nextArmorId++, x, y: y - 8, taken: 0 });
    return;
  }
}
function updateArmor() {
  const t = now();
  for (const a of armors) {
    if (a.taken) { if (t > a.taken) a.taken = 0; continue; }
    if (!terrain.solid(a.x, a.y + 9)) a.y += 2; // ground blown away: drop
    if (a.y > C.WATER_Y) { a.taken = t + 20000; a.y = (terrain.surfaceBelow(a.x, 60) || 400) - 8; continue; }
    for (const p of players.values()) {
      if (!p.alive || (p.armor || 0) >= 100 || Math.hypot(p.x - a.x, p.y - a.y) > 18) continue;
      p.armor = Math.min(100, (p.armor || 0) + 50);
      a.taken = t + 20000;
      broadcast({ t: 'fx', k: 'armor', x: a.x, y: a.y, id: p.id });
      break;
    }
  }
}

// ---------------------------------------------------------------- power-ups
function placePower() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(150, C.MAP_W - 150), y = terrain.surfaceBelow(x, cfg.roof ? 30 : 60);
    if (y === null || terrain.solid(x, y - 16)) continue;
    powers.push({ id: nextPowerId++, x, y: y - 10, kind: POWER_KEYS[(Math.random() * POWER_KEYS.length) | 0], taken: 0 });
    return;
  }
}
function updatePowers() {
  const t = now();
  for (const p of players.values()) if (p.pw && (t > p.pwUntil || !p.alive)) p.pw = null;
  for (const a of powers) {
    if (a.taken) { if (t > a.taken) { a.taken = 0; a.kind = POWER_KEYS[(Math.random() * POWER_KEYS.length) | 0]; } continue; }
    if (!terrain.solid(a.x, a.y + 11)) a.y += 2;
    if (a.y > C.WATER_Y) { a.taken = t + 25000; a.y = (terrain.surfaceBelow(a.x, 60) || 400) - 10; continue; }
    for (const p of players.values()) {
      if (!p.alive || Math.hypot(p.x - a.x, p.y - a.y) > 18) continue;
      p.pw = a.kind; p.pwUntil = t + POWERS[a.kind].dur * 1000;
      a.taken = t + 25000;
      broadcast({ t: 'fx', k: 'power', x: a.x, y: a.y, id: p.id, kind: a.kind });
      break;
    }
  }
}

// ---------------------------------------------------------------- explosive barrels
function placeBarrel() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(120, C.MAP_W - 120), y = terrain.surfaceBelow(x, cfg.roof ? 30 : 60);
    if (y === null || terrain.solid(x, y - 20) || barrels.some((b) => Math.abs(b.x - x) < 40 && Math.abs(b.y - y) < 40)) continue;
    barrels.push({ id: nextBarrelId++, x, y: y - 9, vy: 0, boomAt: 0, by: 0 });
    return;
  }
}
const barrelAt = (x, y, r) => barrels.find((b) => !b.boomAt && Math.abs(b.x - x) < 7 + r && Math.abs(b.y - y) < 9 + r);
function igniteBarrel(b, by, delay) { if (!b.boomAt) { b.boomAt = now() + delay; b.by = by; broadcast({ t: 'fx', k: 'fuse', x: Math.round(b.x), y: Math.round(b.y) }); } }
function updateBarrels(dt) {
  const t = now();
  for (const b of barrels) {
    if (b.boomAt && t >= b.boomAt) { b.dead = true; continue; }
    if (!terrain.solid(b.x, b.y + 10) && !terrain.solid(b.x - 5, b.y + 10) && !terrain.solid(b.x + 5, b.y + 10)) {
      b.vy = Math.min(600, b.vy + C.GRAVITY * dt); b.y += b.vy * dt;
      if (terrain.solid(b.x, b.y + 10)) { while (terrain.solid(b.x, b.y + 9)) b.y -= 1; b.vy = 0; }
    } else b.vy = 0;
    if (b.y > C.WATER_Y + 4) { b.dead = true; b.quiet = true; broadcast({ t: 'fx', k: 'splash', x: b.x, y: C.WATER_Y }); }
  }
  for (let i = barrels.length - 1; i >= 0; i--) {
    const b = barrels[i];
    if (!b.dead) continue;
    barrels.splice(i, 1);
    if (!b.quiet) {
      explode(b.x, b.y, 44, 62, b.by, 'barrel', 0);
      for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + rand(-1.2, 1.2), sp = rand(80, 240); fires.push({ x: b.x, y: b.y - 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(3, 5), owner: b.by, stuck: false }); }
    }
    setTimeout(() => { if (barrels.length < cfg.barrels) placeBarrel(); }, 30000);
  }
}

// Tell everyone when someone is about to win, so the end of a round never comes out of nowhere:
// a first warning within ~20% of the crystal target, and again at the last few.
let timeWarned = false;
function warnNearWin(p, left) {
  const first = Math.max(3, Math.round(cfg.target * 0.2));
  const stage = left <= 2 ? 2 : left <= first ? 1 : 0;
  if (!stage || (p.warnedLeft || 0) >= stage) return;
  p.warnedLeft = stage;
  broadcast({ t: 'near', id: p.id, left });
}

// The player wearing the crown: alone in the lead (kills in Deathmatch, crystals in Harvester).
function crownHolder() {
  if (mode === 'ctf') return null;
  let best = null, bs = 0, tie = false;
  for (const p of players.values()) {
    if (!p.joined) continue;
    const s = mode === 'harvest' ? p.gems : p.kills;
    if (s > bs) { bs = s; best = p; tie = false; } else if (s === bs && s > 0) tie = true;
  }
  return tie ? null : best;
}

// ---------------------------------------------------------------- random events
// Every minute or so something happens for a few seconds: a meteor shower, low gravity, a blackout,
// a frenzy (more damage, faster reloads) or, in Harvester, a crystal rush.
const EVENTS = { meteor: { dur: 16 }, lowgrav: { dur: 20 }, dark: { dur: 22 }, frenzy: { dur: 15 }, rush: { dur: 14, harvest: true } };
const BASE_GRAVITY = C.GRAVITY;
let event = null, nextEventAt = 0, lastEventK = '';
function scheduleEvent() {
  const every = Number(process.env.EVENT_EVERY); // testing: a fixed gap in seconds
  nextEventAt = !cfg.events ? 0 : every > 0 ? now() + every * 1000 : now() + (rand(45, 80) * 1000) / cfg.events;
}
function startEvent() {
  const kinds = process.env.EVENT_ONLY ? [process.env.EVENT_ONLY] : Object.keys(EVENTS).filter((k) => k !== lastEventK && (!EVENTS[k].harvest || mode === 'harvest'));
  const k = kinds[(Math.random() * kinds.length) | 0];
  event = { k, until: now() + EVENTS[k].dur * 1000, acc: 0 };
  lastEventK = k;
  if (k === 'lowgrav') C.GRAVITY = BASE_GRAVITY * 0.45;
  broadcast({ t: 'event', k, d: EVENTS[k].dur });
}
function endEvent(quiet) {
  C.GRAVITY = BASE_GRAVITY;
  event = null;
  if (!quiet) broadcast({ t: 'event', k: null });
  scheduleEvent();
}
function updateEvents(dt) {
  const t = now();
  if (event && t >= event.until) endEvent();
  if (!event && nextEventAt && t >= nextEventAt) {
    if (roundOverAt || ![...players.values()].some((p) => p.joined && !p.bot)) scheduleEvent();
    else startEvent();
  }
  if (!event) return;
  event.acc += dt;
  if (event.k === 'meteor') {
    while (event.acc >= 0.32) {
      event.acc -= 0.32;
      spawnProjectile({ type: 'meteor', x: rand(60, C.MAP_W - 60), y: rand(-320, -200), vx: rand(-140, 140), vy: rand(220, 380), owner: 0, weapon: 'meteor', radius: rand(22, 34), damage: 34, grav: 1, contact: true, life: 10 });
    }
  } else if (event.k === 'rush') {
    while (event.acc >= 0.22) { event.acc -= 0.22; rainGem(false); }
  } else event.acc = 0;
}

// ---------------------------------------------------------------- sentry turrets
// Neutral auto-turrets on the ground: they track the nearest player in sight and fire short bursts.
// Shoot or blow them up (they come back elsewhere after a while). Kills by a sentry belong to nobody.
const SENTRY = { hp: 90, range: 470, turn: 3.2, lock: 0.55, burst: 3, gap: 0.1, reload: 1.8, dmg: 5, speed: 1250, spread: 0.05, respawn: 35000 };
function placeSentry() {
  for (let tries = 0; tries < 300; tries++) {
    const x = rand(160, C.MAP_W - 160), y = terrain.surfaceBelow(x, cfg.roof ? 30 : 60);
    if (y === null || y < 120 || terrain.solid(x, y - 26) || terrain.solid(x - 10, y - 14) || terrain.solid(x + 10, y - 14)) continue;
    if (sentries.some((s) => Math.hypot(s.x - x, s.y - y) < 420) || barrels.some((b) => Math.hypot(b.x - x, b.y - y) < 60)) continue;
    sentries.push({ id: nextSentryId++, x, y: y - 8, vy: 0, hp: SENTRY.hp, aim: -Math.PI / 2, target: 0, lockT: 0, shots: 0, nextShot: 0, scanT: 0 });
    return;
  }
}
const sentryAt = (x, y, r) => sentries.find((s) => Math.abs(s.x - x) < 9 + r && y > s.y - 14 - r && y < s.y + 8 + r);
function damageSentry(s, dmg, by) {
  if (s.dead || dmg <= 0) return;
  s.hp -= dmg;
  s.lastBy = by;
  if (s.hp > 0) return;
  s.dead = true;
  explode(s.x, s.y - 4, 24, 26, by, 'sentry', 0);
  const p = players.get(by);
  broadcast({ t: 'fx', k: 'sentrydown', x: Math.round(s.x), y: Math.round(s.y), id: by || 0 });
  if (p) broadcast({ t: 'info', m: `${p.name} destroyed a sentry` });
  setTimeout(() => { if (sentries.length < cfg.sentries) placeSentry(); }, SENTRY.respawn);
}
function updateSentries(dt) {
  if (!sentries.length) return;
  const t = now();
  for (const s of sentries) {
    if (s.dead) continue;
    if (!terrain.solid(s.x, s.y + 9) && !terrain.solid(s.x - 6, s.y + 9) && !terrain.solid(s.x + 6, s.y + 9)) { // ground gone: fall
      s.vy = Math.min(600, s.vy + C.GRAVITY * dt); s.y += s.vy * dt;
      if (terrain.solid(s.x, s.y + 9)) { while (terrain.solid(s.x, s.y + 8)) s.y -= 1; s.vy = 0; }
    } else s.vy = 0;
    if (s.y > C.WATER_Y + 4) { s.dead = true; broadcast({ t: 'fx', k: 'splash', x: s.x, y: C.WATER_Y }); setTimeout(() => { if (sentries.length < cfg.sentries) placeSentry(); }, SENTRY.respawn); continue; }
    const ex = s.x, ey = s.y - 9; // the gun's pivot
    s.scanT -= dt;
    if (s.scanT <= 0) { // pick the nearest player it can see
      s.scanT = 0.25;
      let best = null, bd = SENTRY.range;
      for (const p of players.values()) {
        if (!p.alive || t - p.spawnedAt < 1500) continue;
        const d = Math.hypot(p.x - ex, p.y - ey);
        if (d >= bd || (p.pw === 'gh' && d > 140)) continue;
        if (terrain.raycast(ex, ey, p.x, p.y, 10, C.PLAYER_R + 1)) continue;
        best = p; bd = d;
      }
      if ((best ? best.id : 0) !== s.target) { s.target = best ? best.id : 0; s.lockT = 0; if (best) broadcast({ t: 'fx', k: 'lockon', x: Math.round(ex), y: Math.round(ey), id: best.id }); }
    }
    const tg = s.target && players.get(s.target);
    if (!tg || !tg.alive) { s.target = 0; s.aim += dt * 0.6 * Math.sin(t / 900 + s.id); continue; } // idle: slow sweep
    // lead the target a little
    const d = Math.hypot(tg.x - ex, tg.y - ey), lead = d / SENTRY.speed;
    const want = Math.atan2(tg.y + tg.vy * lead - ey, tg.x + tg.vx * lead - ex);
    let da = want - s.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
    s.aim += Math.max(-SENTRY.turn * dt, Math.min(SENTRY.turn * dt, da));
    s.lockT += dt;
    if (s.lockT < SENTRY.lock || Math.abs(da) > 0.2 || t < s.nextShot) continue;
    const a = s.aim + (Math.random() - 0.5) * 2 * SENTRY.spread;
    const mx = ex + Math.cos(s.aim) * 12, my = ey + Math.sin(s.aim) * 12;
    spawnProjectile({ type: 'bullet', x: mx, y: my, vx: Math.cos(a) * SENTRY.speed, vy: Math.sin(a) * SENTRY.speed, owner: 0, sentry: s.id, grav: 0.05, contact: true, radius: 3, damage: SENTRY.dmg, weapon: 'sentry', life: 0.6 });
    broadcast({ t: 'fx', k: 'mg', x: Math.round(mx), y: Math.round(my), a: s.aim });
    if (++s.shots >= SENTRY.burst) { s.shots = 0; s.nextShot = t + SENTRY.reload * 1000; } else s.nextShot = t + SENTRY.gap * 1000;
  }
  for (let i = sentries.length - 1; i >= 0; i--) if (sentries[i].dead) sentries.splice(i, 1);
}

// ---------------------------------------------------------------- rolling boulders
// Loose round rocks: they roll down slopes, bounce, get thrown by blasts and shoved by anyone walking into
// them. Hitting someone fast hurts (blasted ones credit whoever blasted them). They prefer high ground.
function placeRoller() {
  let best = null, bestY = 1e9;
  for (let tries = 0; tries < 40; tries++) {
    const x = rand(160, C.MAP_W - 160), y = terrain.surfaceBelow(x, cfg.roof ? 30 : 60);
    if (y === null || y < 110) continue;
    const r = rand(10, 15);
    if (terrain.circleHit(x, y - r - 2, r) || rollers.some((b) => Math.hypot(b.x - x, b.y - y) < 80)) continue;
    if (y < bestY) { bestY = y; best = { x, y: y - r - 1, r }; } // the highest of a few tries: room to roll
  }
  if (best) rollers.push({ id: nextRollerId++, x: best.x, y: best.y, r: best.r, vx: 0, vy: 0, rot: 0, by: 0, byUntil: 0, hits: new Map() });
}
function pushRollers(x, y, reach, force, by) {
  const t = now();
  for (const b of rollers) {
    const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy);
    if (d >= reach + b.r) continue;
    const f = (1 - Math.max(0, d - b.r) / reach) * force * (12 / b.r), ux = d > 0.5 ? dx / d : 0, uy = d > 0.5 ? dy / d : -1;
    b.vx += ux * f; b.vy += uy * f - f * 0.35;
    if (by) { b.by = by; b.byUntil = t + 4000; }
  }
}
function updateRollers(dt) {
  if (!rollers.length) return;
  const t = now(), R = C.PLAYER_R;
  for (const b of rollers) {
    // people: shoved when slow, run over when fast
    const sp = Math.hypot(b.vx, b.vy);
    for (const p of players.values()) {
      if (!p.alive) continue;
      const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy);
      if (d > b.r + R + 1 || d < 0.01) continue;
      if (sp > 170 && (b.vx * -dx + b.vy * -dy) / (d * sp) > 0.2 && t > (b.hits.get(p.id) || 0)) {
        b.hits.set(p.id, t + 700);
        const dmg = Math.round(Math.min(60, (sp - 120) * 0.13 * (b.r / 12)));
        broadcast({ t: 'fx', k: 'crush', x: Math.round(p.x), y: Math.round(p.y), h: dmg });
        impact(p, b.vx * 0.6, b.vy * 0.4 - 140, dmg, t < b.byUntil ? b.by : 0, 'boulder');
        b.vx *= 0.75; b.vy *= 0.75;
      } else if (Math.abs(dy) < b.r + R - 3) { // walking into it from the side: it gets shoved along
        b.vx += Math.sign(dx) * 260 * dt;
      }
    }
    // other boulders: simple push apart
    for (const o of rollers) {
      if (o === b) continue;
      const dx = b.x - o.x, dy = b.y - o.y, d = Math.hypot(dx, dy), min = b.r + o.r;
      if (d < min && d > 0.01) {
        const ux = dx / d, uy = dy / d, push = (min - d) / 2;
        b.x += ux * push; b.y += uy * push; o.x -= ux * push; o.y -= uy * push;
        const rv = (b.vx - o.vx) * ux + (b.vy - o.vy) * uy;
        if (rv < 0) { b.vx -= rv * ux * 0.6; b.vy -= rv * uy * 0.6; o.vx += rv * ux * 0.6; o.vy += rv * uy * 0.6; }
      }
    }
    for (let k = 0; k < 2; k++) { // two substeps
      const h = dt / 2;
      b.vy += C.GRAVITY * h;
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * h) / 4));
      let grounded = false;
      for (let s = 0; s < steps; s++) {
        b.x += (b.vx * h) / steps; b.y += (b.vy * h) / steps;
        const c = terrain.contact(b.x, b.y, b.r);
        if (!c || c.depth <= 0) continue;
        b.x += c.nx * c.depth; b.y += c.ny * c.depth;
        const vn = b.vx * c.nx + b.vy * c.ny;
        if (vn < 0) {
          if (vn < -260) broadcast({ t: 'fx', k: 'thud', x: Math.round(b.x), y: Math.round(b.y + b.r), v: Math.round(-vn) });
          b.vx -= (vn < -120 ? 1.3 : 1) * vn * c.nx; b.vy -= (vn < -120 ? 1.3 : 1) * vn * c.ny; // a little bounce on hard landings
        }
        if (c.ny < -0.3) grounded = true;
      }
      if (grounded) { // rolling resistance: stops on the flat, keeps going downhill
        const damp = Math.hypot(b.vx, b.vy) < 25 ? 6 : 0.35;
        b.vx *= 1 - Math.min(1, damp * h); b.vy *= 1 - Math.min(1, damp * h);
      }
      b.rot += (b.vx * h) / b.r;
    }
    if (b.y > C.WATER_Y + b.r || b.x < -60 || b.x > C.MAP_W + 60) {
      b.dead = true;
      if (b.y > C.WATER_Y) broadcast({ t: 'fx', k: 'splash', x: b.x, y: C.WATER_Y });
      setTimeout(() => { if (rollers.length < cfg.rollers) placeRoller(); }, 20000);
    }
  }
  for (let i = rollers.length - 1; i >= 0; i--) if (rollers[i].dead) rollers.splice(i, 1);
}

// ---------------------------------------------------------------- harvester gems
const gems = [];
let nextGemId = 1;
let gemRefillAt = 0;
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];

// Some crystals fall from the sky (and land on whatever is up there, e.g. the roof), about a third of
// the rest lie loose on a floor (a surface or a cave floor), the others are buried.
function placeGem(initial) {
  if (Math.random() * 100 < cfg.rain) { rainGem(initial); return; }
  if (terrain.movers.length && Math.random() < 0.15) { // a crystal riding a moving platform (in bunkers, on the floor inside)
    const m = terrain.movers[(Math.random() * terrain.movers.length) | 0];
    const floor = m.bunker ? m.parts[0] : m.parts[0];
    gems.push({ id: nextGemId++, x: m.x + rand(-floor[2] + 8, floor[2] - 8), y: m.y + floor[1] - floor[3] - 4, vx: 0, vy: 0, v: Math.random() < 0.35 ? 3 : 1, embedded: false, age: 1 });
    return;
  }
  if (Math.random() < 0.35 && placeSurfaceGem()) return;
  placeBuriedGem();
}
function rainGem(initial) {
  const x = rand(140, C.MAP_W - 140), y = initial ? rand(-400, -20) : rand(-60, -20);
  gems.push({ id: nextGemId++, x, y, vx: rand(-20, 20), vy: rand(0, 60), v: Math.random() < 0.2 ? 3 : 1, embedded: false, age: 1, sky: 1, chute: true });
}

function placeSurfaceGem() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(120, C.MAP_W - 120);
    let y = rand(60, C.WATER_Y - 60);
    if (terrain.solid(x, y)) continue;
    while (y < C.WATER_Y - 12 && !terrain.solid(x, y + 4)) y += 2; // drop onto whatever floor is below
    if (y >= C.WATER_Y - 12) continue;
    if (terrain.solid(x, y - 8)) continue;
    gems.push({ id: nextGemId++, x, y, vx: 0, vy: 0, v: Math.random() < 0.15 ? 3 : 1, embedded: false, age: 1 });
    return true;
  }
  return false;
}

// Buried crystal: inside rock, but close enough to a surface to be dug out.
function placeBuriedGem() {
  for (let tries = 0; tries < 300; tries++) {
    const x = rand(150, C.MAP_W - 150), y = rand(110, Math.min(C.WATER_Y, C.MAP_H) - 30);
    if (!terrain.solid(x, y) || terrain.matAt(x, y) >= 1) continue; // only in diggable soil (not stone bricks, boulders or steel)
    let air = false, buried = true;
    for (const [dx, dy] of DIRS8) {
      if (!terrain.solid(x + dx * 26, y + dy * 26)) air = true;
      if (!terrain.solid(x + dx * 7, y + dy * 7)) buried = false;
    }
    if (!air || !buried) continue;
    gems.push({ id: nextGemId++, x, y, vx: 0, vy: 0, v: Math.random() < 0.2 ? 3 : 1, embedded: true });
    return;
  }
}

function dropGems(x, y, total) {
  // a dead player's crystals scatter widely and don't fly to anyone: you have to go and touch each one
  const pieces = Math.min(12, total);
  if (total > 0) broadcast({ t: 'fx', k: 'spill', x: Math.round(x), y: Math.round(y), n: total });
  for (let i = 0; i < pieces; i++) {
    const v = Math.floor(total / pieces) + (i < total % pieces ? 1 : 0);
    const a = -Math.PI / 2 + rand(-1.3, 1.3), sp = rand(160, 380);
    gems.push({ id: nextGemId++, x, y: y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, v, embedded: false, age: 0, spill: true });
  }
}

function updateGems(dt) {
  if (mode !== 'harvest') return;
  const t = now();
  if (cfg.respawn > 0 && gems.length < cfg.gems && t > gemRefillAt) { placeGem(); gemRefillAt = t + cfg.respawn * 1000; }
  for (const g of gems) {
    if (g.dead) continue;
    if (g.embedded) {
      // shallow crystals pop out when you stand right next to them (no need to dig the last bit)
      let close = false;
      for (const p of players.values()) if (p.alive && Math.hypot(p.x - g.x, p.y - g.y) < 24) { close = true; break; }
      if (terrain.solid(g.x, g.y) && !close) continue;
      g.embedded = false; g.vx = rand(-40, 40); g.vy = -80; g.age = 0; // dug free
    }
    g.age = (g.age || 0) + dt;
    if (terrain.movers.length) { // resting on a platform: ride along with it
      const pt = terrain.moverPartAt(g.x, g.y, 2);
      if (pt) { g.chute = false; const m = terrain.movers[terrain.lastMover]; g.y = pt[1] - pt[3] - 4; g.vy = Math.min(g.vy, m.vy); g.x += m.vx * dt; g.vx = 0; }
    }
    if (g.chute) { // floating down on a little parachute, swaying in the wind: grab it in mid-air
      g.vy = Math.min(g.vy + C.GRAVITY * dt, 55);
      g.vx += ((wind * 0.25 + Math.sin(g.age * 1.7 + g.id) * 28) - g.vx) * Math.min(1, dt * 2);
    } else g.vy = Math.min(600, g.vy + C.GRAVITY * dt);
    const steps = Math.max(1, Math.ceil((Math.hypot(g.vx, g.vy) * dt) / 2));
    for (let i = 0; i < steps; i++) {
      const nx = g.x + (g.vx * dt) / steps;
      if (terrain.solid(nx, g.y)) g.vx *= -0.4; else g.x = nx;
      const ny = g.y + (g.vy * dt) / steps;
      if (terrain.solid(g.x, ny + 3)) { g.vy = g.vy > 80 ? -g.vy * 0.35 : 0; g.vx *= 0.8; g.chute = false; break; } // landed: the chute folds
      g.y = ny;
    }
    if (g.y > C.WATER_Y + 2 || g.y > C.MAP_H + 50 || g.x < -100 || g.x > C.MAP_W + 100) {
      g.dead = true;
      broadcast({ t: 'fx', k: 'splash', x: g.x, y: C.WATER_Y });
      continue;
    }
    if (g.age < 0.15) continue;
    // magnet: loose crystals close to a player fly to them
    const big = g.v >= 3, grab = g.spill ? (big ? 24 : 18) : big ? BIG_GRAB : GEM_GRAB;
    let near = null, nd = g.spill ? 0 : (cfg.magnet || 0) * (big ? 1.4 : 1); // spilled crystals: never pulled
    for (const p of players.values()) {
      if (!p.alive) continue;
      const d = Math.hypot(p.x - g.x, p.y - g.y);
      if (d < nd) { nd = d; near = p; }
    }
    if (near && nd > grab) {
      const k = Math.min(1, (dt * 400) / nd);
      g.x += (near.x - g.x) * k; g.y += (near.y - g.y) * k; g.vx = 0; g.vy = 0;
    }
    for (const p of players.values()) {
      if (!p.alive || Math.hypot(p.x - g.x, p.y - g.y) > grab) continue;
      g.dead = true;
      p.gems += g.v;
      broadcast({ t: 'fx', k: 'gem', x: g.x, y: g.y, id: p.id, v: g.v, air: g.chute ? 1 : 0 });
      if (p.gems >= cfg.target) finishRound(p, 'target');
      else warnNearWin(p, cfg.target - p.gems);
      break;
    }
  }
  for (let i = gems.length - 1; i >= 0; i--) if (gems[i].dead) gems.splice(i, 1);
}

const players = new Map(); // id -> player
const projectiles = [];
const crates = [];
let nextId = 1;
let nextProjId = 1;
let nextCrateId = 1;
let lastCrateAt = Date.now();

// The game clock. It stops while the game is paused, so every timer (round, power-ups, events, cooldowns)
// simply waits.
let pausedAt = 0, pausedTotal = 0, pausedBy = '';
const now = () => (pausedAt || Date.now()) - pausedTotal;
function setPause(on, by) {
  if (!!pausedAt === on) return;
  if (on) { pausedAt = Date.now(); pausedBy = by; }
  else { pausedTotal += Date.now() - pausedAt; pausedAt = 0; }
  broadcast({ t: 'pause', on: on ? 1 : 0, by, endsIn: roundEndAt ? Math.max(0, roundEndAt - now()) : 0 });
  console.log(`[pause] ${on ? 'paused' : 'resumed'} by ${by}`);
}
const rand = (a, b) => a + Math.random() * (b - a);

function send(p, msg) {
  if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg));
}
function broadcast(msg) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (p.ws && p.ws.readyState === 1 && p.joined) p.ws.send(s);
}

// ---------------------------------------------------------------- spawning
// range: [xmin, xmax] to spawn in (teams spawn on their own side); base: a flag spot (no enemy check)
// Respawns go as far as possible from everyone alive (teammates in CTF don't count), and away from
// armed mines and fire. `base`: a CTF flag spot instead (lowest open floor).
function findSpawn(range, base, who) {
  const R = C.PLAYER_R;
  let best = null, bestScore = -1e9;
  const others = [];
  if (!base) for (const p of players.values()) if (p.alive && p !== who && !(mode === 'ctf' && who && p.team === who.team)) others.push(p);
  const hazards = base ? [] : projectiles.filter((q) => q.type === 'mine' || q.type === 'spike' || q.type === 'dynamite').concat(fires);
  for (let attempt = 0; attempt < 50; attempt++) {
    const x = range ? rand(range[0], range[1]) : rand(260, C.MAP_W - 260);
    const spots = [];
    // floors only: where the column turns from air into ground (cheap tests first)
    let prevSolid = true;
    for (let y = 40; y < Math.min(C.WATER_Y, C.MAP_H) - 40; y++) {
      const s = terrain.solid(x, y + R + 1);
      if (s && !prevSolid && !terrain.circleHit(x, y, R) && !terrain.circleHit(x, y - 12, R) && terrain.moverAt(x, y + R + 1, 4) < 0) {
        spots.push(y);
        y += 20;
        prevSolid = true;
        continue;
      }
      prevSolid = s;
    }
    if (!spots.length) continue;
    if (base) { // bases prefer the lowest open floor (not the roof)
      const y = spots[spots.length - 1], score = y + Math.random() * 50;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
      continue;
    }
    for (const y of spots) {
      let minD = 3000;
      for (const p of others) minD = Math.min(minD, Math.hypot(p.x - x, p.y - y));
      let score = minD + Math.random() * 40;
      for (const h of hazards) if (Math.hypot(h.x - x, h.y - y) < 90) score -= 400;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return best || { x: C.MAP_W / 2, y: 100 };
}

function spawnPlayer(p) {
  const s = findSpawn(mode === 'ctf' && p.team >= 0 ? (p.team === 0 ? [150, C.MAP_W * 0.3] : [C.MAP_W * 0.7, C.MAP_W - 150]) : null, false, p);
  p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
  p.hp = C.MAX_HP;
  p.alive = true;
  p.rope = null;
  p.lastHitBy = 0;
  p.spawnedAt = now();
  p.streak = 0;
  p.bubbleUntil = 0; p.defOn = false; p.defEnergy = 1; p.lanceUntil = 0; p.bersUntil = 0; p.bersKeep = 1;
  if (p.body) p.body.lanceT = 0;
  if (p.bot) { p.body = Phys.newBody(s.x, s.y); p.ai.pending = null; p.charge = 0; }
  send(p, { t: 'spawn', x: s.x, y: s.y });
}

// ---------------------------------------------------------------- damage
// Damage after friendly fire, crystal shield and armor. Returns the damage actually done.
function hurt(p, amount, attackerId, weapon) {
  if (!p.alive || amount <= 0) return 0;
  // short spawn protection
  if (now() - p.spawnedAt < 1500) return 0;
  const att = attackerId ? players.get(attackerId) : null;
  if (mode === 'ctf' && !cfg.ff && att && att !== p && att.team === p.team) return 0;
  if (att && att !== p && att.pw === 'od') amount *= 2; // Overdrive
  if (att && att !== p) amount *= bonusStats(att).dmg; // Berserker rage
  if (event && event.k === 'frenzy') amount *= 1.5;
  if (bubbleOn(p)) amount *= 1 - WEAPONS[BUBBLE].absorb;
  if (mode === 'harvest' && cfg.shield && p.gems > 0) amount *= 1 - Math.min(0.6, (p.gems * cfg.shield) / 100);
  if (p.armor > 0) { const soak = Math.min(p.armor, amount * 0.6); p.armor -= soak; amount -= soak; }
  p.hp -= amount;
  p.lastHurtAt = now();
  if (att && att !== p && amount > 0) send(att, { t: 'hm', d: Math.round(amount), k: p.hp <= 0 ? 1 : 0, w: weapon });
  if (attackerId && attackerId !== p.id) { p.lastHitBy = attackerId; p.lastHitAt = now(); p.lastHitWeapon = weapon; }
  if (p.hp <= 0) killPlayer(p, attackerId, weapon);
  return amount;
}

function killPlayer(p, killerId, weapon) {
  if (!p.alive) return;
  p.alive = false;
  p.hp = 0;
  p.deaths++;
  p.respawnAt = now() + C.RESPAWN_MS;
  p.armor = 0;
  if (mode === 'harvest' && p.gems > 0 && cfg.loss) {
    // spilled on the ground for anyone to grab: a share (loss > 0, in %) or a fixed number (loss < 0)
    const drop = cfg.loss > 0 ? Math.ceil((p.gems * cfg.loss) / 100) : Math.min(p.gems, -cfg.loss);
    p.gems -= drop;
    dropGems(p.x, p.y, drop);
  }
  dropFlag(p);
  p.streak = 0;
  const killer = killerId && killerId !== p.id ? players.get(killerId) : null;
  let multi = 0, streak = 0, fb = 0, rv = 0, ks = 0;
  const king = crownHolder();
  if (killer && !(mode === 'ctf' && killer.team === p.team)) {
    if (!firstBlood) { firstBlood = true; fb = 1; }
    if (killer.lastKilledBy === p.id) { rv = 1; killer.lastKilledBy = 0; } // payback
    if (king === p) ks = 1; // took down the leader
    killer.kills++;
    const t = now();
    killer.multi = t - (killer.lastKillAt || 0) < 4000 ? (killer.multi || 1) + 1 : 1;
    killer.lastKillAt = t;
    killer.streak = (killer.streak || 0) + 1;
    multi = killer.multi; streak = killer.streak;
    if (killer.bersKeep > 1 && !berserkOn(killer)) { // a kill after the rage uses up the kept bonus
      killer.bersKeep = 1;
      send(killer, { t: 'fx', k: 'ragespent', x: Math.round(killer.x), y: Math.round(killer.y) });
    }
  }
  p.lastKilledBy = killer ? killer.id : 0;
  broadcast({ t: 'kill', k: killer ? killer.id : 0, v: p.id, w: weapon, m: multi, s: streak, fb, rv, ks });
}

// Remove terrain only (digging, laser burn): no damage, no knockback.
function carveOnly(x, y, radius, kind) {
  x = Math.round(x); y = Math.round(y);
  terrain.carve(x, y, radius);
  carves.push([x, y, radius]);
  broadcast({ t: 'boom', x, y, r: radius, k: kind });
}

function explode(x, y, radius, damage, ownerId, weapon, kind) {
  x = Math.round(x); y = Math.round(y);
  terrain.carve(x, y, radius);
  carves.push([x, y, radius]);

  const reach = radius * 1.5;
  for (const g of gems) {
    if (g.embedded) continue;
    const d = Math.hypot(g.x - x, g.y - y);
    if (d < reach && d > 0.5) { const f = (1 - d / reach) * (150 + radius * 8); g.vx += ((g.x - x) / d) * f; g.vy += ((g.y - y) / d) * f - 60; g.chute = false; } // a blast shreds the parachute
  }
  for (const b of barrels) if (!b.boomAt && Math.hypot(b.x - x, b.y - y) < radius + 12) igniteBarrel(b, ownerId, 130 + Math.random() * 90); // chain reaction
  for (const s of sentries) { const d = Math.max(0, Math.hypot(s.x - x, s.y - 6 - y) - 8); if (d < reach) damageSentry(s, damage * (1 - d / reach) * 1.2, ownerId); }
  if (rollers.length) pushRollers(x, y, reach * 1.2, 180 + radius * 9, ownerId);
  const hits = [];
  const owner = players.get(ownerId);
  for (const p of players.values()) {
    if (!p.alive) continue;
    const dx = p.x - x, dy = p.y - y;
    const dist = Math.hypot(dx, dy);
    const d = Math.max(0, dist - C.PLAYER_R);
    if (d >= reach) continue;
    const f = 1 - d / reach;
    let dmg = Math.round(damage * f);
    if (p.id === ownerId) dmg = Math.round(dmg * 0.6);
    const shielded = dist > C.PLAYER_R + 4 && (bubbleOn(p) || deflects(p, x, y)); // a blast right on you gets through
    if (shielded && !bubbleOn(p)) dmg = Math.round(dmg * 0.2);
    if (now() - p.spawnedAt < 1500) dmg = 0; // spawn protection
    if (mode === 'ctf' && !cfg.ff && owner && owner !== p && owner.team === p.team) dmg = 0;
    const nx = dist > 0.5 ? dx / dist : 0, ny = dist > 0.5 ? dy / dist : -1;
    const kb = (120 + radius * 9) * f * (shielded ? 0.35 : 1);
    hits.push({ p, dmg, vx: nx * kb, vy: ny * kb - 80 * f });
  }
  broadcast({ t: 'boom', x, y, r: radius, k: kind || 0, h: hits.filter((h) => h.dmg > 0).map((h) => [h.p.id, h.dmg]) });
  for (const h of hits) impact(h.p, h.vx, h.vy, h.dmg, ownerId, weapon);
}

// Knockback + damage. Humans move themselves, so they get told; bots are pushed directly.
function impact(p, vx, vy, dmg, ownerId, weapon) {
  if (p.bot && p.body) { p.body.vx += vx; p.body.vy += vy; p.body.jumpLock = 0.1; }
  send(p, { t: 'hit', vx, vy, d: dmg });
  hurt(p, dmg, ownerId, weapon);
}

// ---------------------------------------------------------------- projectiles
function spawnProjectile(o) {
  o.id = nextProjId++;
  o.age = 0;
  projectiles.push(o);
  return o;
}

function handleFire(p, msg) {
  if (!p.alive) return;
  const w = WEAPONS[msg.w | 0];
  if (!w || wOff[msg.w | 0]) return;
  const t = now();
  const last = p.lastFire[msg.w | 0] || 0;
  if (t - last < w.cooldown * 1000 * 0.85 * (event && event.k === 'frenzy' ? 0.5 : 1)) return;
  p.lastFire[msg.w | 0] = t;

  const ang = Number(msg.a) || 0;
  const power = Math.max(0, Math.min(1, Number(msg.p) || 0));
  // trust the client's position if it is near what we last heard
  let ox = Number(msg.x), oy = Number(msg.y);
  if (!isFinite(ox) || !isFinite(oy) || Math.hypot(ox - p.x, oy - p.y) > 80) { ox = p.x; oy = p.y; }
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const sx = ox + dx * (C.PLAYER_R + 4), sy = oy + dy * (C.PLAYER_R + 4);

  if (w.key === 'shotgun') {
    for (let i = 0; i < w.pellets; i++) {
      const a = ang + (Math.random() - 0.5) * 2 * w.spread;
      const sp = w.speed * rand(0.9, 1.05);
      spawnProjectile({ type: 'pellet', x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, owner: p.id, grav: 0.15, contact: true, radius: w.radius, damage: w.damage, weapon: w.key, life: 0.8 });
    }
    broadcast({ t: 'fx', k: 'shot', x: sx, y: sy, a: ang });
    return;
  }

  const wi = msg.w | 0;
  if (w.mag) { // weapons that overheat: every shot adds heat, a full bar locks them until they cool
    if (p.locked[wi]) return;
    p.heat[wi] = Math.min(1, (p.heat[wi] || 0) + 1 / w.mag);
    p.heatIdle[wi] = 0;
    if (p.heat[wi] >= 1) p.locked[wi] = true;
  }

  if (w.key === 'mg') {
    const a = ang + (Math.random() - 0.5) * 2 * w.spread;
    spawnProjectile({ type: 'bullet', x: sx, y: sy, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, owner: p.id, grav: 0.05, contact: true, radius: w.radius, damage: w.damage, weapon: w.key, life: 0.9 });
    broadcast({ t: 'fx', k: 'mg', x: sx, y: sy, a: ang });
    return;
  }

  if (w.key === 'sniper') {
    spawnProjectile({ type: 'slug', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, grav: 0.02, contact: true, radius: w.radius, damage: w.damage, head: w.head, weapon: w.key, life: w.range / w.speed });
    broadcast({ t: 'fx', k: 'snipe', x: sx, y: sy, a: ang, id: p.id });
    return;
  }

  if (w.key === 'rockets') {
    const a = ang + (Math.random() - 0.5) * 2 * w.spread;
    spawnProjectile({ type: 'mini', x: sx, y: sy, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, owner: p.id, grav: 0.25, contact: true, radius: w.radius, damage: w.damage, weapon: w.key, life: 3 });
    broadcast({ t: 'fx', k: 'pod', x: sx, y: sy, a: ang });
    return;
  }

  if (w.key === 'missile') {
    spawnProjectile({ type: 'missile', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: 0, contact: true, fuel: w.fuel, turn: w.turn * (cfg.mturn || 1), maxSpeed: w.maxSpeed });
    broadcast({ t: 'fx', k: 'launch', x: sx, y: sy, a: ang });
    return;
  }

  // cursor (airstrike / teleport target): sent with the shot, else the last one we heard
  const tx = isFinite(msg.mx) ? Number(msg.mx) : p.cursorX ?? ox, ty = isFinite(msg.my) ? Number(msg.my) : p.cursorY ?? oy;
  if (w.key === 'rail') { fireRail(p, w, sx, sy, dx, dy); return; }
  if (w.key === 'bubble') { p.bubbleUntil = t + w.dur * 1000; broadcast({ t: 'fx', k: 'bubble', id: p.id, x: Math.round(p.x), y: Math.round(p.y) }); return; }
  if (w.hold) return; // deflector / scutum: held, see the 'shield' message
  if (w.key === 'berserk') {
    p.bersStart = t; p.bersUntil = t + w.dur * 1000;
    broadcast({ t: 'fx', k: 'berserk', id: p.id, x: Math.round(p.x), y: Math.round(p.y) });
    return;
  }
  if (w.key === 'lance') { startLance(p, w, ang); return; }
  if (w.key === 'tesla') { fireTesla(p, w, sx, sy, ang); return; }
  if (w.key === 'teleport') { teleport(p, w, tx, ty); return; }
  if (w.key === 'airstrike') {
    const ax = Math.max(40, Math.min(C.MAP_W - 40, tx));
    for (let i = 0; i < w.bombs; i++) {
      const bx = ax + (i - (w.bombs - 1) / 2) * 30 + rand(-6, 6);
      spawnProjectile({ type: 'bomb', x: bx - 85, y: -420 - i * 60, vx: 50, vy: 120, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: 1, contact: true, life: 8 });
    }
    broadcast({ t: 'fx', k: 'airstrike', x: Math.round(ax), id: p.id });
    return;
  }
  if (w.key === 'drill') {
    spawnProjectile({ type: 'drill', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: 0.12, contact: true, drillT: 0, carveAcc: 0, life: 4 });
    broadcast({ t: 'fx', k: 'launch', x: sx, y: sy, a: ang });
    return;
  }
  if (w.key === 'ricochet') {
    spawnProjectile({ type: 'ricochet', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: 0, life: w.life, bounces: 0 });
    broadcast({ t: 'fx', k: 'ricochet', x: sx, y: sy, a: ang });
    return;
  }
  if (w.key === 'caltrops') {
    for (let i = 0; i < w.count; i++) {
      const a = ang + rand(-0.45, 0.45), s = w.speed * rand(0.45, 1.05);
      spawnProjectile({ type: 'spike', x: sx, y: sy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, owner: p.id, weapon: w.key, damage: w.damage, grav: 1, bounce: 0.35, life: w.life * rand(0.85, 1.1) });
    }
    broadcast({ t: 'fx', k: 'throw', x: sx, y: sy, a: ang });
    return;
  }
  if (w.key === 'boomerang') {
    spawnProjectile({ type: 'boomerang', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, damage: w.damage, grav: 0, bounce: 0.6, life: w.life, hit: new Set(), spin: dx >= 0 ? 1 : -1 });
    broadcast({ t: 'fx', k: 'throw', x: sx, y: sy, a: ang });
    return;
  }

  const sp = w.minSpeed + (w.maxSpeed - w.minSpeed) * power;
  const base = { x: sx, y: sy, vx: dx * sp, vy: dy * sp, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage };
  if (w.key === 'mine') {
    const mine = projectiles.filter((q) => q.type === 'mine' && q.owner === p.id && !q.dead);
    if (mine.length >= w.max) detonate(mine[0]); // too many: the oldest goes off
    spawnProjectile(Object.assign(base, { type: 'mine', grav: 1, bounce: 0.2, stick: true, life: w.life }));
  } else if (w.key === 'sticky') spawnProjectile(Object.assign(base, { type: 'sticky', grav: 1, stick: true, stickPlayers: true, fuse: w.fuse }));
  else if (w.key === 'vortex') spawnProjectile(Object.assign(base, { type: 'vortex', grav: 1, bounce: 0.4, fuse: w.fuse }));
  else if (w.key === 'mudball') spawnProjectile(Object.assign(base, { type: 'mudball', grav: 1, contact: true, armAt: 0.04 }));
  else if (w.key === 'hopper') spawnProjectile(Object.assign(base, { type: 'hopper', grav: 1, hops: 0, life: 12 }));
  else if (w.key === 'dynamite') spawnProjectile(Object.assign(base, { type: 'dynamite', grav: 1, bounce: 0.15, fuse: w.fuse }));
  if (w.key === 'bazooka') spawnProjectile(Object.assign(base, { type: 'rocket', grav: 1, contact: true }));
  else if (w.key === 'grenade') spawnProjectile(Object.assign(base, { type: 'grenade', grav: 1, bounce: 0.45, fuse: w.fuse }));
  else if (w.key === 'molotov') spawnProjectile(Object.assign(base, { type: 'molotov', grav: 1, contact: true, armAt: 0.05 }));
  else if (w.key === 'cluster') spawnProjectile(Object.assign(base, { type: 'cluster', grav: 1, bounce: 0.4, fuse: w.fuse }));
  broadcast({ t: 'fx', k: w.key === 'bazooka' ? 'launch' : 'throw', x: sx, y: sy, a: ang });
}

// ---------------------------------------------------------------- instant weapons
// Railgun: pierces terrain (thin tunnel) and every player on the line; each one pierced softens the hit.
function fireRail(p, w, sx, sy, dx, dy) {
  let ex = sx, ey = sy, mult = 1, lastHole = -99;
  const holes = [], hitIds = new Set(), sh = shieldUsers();
  rail: for (let t = 0; t <= w.range; t += 3) {
    const x = sx + dx * t, y = sy + dy * t;
    ex = x; ey = y;
    if (y > C.WATER_Y || x < -20 || x > C.MAP_W + 20 || y < -200) break;
    for (const q of sh) if (q !== p && Math.hypot(q.x - x, q.y - y) < shieldR(q) && shieldBlocks(q, sx, sy)) { shieldHit(q, x, y, 0.25); break rail; }
    if (terrain.matAt(x, y) === 2 && terrain.solid(x, y)) break; // steel stops it
    if (barrels.length) { const bb = barrelAt(x, y, 2); if (bb) igniteBarrel(bb, p.id, 40); }
    if (sentries.length) { const st = sentryAt(x, y, 1); if (st && !hitIds.has('s' + st.id)) { hitIds.add('s' + st.id); damageSentry(st, w.damage * mult, p.id); } }
    if (terrain.solid(x, y)) { if (!holes.length) mult *= 0.6; if (t - lastHole >= 9 && holes.length < 60) { lastHole = t; holes.push([Math.round(x), Math.round(y)]); } } // through rock it loses punch
    for (const q of players.values()) {
      if (q === p || !q.alive || hitIds.has(q.id)) continue;
      if (Math.hypot(q.x - x, q.y - y) > C.PLAYER_R + 3) continue;
      hitIds.add(q.id);
      const dmg = now() - q.spawnedAt < 1500 ? 0 : Math.round(w.damage * mult);
      mult *= 0.8;
      broadcast({ t: 'boom', x: Math.round(q.x), y: Math.round(q.y), r: 0, k: 4, h: dmg > 0 ? [[q.id, dmg]] : [] });
      impact(q, dx * 160, dy * 160 - 40, dmg, p.id, 'rail');
    }
  }
  for (const [x, y] of holes) { terrain.carve(x, y, w.hole); carves.push([x, y, w.hole]); }
  broadcast({ t: 'fx', k: 'rail', x: Math.round(sx), y: Math.round(sy), ex: Math.round(ex), ey: Math.round(ey), id: p.id, holes, r: w.hole });
  impact(p, -dx * 120, -dy * 90, 0, p.id, 'rail'); // recoil
}

// Tesla: lightning to the nearest enemy in sight, then on to more nearby; misses crackle into the ground.
function fireTesla(p, w, sx, sy, ang) {
  const pts = [[Math.round(sx), Math.round(sy)]], hit = new Set([p.id]);
  let fx = sx, fy = sy, dmg = w.damage, range = w.range;
  for (let n = 0; n <= w.chain; n++) {
    let best = null, bd = range;
    for (const q of players.values()) {
      if (hit.has(q.id) || !q.alive) continue;
      if (mode === 'ctf' && !cfg.ff && q.team === p.team) continue;
      const d = Math.hypot(q.x - fx, q.y - fy);
      if (n === 0) { // the first jump goes roughly where we aim
        let da = Math.abs(Math.atan2(q.y - sy, q.x - sx) - ang); if (da > Math.PI) da = 2 * Math.PI - da;
        if (da > 0.9) continue;
      }
      if (d < bd && !terrain.raycast(fx, fy, q.x, q.y, 4, C.PLAYER_R + 1)) { bd = d; best = q; }
    }
    if (!best) break;
    if (shieldBlocks(best, fx, fy)) { // the arc splashes on the shield
      const d = Math.hypot(best.x - fx, best.y - fy) || 1, r = shieldR(best);
      const hx = best.x - ((best.x - fx) / d) * r, hy = best.y - ((best.y - fy) / d) * r;
      pts.push([Math.round(hx), Math.round(hy)]);
      shieldHit(best, hx, hy, 0.15);
      break;
    }
    hit.add(best.id);
    pts.push([Math.round(best.x), Math.round(best.y)]);
    const d = now() - best.spawnedAt < 1500 ? 0 : Math.round(dmg);
    const ux = (best.x - fx) / (bd || 1), uy = (best.y - fy) / (bd || 1);
    broadcast({ t: 'boom', x: Math.round(best.x), y: Math.round(best.y), r: 0, k: 4, h: d > 0 ? [[best.id, d]] : [] });
    impact(best, ux * 90, uy * 90 - 60, d, p.id, 'tesla');
    fx = best.x; fy = best.y; dmg *= 0.7; range = w.chainRange;
  }
  if (pts.length === 1) { // nobody in reach: arc into whatever is in front
    let ex = sx, ey = sy;
    for (let t = 0; t < 130; t += 3) { ex = sx + Math.cos(ang) * t; ey = sy + Math.sin(ang) * t; if (terrain.solid(ex, ey)) break; }
    pts.push([Math.round(ex), Math.round(ey)]);
  }
  broadcast({ t: 'fx', k: 'tesla', pts, id: p.id });
}

// Teleport to the cursor if there's room there (and it's in range and above the water).
function teleport(p, w, tx, ty) {
  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d > w.range) { tx = p.x + ((tx - p.x) / d) * w.range; ty = p.y + ((ty - p.y) / d) * w.range; }
  if (ty > C.WATER_Y - 12 || tx < 10 || tx > C.MAP_W - 10 || ty < 10) { send(p, { t: 'tp', fail: 1 }); p.lastFire[WEAPONS.indexOf(w)] = 0; return; }
  const free = (x, y) => !terrain.solid(x, y) && DIRS8.every(([a, b]) => !terrain.solid(x + a * (C.PLAYER_R + 1), y + b * (C.PLAYER_R + 1)));
  let ok = free(tx, ty);
  for (let k = 1; !ok && k <= 8; k++) for (const [a, b] of DIRS8) if (!ok && free(tx + a * k * 4, ty + b * k * 4)) { tx += a * k * 4; ty += b * k * 4; ok = true; }
  if (!ok) { send(p, { t: 'tp', fail: 1 }); p.lastFire[WEAPONS.indexOf(w)] = 0; return; }
  broadcast({ t: 'fx', k: 'tp', x: Math.round(p.x), y: Math.round(p.y), ex: Math.round(tx), ey: Math.round(ty), id: p.id });
  p.x = tx; p.y = ty; p.vx = 0; p.vy = 0;
  if (p.bot && p.body) { const b = p.body; b.x = tx; b.y = ty; b.vx = 0; b.vy = 0; Phys.resetRope(b); }
  p.rope = null;
  send(p, { t: 'tp', x: tx, y: ty });
}

// ---------------------------------------------------------------- hussar charge
// The charger moves itself (shared physics: lanceT on the body), the server only checks who the lance
// or the charger's body runs into. Each victim is hit once per charge.
const LANCE = WEAPONS.findIndex((w) => w.key === 'lance');
const lanceOn = (p) => p.alive && p.lanceUntil > now();
function startLance(p, w, ang) {
  p.lanceDir = Math.cos(ang) >= 0 ? 1 : -1;
  p.lanceUntil = now() + w.dur * 1000 + 150; // a little slack for the charger's lag
  p.lanceHit = new Set();
  p.facing = p.lanceDir;
  if (p.bot && p.body) { p.body.lanceT = w.dur; p.body.lanceDir = p.lanceDir; p.body.lanceSpeed = w.speed; }
  broadcast({ t: 'fx', k: 'lance', id: p.id, x: Math.round(p.x), y: Math.round(p.y), f: p.lanceDir });
}
function updateLances() {
  const w = WEAPONS[LANCE];
  for (const p of players.values()) {
    if (!lanceOn(p)) continue;
    const dir = p.lanceDir, tipX = p.x + dir * w.reach, tipY = p.y;
    for (const q of players.values()) {
      if (q === p || !q.alive || p.lanceHit.has(q)) continue;
      if (mode === 'ctf' && !cfg.ff && q.team === p.team) continue;
      // nearest point on the lance, from the charger's middle to the tip (covers body to body too)
      const along = Math.max(0, Math.min(w.reach, (q.x - p.x) * dir));
      if (Math.hypot(q.x - (p.x + dir * along), q.y - tipY) > C.PLAYER_R + 5) continue;
      p.lanceHit.add(q);
      const dmg = deflects(q, p.x, p.y) ? Math.round(w.damage * 0.2) : w.damage; // a deflector turned toward the charge blunts it
      broadcast({ t: 'fx', k: 'lancehit', x: Math.round(q.x), y: Math.round(q.y), id: p.id, f: dir });
      impact(q, dir * w.knock, -230, dmg, p.id, w.key);
    }
    for (const s of sentries) {
      if (s.dead || p.lanceHit.has(s) || Math.hypot(s.x - tipX, s.y - 6 - tipY) > 14) continue;
      p.lanceHit.add(s);
      damageSentry(s, w.damage, p.id);
      broadcast({ t: 'fx', k: 'lancehit', x: Math.round(s.x), y: Math.round(s.y - 6), id: p.id, f: dir });
    }
    for (const b of barrels) if (!b.boomAt && Math.hypot(b.x - tipX, b.y - tipY) < 14) igniteBarrel(b, p.id, 80);
  }
}

// ---------------------------------------------------------------- jump pads & portals
// Players move themselves (shared physics), so the server only spots when someone was thrown by a pad
// or came out of a portal, and tells everyone (for the sound and sparkle).
function gadgetFx() {
  const T = terrain;
  if (!T.pads.length && !T.portals.length) return;
  for (const p of players.values()) {
    if (!p.alive) { p.gx = undefined; continue; }
    if (p.gx !== undefined) {
      if (T.portals.length && Math.hypot(p.x - p.gx, p.y - p.gy) > 150) {
        const pt = T.portalAt(p.gx, p.gy, 45);
        if (pt && Math.hypot(p.x - pt[2], p.y - pt[3]) < 80) broadcast({ t: 'fx', k: 'portal', x: Math.round(pt[0]), y: Math.round(pt[1]), ex: Math.round(pt[2]), ey: Math.round(pt[3]), id: p.id });
      }
      if (T.pads.length && p.vy < -600 && p.gvy > -400) {
        const pd = T.pads.find((q) => Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 40);
        if (pd) broadcast({ t: 'fx', k: 'pad', x: Math.round(pd.x), y: Math.round(pd.y), id: p.id });
      }
    }
    p.gx = p.x; p.gy = p.y; p.gvy = p.vy;
  }
}

// ---------------------------------------------------------------- shields
// Bubble: a sphere around the player for a few seconds (swallows shots, soaks damage).
// Deflector (and the Centurion Shield, which works the same): held; an arc on the aim side that bounces
// shots back and blocks blasts/beams from that side.
const BUBBLE = WEAPONS.findIndex((w) => w.key === 'bubble');
const DEFLECT = WEAPONS.findIndex((w) => w.key === 'deflector');
const bubbleOn = (p) => p.alive && p.bubbleUntil > now();
// Does p's deflector face a hit coming from (x, y)?
function deflects(p, x, y) {
  if (!p.alive || !p.defOn) return false;
  let da = Math.atan2(y - p.y, x - p.x) - p.aim;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  return Math.abs(da) < WEAPONS[DEFLECT].arc;
}
const shieldBlocks = (p, x, y) => bubbleOn(p) || deflects(p, x, y);
const shieldR = (p) => (bubbleOn(p) ? WEAPONS[BUBBLE].radius : p.defOn ? WEAPONS[DEFLECT].radius : 0);
function shieldUsers() {
  const out = [];
  for (const p of players.values()) if (p.alive && (p.defOn || p.bubbleUntil > now())) out.push(p);
  return out;
}
// a hit on a shield: flash + sound, and the deflector pays some energy
function shieldHit(p, x, y, cost) {
  if (!bubbleOn(p) && p.defOn) { p.defEnergy = Math.max(0, p.defEnergy - cost); if (p.defEnergy <= 0) p.defOn = false; }
  const t = now();
  if (t - (p.shieldFxAt || 0) > 60) { p.shieldFxAt = t; broadcast({ t: 'fx', k: 'shieldhit', x: Math.round(x), y: Math.round(y), id: p.id, b: bubbleOn(p) ? 1 : 0 }); }
}
// A projectile reaching someone's shield: the bubble swallows it, the deflector bounces it back (it changes
// hands, so a guided missile then follows the defender's cursor). Returns true if it was stopped/turned.
function shieldProjectile(pr, nx, ny, shields) {
  for (const q of shields) {
    if (q.id === pr.owner) continue;
    const dx = nx - q.x, dy = ny - q.y, d = Math.hypot(dx, dy), R = shieldR(q);
    if (d > R || d < 0.5 || pr.vx * dx + pr.vy * dy >= 0) continue; // outside, or already on its way out
    if (bubbleOn(q)) { pr.dead = true; shieldHit(q, nx, ny, 0); return true; }
    if (!deflects(q, nx, ny)) continue;
    // it flies off the way the shield points (where the defender aims), a bit faster
    const ux = dx / d, uy = dy / d, sp = Math.min(1600, Math.hypot(pr.vx, pr.vy) * 1.1);
    pr.vx = Math.cos(q.aim) * sp; pr.vy = Math.sin(q.aim) * sp;
    pr.x = q.x + ux * (R + 1); pr.y = q.y + uy * (R + 1);
    pr.owner = q.id; pr.age = Math.max(pr.age, 0.3);
    if (pr.hit) pr.hit.clear();
    shieldHit(q, nx, ny, WEAPONS[DEFLECT].cost);
    broadcast({ t: 'fx', k: 'deflect', x: Math.round(nx), y: Math.round(ny) });
    return true;
  }
  return false;
}
function updateShields(dt) {
  const w = WEAPONS[DEFLECT];
  for (const p of players.values()) {
    if (p.defEnergy === undefined) p.defEnergy = 1;
    if (!p.alive || !(WEAPONS[p.weapon] && WEAPONS[p.weapon].hold)) p.defOn = false;
    if (p.defOn) {
      p.defIdle = 0;
      p.defEnergy = Math.max(0, p.defEnergy - dt / w.duration);
      if (p.defEnergy <= 0) p.defOn = false;
    } else {
      p.defIdle = (p.defIdle || 0) + dt;
      if (p.defIdle > 0.5) p.defEnergy = Math.min(1, p.defEnergy + dt / w.recharge);
    }
  }
}

// ---------------------------------------------------------------- continuous laser
const LASER = WEAPONS.findIndex((w) => w.key === 'laser');
const MG = WEAPONS.findIndex((w) => w.key === 'mg');

function traceBeam(p, w) {
  const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
  const sx = p.x + dx * (C.PLAYER_R + 4), sy = p.y + dy * (C.PLAYER_R + 4);
  let ex = sx, ey = sy;
  for (let t = 0; t <= w.range; t += 2) {
    const x = sx + dx * t, y = sy + dy * t;
    ex = x; ey = y;
    if (terrain.solid(x, y)) return { x: ex, y: ey, wall: true, victim: null, dx, dy };
    if (y > C.WATER_Y) break;
    if (sentries.length) { const st = sentryAt(x, y, 0); if (st) return { x: ex, y: ey, wall: false, victim: null, sentry: st, dx, dy }; }
    for (const q of players.values()) {
      if (q === p || !q.alive) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (d < 24 && d < shieldR(q) && shieldBlocks(q, p.x, p.y)) { if (Math.random() < 0.15) shieldHit(q, x, y, 0.012); return { x: ex, y: ey, wall: false, victim: null, dx, dy }; }
      if (d < C.PLAYER_R + 1.5) return { x: ex, y: ey, wall: false, victim: q, dx, dy };
    }
  }
  return { x: ex, y: ey, wall: false, victim: null, dx, dy };
}

function updateLasers(dt) {
  const w = WEAPONS[LASER];
  for (const p of players.values()) {
    if (!p.alive) p.laserOn = false;
    if (p.laserOn && p.laserEnergy > 0) {
      p.laserEnergy = Math.max(0, p.laserEnergy - dt / w.duration);
      if (p.laserEnergy <= 0) p.laserOn = false;
      p.laserIdle = 0;
      const b = traceBeam(p, w);
      p.beam = [Math.round(b.x), Math.round(b.y)];
      p.laserTick = (p.laserTick || 0) + dt;
      if (b.sentry) damageSentry(b.sentry, w.dps * dt, p.id);
      if (b.victim) {
        const v = b.victim;
        v.laserDmg = (v.laserDmg || 0) + w.dps * dt;
        v.laserBy = p.id;
        v.laserDir = [b.dx, b.dy];
      }
      if (p.laserTick >= 0.1) {
        p.laserTick = 0;
        if (b.wall) carveOnly(b.x, b.y, w.radius, 2); // burns a tunnel
      }
    } else {
      p.beam = null;
      p.laserIdle = (p.laserIdle || 0) + dt;
      if (p.laserIdle > 0.4) p.laserEnergy = Math.min(1, (p.laserEnergy ?? 1) + dt / w.recharge);
    }
  }
  // apply accumulated beam damage in whole points, ~10x per second
  for (const v of players.values()) {
    if (!v.laserDmg || v.laserDmg < 4) continue;
    const d = Math.floor(v.laserDmg);
    v.laserDmg -= d;
    if (!v.alive) { v.laserDmg = 0; continue; }
    const safe = now() - v.spawnedAt < 1500;
    if (!safe) broadcast({ t: 'fx', k: 'ldmg', id: v.id, d });
    impact(v, v.laserDir[0] * 30, v.laserDir[1] * 30 - 8, safe ? 0 : d, v.laserBy, 'laser');
  }
}

// ---------------------------------------------------------------- flamethrower
// Server-side flame puffs (gameplay only; clients draw their own flame particles from the flamer's aim).
const FLAME = WEAPONS.findIndex((w) => w.key === 'flame');
const flames = [];
// ---------------------------------------------------------------- molotov fire puddles
const MOLOTOV = WEAPONS.findIndex((w) => w.key === 'molotov');
const fires = [];
function shatterMolotov(pr, victim) {
  const w = WEAPONS[MOLOTOV];
  pr.dead = true;
  explode(pr.x, pr.y, w.radius, w.damage, pr.owner, 'molotov', 1);
  broadcast({ t: 'fx', k: 'molotov', x: r1(pr.x), y: r1(pr.y) });
  if (victim) { victim.burnT = Math.max(victim.burnT || 0, w.burn * 1.5); victim.burnBy = pr.owner; }
  // splash: burning fuel flies out, mostly up and along the way the bottle was going
  const sp0 = Math.hypot(pr.vx, pr.vy) || 1, ux = pr.vx / sp0;
  for (let i = 0; i < w.blobs; i++) {
    const a = -Math.PI / 2 + rand(-1.35, 1.35), sp = rand(70, 260);
    fires.push({ x: pr.x - pr.vx * 0.006, y: pr.y - pr.vy * 0.006 - 2, vx: Math.cos(a) * sp + ux * 90, vy: Math.sin(a) * sp, age: 0, life: w.fireLife * rand(0.7, 1.15), owner: pr.owner, stuck: false });
  }
  if (fires.length > 400) fires.splice(0, fires.length - 400);
}
function updateFires(dt) {
  if (!fires.length) return;
  const w = WEAPONS[MOLOTOV];
  const inFire = new Map(); // player -> owner of the fire they stand in
  for (const f of fires) {
    f.age += dt;
    if (f.age >= f.life || f.y > C.WATER_Y || f.y > C.MAP_H + 40) { f.dead = true; continue; }
    if (f.stuck && !terrain.solid(f.x, f.y + 3)) f.stuck = false; // ground blown away: fall again
    if (!f.stuck) {
      f.vy += C.GRAVITY * dt; f.vx *= 1 - 0.8 * dt;
      for (let i = 0; i < 3; i++) {
        const nx = f.x + (f.vx * dt) / 3, ny = f.y + (f.vy * dt) / 3;
        if (terrain.solid(nx, ny)) {
          if (!terrain.solid(nx, f.y)) { f.x = nx; f.vy = 0; f.stuck = true; break; } // landed
          f.vx = 0; // hit a wall: slide down it
          if (terrain.solid(f.x, ny)) { f.vy = 0; f.stuck = true; break; }
          f.y = ny; continue;
        }
        f.x = nx; f.y = ny;
      }
    }
    if (f.stuck && barrels.length) { const bb = barrelAt(f.x, f.y, 6); if (bb) igniteBarrel(bb, f.owner, 900); }
    for (const v of players.values()) {
      if (!v.alive || inFire.has(v)) continue;
      if (Math.abs(v.x - f.x) < C.PLAYER_R + 6 && Math.abs(v.y - f.y) < C.PLAYER_R + 9) inFire.set(v, f.owner);
    }
  }
  for (const [v, owner] of inFire) {
    if (owner !== v.id) { const o = players.get(owner); if (o && mode === 'ctf' && !cfg.ff && o.team === v.team) continue; }
    v.flameDmg = (v.flameDmg || 0) + w.fireDps * dt;
    v.flameBy = owner; v.flameW = 'molotov';
    v.burnT = Math.max(v.burnT || 0, w.burn); v.burnBy = owner;
  }
  for (let i = fires.length - 1; i >= 0; i--) if (fires[i].dead) fires.splice(i, 1);
}

function updateFlames(dt) {
  const w = WEAPONS[FLAME];
  for (const p of players.values()) {
    if (!p.alive || p.weapon !== FLAME) p.flameOn = false;
    if (p.fuel === undefined) p.fuel = 1;
    if (p.flameOn && p.fuel > 0) {
      p.fuel = Math.max(0, p.fuel - dt / w.duration);
      if (p.fuel <= 0) p.flameOn = false;
      p.fuelIdle = 0;
      p.flameAcc = (p.flameAcc || 0) + dt * w.rate;
      while (p.flameAcc >= 1) {
        p.flameAcc -= 1;
        const a = p.aim + (Math.random() - 0.5) * 2 * w.spread, sp = w.speed * rand(0.85, 1.1);
        flames.push({ x: p.x + Math.cos(a) * (C.PLAYER_R + 6), y: p.y + Math.sin(a) * (C.PLAYER_R + 6), vx: Math.cos(a) * sp + p.vx * 0.5, vy: Math.sin(a) * sp + p.vy * 0.5, age: 0, owner: p.id, hit: new Set(), stuck: false });
      }
    } else {
      p.fuelIdle = (p.fuelIdle || 0) + dt;
      if (p.fuelIdle > 0.5) p.fuel = Math.min(1, p.fuel + dt / w.recharge);
    }
  }
  for (const f of flames) {
    f.age += dt;
    if (f.age >= w.life) { f.dead = true; continue; }
    if (!f.stuck) {
      f.vx *= 1 - 2 * dt; f.vy = f.vy * (1 - 2 * dt) - 140 * dt; // slows down and rises
      for (let i = 0; i < 2; i++) {
        const nx = f.x + (f.vx * dt) / 2, ny = f.y + (f.vy * dt) / 2;
        if (terrain.solid(nx, ny)) {
          f.stuck = true;
          if (Math.random() < 0.15) carveOnly(nx, ny, 3, 5); // scorches the rock a little
          break;
        }
        f.x = nx; f.y = ny;
      }
    }
    if (barrels.length) { const bb = barrelAt(f.x, f.y, 4); if (bb) igniteBarrel(bb, f.owner, 700); }
    const reach = C.PLAYER_R + 5 + f.age * 22; // puffs grow as they travel
    for (const v of players.values()) {
      if (!v.alive || v.id === f.owner || f.hit.has(v.id)) continue;
      if (Math.hypot(v.x - f.x, v.y - f.y) > reach) continue;
      if (shieldBlocks(v, f.x - f.vx * 0.05, f.y - f.vy * 0.05)) { f.dead = true; break; }
      f.hit.add(v.id);
      v.flameDmg = (v.flameDmg || 0) + w.damage;
      v.flameBy = f.owner; v.flameW = 'flame';
      v.burnT = w.burn; v.burnBy = f.owner;
    }
  }
  for (let i = flames.length - 1; i >= 0; i--) if (flames[i].dead) flames.splice(i, 1);
  // burning, and applying flame damage in whole points
  for (const v of players.values()) {
    if (!v.alive) { v.burnT = 0; v.flameDmg = 0; continue; }
    if (v.burnT > 0) {
      v.burnT -= dt;
      v.flameDmg = (v.flameDmg || 0) + w.burnDps * dt;
      if (!v.flameBy) v.flameBy = v.burnBy;
    }
    if (!v.flameDmg || v.flameDmg < 3) continue;
    const d = Math.floor(v.flameDmg);
    v.flameDmg -= d;
    const safe = now() - v.spawnedAt < 1500;
    if (!safe) broadcast({ t: 'fx', k: 'fdmg', id: v.id, d });
    impact(v, 0, -6, safe ? 0 : d, v.flameBy || v.burnBy, v.flameW || 'flame');
  }
}

// ---------------------------------------------------------------- digging
const DIG_RADIUS = 10;
function updateDigging(dt) {
  for (const p of players.values()) {
    if (!p.bot || !p.alive || !p.digOn) continue; // humans dig client-side and send 'dg'
    p.digT = (p.digT || 0) + dt;
    if (p.digT < 0.07) continue;
    p.digT = 0;
    const { x, y } = Phys.digPoint(p, p.aim);
    if (terrain.circleHit(x, y, DIG_RADIUS)) carveOnly(x, y, DIG_RADIUS, 3);
  }
}

// Guided missile: turn (rate-limited) toward the owner's cursor while it has fuel.
function steerMissile(pr, dt) {
  if (pr.age >= pr.fuel) { detonate(pr); return; }
  const owner = players.get(pr.owner);
  let ang = Math.atan2(pr.vy, pr.vx);
  if (owner && owner.alive && owner.cursorX !== undefined) {
    const want = Math.atan2(owner.cursorY - pr.y, owner.cursorX - pr.x);
    let diff = want - ang;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const maxTurn = pr.turn * dt;
    ang += Math.max(-maxTurn, Math.min(maxTurn, diff));
  }
  const sp = Math.min(pr.maxSpeed, Math.hypot(pr.vx, pr.vy) + 260 * dt);
  pr.vx = Math.cos(ang) * sp;
  pr.vy = Math.sin(ang) * sp;
}

// A bullet: full damage on a direct hit (no splash), and only chips a tiny hole in rock.
function bulletHit(pr, victim) {
  pr.dead = true;
  const x = Math.round(pr.x), y = Math.round(pr.y);
  if (victim) {
    let dmg = now() - victim.spawnedAt < 1500 ? 0 : pr.damage;
    // sniper headshot: the slug passes above the shoulders
    if (pr.head && dmg > 0 && pr.y < victim.y - 2.5) { dmg = Math.round(dmg * pr.head); broadcast({ t: 'fx', k: 'head', x, y, id: victim.id, by: pr.owner }); }
    broadcast({ t: 'boom', x, y, r: 0, k: 4, h: dmg > 0 ? [[victim.id, dmg]] : [] });
    const sp = Math.hypot(pr.vx, pr.vy) || 1;
    impact(victim, (pr.vx / sp) * 45, (pr.vy / sp) * 45 - 10, dmg, pr.owner, pr.weapon);
  } else {
    terrain.carve(x, y, pr.radius);
    carves.push([x, y, pr.radius]);
    broadcast({ t: 'boom', x, y, r: pr.radius, k: 4 });
  }
}

function updateHeat(dt) {
  for (const p of players.values()) {
    for (const k in p.heat) {
      if (!p.heat[k]) continue;
      p.heatIdle[k] = (p.heatIdle[k] || 0) + dt;
      if (p.heatIdle[k] > 0.25) p.heat[k] = Math.max(0, p.heat[k] - WEAPONS[k].cool * dt);
      if (p.locked[k] && p.heat[k] < 0.3) p.locked[k] = false;
    }
  }
}

// health regeneration (if enabled) a few seconds after the last hit
// ---------------------------------------------------------------- bonus stats
// Temporary bonuses on a player: extra HP per second and a damage multiplier. So far they come from the
// Berserker: +regen HP/s and +rage (5%) damage for every second it has been running. When the rage ends
// the damage it built up is kept (bersKeep) until the player's next kill (or death).
const BERSERK = WEAPONS.findIndex((w) => w.key === 'berserk');
const berserkOn = (p) => p.alive && p.bersUntil > now();
function bonusStats(p) {
  const b = { regen: 0, dmg: 1 };
  const keep = p.alive && p.bersKeep > 1 ? p.bersKeep : 1;
  if (berserkOn(p)) {
    const w = WEAPONS[BERSERK];
    b.regen += w.regen;
    b.dmg *= Math.max(keep, 1 + (w.rage * (now() - p.bersStart)) / 1000); // a new rage never drops below what is kept
  } else b.dmg *= keep;
  return b;
}
function updateBonuses(dt) {
  const t = now(), w = WEAPONS[BERSERK];
  for (const p of players.values()) {
    if (!p.alive) continue;
    if (p.bersUntil && t >= p.bersUntil) { // rage over: lock in the damage it built up
      p.bersKeep = Math.max(p.bersKeep || 1, 1 + (w.rage * (p.bersUntil - p.bersStart)) / 1000);
      p.bersUntil = 0;
    }
    const b = bonusStats(p);
    if (b.regen && p.hp < C.MAX_HP) p.hp = Math.min(C.MAX_HP, p.hp + b.regen * dt);
  }
}

function updateRegen(dt) {
  if (!cfg.regen) return;
  const t = now();
  for (const p of players.values()) {
    if (p.alive && p.hp < C.MAX_HP && t - (p.lastHurtAt || 0) > 4000) p.hp = Math.min(C.MAX_HP, p.hp + cfg.regen * dt);
  }
}

function detonate(pr, victim) {
  if (pr.type === 'bullet' || pr.type === 'slug') { bulletHit(pr, victim); return; }
  if (pr.type === 'molotov') { shatterMolotov(pr, victim); return; }
  if (pr.type === 'vortex' && !pr.pulling) { // open the vortex instead of exploding
    pr.pulling = true; pr.fuse = 0; pr.vx = 0; pr.vy = 0; pr.grav = 0; pr.pullT = 0; pr.flag = 1;
    broadcast({ t: 'fx', k: 'vortex', x: Math.round(pr.x), y: Math.round(pr.y) });
    return;
  }
  if (pr.type === 'boomerang' || pr.type === 'spike') { pr.dead = true; return; }
  if (pr.type === 'mudball') {
    pr.dead = true;
    const x = Math.round(pr.x - pr.vx * 0.01), y = Math.round(pr.y - pr.vy * 0.01), r = WEAPONS[MUD].radius;
    terrain.fill(x, y, r);
    carves.push([x, y, -r]);
    broadcast({ t: 'fx', k: 'mud', x, y, r });
    return;
  }
  if (pr.type === 'ricochet') { bulletHit(pr, victim); return; }
  if (pr.type === 'hopper') { const w = WEAPONS[HOPPER]; pr.dead = true; explode(pr.x, pr.y, w.finalRadius, w.finalDamage, pr.owner, 'hopper', 0); return; }
  pr.dead = true;
  explode(pr.x, pr.y, pr.radius, pr.damage, pr.owner, pr.weapon, pr.type === 'pellet' ? 1 : pr.type === 'mini' ? 6 : 0);
  if (pr.type === 'cluster') {
    const w = WEAPONS[3];
    for (let i = 0; i < w.bomblets; i++) {
      const a = -Math.PI / 2 + rand(-1.1, 1.1);
      const sp = rand(220, 420);
      spawnProjectile({ type: 'bomblet', x: pr.x, y: pr.y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, owner: pr.owner, grav: 1, contact: true, radius: w.bombletRadius, damage: w.bombletDamage, weapon: 'cluster', armAt: 0.12 });
    }
  }
}

function updateProjectiles(dt) {
  const shields = shieldUsers();
  for (const pr of projectiles) {
    if (pr.dead) continue;
    pr.age += dt;
    if (pr.fuse && pr.age >= pr.fuse) { detonate(pr); continue; }
    if (pr.life && pr.age >= pr.life) { if (pr.type === 'drill' || pr.type === 'hopper') detonate(pr); else pr.dead = true; continue; }
    if (pr.type === 'missile') { steerMissile(pr, dt); if (pr.dead) continue; }
    if (pr.pulling) { updateVortex(pr, dt); continue; }
    if (pr.type === 'mine' && pr.stuck && pr.age > WEAPONS[MINE].arm) {
      pr.flag = 2; // armed
      for (const q of players.values()) {
        if (!q.alive || q.id === pr.owner || (mode === 'ctf' && !cfg.ff && players.get(pr.owner)?.team === q.team)) continue;
        if (Math.hypot(q.x - pr.x, q.y - pr.y) < WEAPONS[MINE].trigger) { broadcast({ t: 'fx', k: 'beep', x: pr.x, y: pr.y }); detonate(pr); break; }
      }
      if (pr.dead) continue;
    }
    if (pr.att) { // stuck to a player
      const q = players.get(pr.att);
      if (q && q.alive) { pr.x = q.x + pr.ax; pr.y = q.y + pr.ay; pr.vx = q.vx; pr.vy = q.vy; continue; }
      pr.att = 0; pr.flag = 0; pr.stuck = false;
    }
    if (pr.stuck) {
      if (terrain.circleHit(pr.x, pr.y, 5)) { pr.vx = 0; pr.vy = 0; continue; }
      pr.stuck = false; // the ground went away: fall again
    }
    if (pr.type === 'boomerang') steerBoomerang(pr, dt);
    if (pr.dead) continue;
    pr.vy += C.GRAVITY * pr.grav * dt;
    if (pr.grav >= 0.9) pr.vx += wind * dt; // wind pushes everything thrown or lobbed
    const dist = Math.hypot(pr.vx, pr.vy) * dt;
    const steps = Math.max(1, Math.ceil(dist / 2));
    const sx = (pr.vx * dt) / steps, sy = (pr.vy * dt) / steps;
    for (let i = 0; i < steps; i++) {
      const nx = pr.x + sx, ny = pr.y + sy;
      if (shields.length && shieldProjectile(pr, nx, ny, shields)) break;
      if (sentries.length && pr.age > 0.02 && (pr.contact || pr.type === 'ricochet')) {
        const st = sentryAt(nx, ny, 1);
        if (st && st.id !== pr.sentry) {
          pr.x = nx; pr.y = ny;
          if (pr.type === 'bullet' || pr.type === 'slug' || pr.type === 'ricochet') damageSentry(st, pr.damage, pr.owner);
          detonate(pr); break;
        }
      }
      if (barrels.length && pr.type !== 'spike' && pr.age > 0.05) { // shooting a barrel sets it off
        const bb = barrelAt(nx, ny, 1);
        if (bb) {
          igniteBarrel(bb, pr.owner, 60);
          if (pr.contact || pr.type === 'ricochet') { pr.x = nx; pr.y = ny; detonate(pr); break; }
        }
      }
      if (pr.stickPlayers && pr.age > 0.12) {
        for (const q of players.values()) {
          if (!q.alive || (q.id === pr.owner && pr.age < 0.4)) continue;
          if (Math.hypot(q.x - nx, q.y - ny) < C.PLAYER_R + 3) { pr.att = q.id; pr.ax = nx - q.x; pr.ay = ny - q.y; pr.flag = 3; broadcast({ t: 'fx', k: 'stick', x: nx, y: ny }); break; }
        }
        if (pr.att) break;
      }
      if (pr.type === 'ricochet' || pr.type === 'spike') { // hits players (the owner too, after a moment)
        let victim = null;
        for (const q of players.values()) {
          if (!q.alive || (q.id === pr.owner && pr.age < (pr.type === 'spike' ? 0.8 : 0.15))) continue;
          if (Math.hypot(q.x - nx, q.y - ny) < C.PLAYER_R + (pr.type === 'spike' ? 2 : 2.5)) { victim = q; break; }
        }
        if (victim) {
          pr.x = nx; pr.y = ny;
          if (pr.type === 'spike') {
            pr.dead = true;
            const dmg = now() - victim.spawnedAt < 1500 || (mode === 'ctf' && !cfg.ff && players.get(pr.owner)?.team === victim.team && victim.id !== pr.owner) ? 0 : pr.damage;
            broadcast({ t: 'boom', x: Math.round(nx), y: Math.round(ny), r: 0, k: 4, h: dmg > 0 ? [[victim.id, dmg]] : [] });
            impact(victim, 0, -90, dmg, pr.owner, 'caltrops');
          } else detonate(pr, victim);
          break;
        }
      }
      if (pr.type === 'boomerang') {
        for (const q of players.values()) {
          if (!q.alive || q.id === pr.owner || pr.hit.has(q.id)) continue;
          if (Math.hypot(q.x - nx, q.y - ny) > C.PLAYER_R + 5) continue;
          pr.hit.add(q.id);
          const dmg = now() - q.spawnedAt < 1500 ? 0 : pr.damage, sp = Math.hypot(pr.vx, pr.vy) || 1;
          broadcast({ t: 'boom', x: Math.round(q.x), y: Math.round(q.y), r: 0, k: 4, h: dmg > 0 ? [[q.id, dmg]] : [] });
          impact(q, (pr.vx / sp) * 120, (pr.vy / sp) * 120 - 50, dmg, pr.owner, 'boomerang');
        }
      }
      if (pr.type === 'drill' && terrain.solid(nx, ny) && terrain.matAt(nx, ny) < 2) { // bore on through soil and stone
        pr.drillT += dt / steps; pr.carveAcc += Math.hypot(sx, sy);
        if (pr.carveAcc >= 7) { pr.carveAcc = 0; carveOnly(nx, ny, 9, 3); }
        if (pr.drillT >= WEAPONS[DRILL].drill) { pr.x = nx; pr.y = ny; detonate(pr); break; }
        pr.x = nx; pr.y = ny; continue;
      }
      if (pr.contact && pr.age > (pr.armAt || 0)) {
        let hitPlayer = null;
        for (const p of players.values()) {
          if (!p.alive) continue;
          if (p.id === pr.owner && pr.age < 0.25) continue;
          if (Math.hypot(p.x - nx, p.y - ny) < C.PLAYER_R + (pr.type === 'slug' ? 2 : 3)) { hitPlayer = p; break; }
        }
        if (hitPlayer) { pr.x = nx; pr.y = ny; detonate(pr, hitPlayer); break; }
      }
      if (terrain.solid(nx, ny)) {
        if (pr.contact) { pr.x = nx; pr.y = ny; detonate(pr); break; }
        if (pr.type === 'ricochet' || pr.type === 'hopper') {
          const n = terrain.normalAt(nx, ny, 4);
          if (pr.type === 'ricochet') {
            if (++pr.bounces > WEAPONS[RICOCHET].bounces) { pr.x = nx; pr.y = ny; detonate(pr); break; }
            const vn = pr.vx * n.x + pr.vy * n.y;
            if (vn < 0) { pr.vx -= 2 * vn * n.x; pr.vy -= 2 * vn * n.y; }
            broadcast({ t: 'fx', k: 'bounce', x: Math.round(nx), y: Math.round(ny) });
          } else {
            const w = WEAPONS[HOPPER];
            explode(nx, ny, w.radius, w.damage, pr.owner, 'hopper', 1);
            if (++pr.hops >= w.hops) { pr.x = nx; pr.y = ny; detonate(pr); break; }
            const dir = pr.vx >= 0 ? 1 : -1;
            pr.vx = dir * rand(140, 200) + n.x * 60; pr.vy = -rand(330, 400);
          }
          for (let k = 0; k < 6 && terrain.solid(pr.x, pr.y); k++) { pr.x += n.x * 2; pr.y += n.y * 2; }
          break;
        }
        if (pr.stick) { pr.stuck = true; pr.vx = 0; pr.vy = 0; pr.flag = pr.flag || 1; if (pr.type === 'sticky') broadcast({ t: 'fx', k: 'stick', x: pr.x, y: pr.y }); break; }
        // bounce
        const n = terrain.normalAt(nx, ny, 4);
        const vn = pr.vx * n.x + pr.vy * n.y;
        if (vn < 0) {
          pr.vx -= (1 + pr.bounce) * vn * n.x;
          pr.vy -= (1 + pr.bounce) * vn * n.y;
          pr.vx *= 0.85; pr.vy *= 0.85;
        }
        if ((pr.type === 'spike' || pr.type === 'mine') && Math.hypot(pr.vx, pr.vy) < 70) { pr.stuck = true; pr.vx = 0; pr.vy = 0; pr.flag = pr.flag || 1; }
        // nudge out of terrain
        for (let k = 0; k < 4 && terrain.solid(pr.x, pr.y); k++) { pr.x += n.x; pr.y += n.y; }
        break;
      }
      pr.x = nx; pr.y = ny;
    }
    if (pr.dead) continue;
    // through a portal: out of the other end, same speed and heading
    if (terrain.portals.length) {
      if (pr.portalT > 0) pr.portalT -= dt;
      else {
        const pt = terrain.portalAt(pr.x, pr.y, 12);
        if (pt) {
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          pr.x = pt[2] + (pr.vx / sp) * 14; pr.y = pt[3] + (pr.vy / sp) * 14; pr.portalT = 0.4;
          broadcast({ t: 'fx', k: 'portal', x: Math.round(pt[0]), y: Math.round(pt[1]), ex: Math.round(pt[2]), ey: Math.round(pt[3]), id: 0 });
        }
      }
    }
    if (pr.type === 'mini' && pr.age < 0.5) { pr.vx *= 1 + dt * 0.8; pr.vy *= 1 + dt * 0.8; } // little boosters
    if (pr.y > C.WATER_Y + 6) {
      pr.dead = true;
      broadcast({ t: 'fx', k: 'splash', x: pr.x, y: C.WATER_Y });
    } else if (pr.x < -300 || pr.x > C.MAP_W + 300) pr.dead = true;
  }
  for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].dead) projectiles.splice(i, 1);
}

const MINE = WEAPONS.findIndex((w) => w.key === 'mine');
const MUD = WEAPONS.findIndex((w) => w.key === 'mudball');
const RICOCHET = WEAPONS.findIndex((w) => w.key === 'ricochet');
const HOPPER = WEAPONS.findIndex((w) => w.key === 'hopper');
const DRILL = WEAPONS.findIndex((w) => w.key === 'drill');
const VORTEX = WEAPONS.findIndex((w) => w.key === 'vortex');
const BOOMERANG = WEAPONS.findIndex((w) => w.key === 'boomerang');

// The boomerang curves round and homes back to its thrower after a moment; caught = gone.
function steerBoomerang(pr, dt) {
  const o = players.get(pr.owner);
  if (!o || !o.alive) { pr.grav = 1; return; }
  const sp = Math.hypot(pr.vx, pr.vy) || 1;
  // sideways curve early on, then pull home
  const k = pr.age < 0.45 ? 3.2 * pr.spin : 0;
  pr.vx += (-pr.vy / sp) * k * sp * dt * -1; pr.vy += (pr.vx / sp) * k * sp * dt * -1;
  if (pr.age > 0.35) {
    const dx = o.x - pr.x, dy = o.y - pr.y, d = Math.hypot(dx, dy) || 1;
    pr.vx += (dx / d) * 1500 * dt; pr.vy += (dy / d) * 1500 * dt;
    const s = Math.hypot(pr.vx, pr.vy); if (s > 700) { pr.vx *= 700 / s; pr.vy *= 700 / s; }
    if (d < C.PLAYER_R + 8) { pr.dead = true; broadcast({ t: 'fx', k: 'catch', x: o.x, y: o.y, id: o.id }); }
  }
}

// An open vortex: pulls players (in pulses) and loose crystals, then implodes.
function updateVortex(pr, dt) {
  const w = WEAPONS[VORTEX];
  pr.pullT += dt;
  pr.pulse = (pr.pulse || 0) + dt;
  if (pr.pulse >= 0.1) {
    pr.pulse = 0;
    for (const q of players.values()) {
      if (!q.alive) continue;
      const dx = pr.x - q.x, dy = pr.y - q.y, d = Math.hypot(dx, dy);
      if (d > w.reach || d < 4) continue;
      const f = (1 - d / w.reach) * 150 + 25;
      impact(q, (dx / d) * f, (dy / d) * f - 12, 0, pr.owner, 'vortex');
    }
  }
  for (const g of gems) {
    if (g.embedded) continue;
    const dx = pr.x - g.x, dy = pr.y - g.y, d = Math.hypot(dx, dy);
    if (d < w.reach && d > 6) { g.vx += (dx / d) * 700 * dt; g.vy += (dy / d) * 700 * dt - C.GRAVITY * dt; }
  }
  if (pr.pullT >= w.pull) { pr.pulling = false; pr.type = 'vortexDone'; detonate(pr); }
}

// ---------------------------------------------------------------- crates
function updateCrates(dt) {
  const t = now();
  if (players.size > 0 && crates.length < 3 && t - lastCrateAt > 14000) {
    lastCrateAt = t;
    crates.push({ id: nextCrateId++, x: rand(250, C.MAP_W - 250), y: -20, vy: 0, landed: false });
  }
  for (const c of crates) {
    if (c.dead) continue;
    if (!terrain.solid(c.x, c.y + 7) && !terrain.solid(c.x - 5, c.y + 7) && !terrain.solid(c.x + 5, c.y + 7)) {
      c.vy = Math.min(c.vy + C.GRAVITY * dt, 110); // parachute
      c.y += c.vy * dt;
      c.landed = false;
    } else {
      c.vy = 0;
      c.landed = true;
      while (terrain.solid(c.x, c.y + 6)) c.y -= 1;
    }
    if (c.y > C.WATER_Y || c.y > C.MAP_H + 50) { c.dead = true; broadcast({ t: 'fx', k: 'splash', x: c.x, y: C.WATER_Y }); continue; }
    for (const p of players.values()) {
      if (p.alive && Math.hypot(p.x - c.x, p.y - c.y) < 16) {
        c.dead = true;
        p.hp = Math.min(C.MAX_HP, p.hp + 40);
        broadcast({ t: 'fx', k: 'pickup', x: c.x, y: c.y, id: p.id });
        break;
      }
    }
  }
  for (let i = crates.length - 1; i >= 0; i--) if (crates[i].dead) crates.splice(i, 1);
}

// ---------------------------------------------------------------- networking
const r1 = (v) => Math.round(v * 10) / 10;

function snapshot() {
  const ps = [];
  for (const p of players.values()) {
    if (!p.joined) continue;
    ps.push({
      id: p.id, n: p.name, c: p.color, sk: p.skin || 0, al: p.alive ? 1 : 0, hp: Math.max(0, Math.round(p.hp)),
      x: r1(p.x), y: r1(p.y), vx: r1(p.vx), vy: r1(p.vy), a: r1(p.aim * 100) / 100, w: p.weapon,
      ch: Math.round(p.charge * 100) / 100, f: p.facing, r: p.alive ? p.rope : null, k: p.kills, d: p.deaths, b: p.bot ? 1 : 0, gm: p.gems, lz: p.alive ? p.beam : null, ht: heatInfo(p), fl: p.alive && p.flameOn ? 1 : 0, jt: p.alive && p.jet ? 1 : 0, fu: Math.round((p.fuel ?? 1) * 100) / 100, bn: p.alive && p.burnT > 0 ? 1 : 0, le: Math.round((p.laserEnergy ?? 1) * 100) / 100,
      tm: p.team, am: Math.round(p.armor || 0), st: p.streak || 0, cp: p.caps || 0, pw: p.alive && p.pw ? p.pw : 0, pt: p.pw ? Math.max(0, Math.round((p.pwUntil - now()) / 100) / 10) : 0,
      sb: bubbleOn(p) ? Math.round((p.bubbleUntil - now()) / 100) / 10 : 0, sd: p.alive && p.defOn ? 1 : 0, ln: lanceOn(p) ? p.lanceDir : 0, bz: berserkOn(p) ? Math.round((p.bersUntil - now()) / 100) / 10 : 0, bd: Math.round((bonusStats(p).dmg - 1) * 100), se: Math.round((p.defEnergy ?? 1) * 100) / 100,
    });
  }
  return {
    t: 'snap',
    p: ps,
    pr: projectiles.map((q) => [q.id, q.type === 'vortexDone' ? 'vortex' : q.type, r1(q.x), r1(q.y), r1(q.vx), r1(q.vy), q.fuse ? r1(q.fuse - q.age) : -1, q.owner, q.flag || 0]),
    cr: crates.map((c) => [c.id, r1(c.x), r1(c.y), c.landed ? 1 : 0]),
    gm: mode === 'harvest' ? gems.map((g) => [g.id, r1(g.x), r1(g.y), g.v, g.embedded ? 1 : 0, g.spill ? 1 : 0, g.chute ? 1 : 0]) : null,
    fg: mode === 'ctf' ? flags.map((f) => [f.team, r1(f.x), r1(f.y), f.carrier, f.home ? 1 : 0, r1(f.hx), r1(f.hy)]) : null,
    ts: mode === 'ctf' ? teamScore : null,
    ar: armors.filter((a) => !a.taken).map((a) => [a.id, r1(a.x), r1(a.y)]),
    pu: powers.filter((a) => !a.taken).map((a) => [a.id, r1(a.x), r1(a.y), a.kind]),
    br: barrels.map((b) => [b.id, r1(b.x), r1(b.y), b.boomAt ? 1 : 0]),
    pz: pausedAt ? pausedBy : 0,
    ev: event ? [event.k, Math.round((event.until - now()) / 100) / 10] : 0,
    rb: rollers.length ? rollers.map((b) => [b.id, r1(b.x), r1(b.y), r1(b.r), Math.round(b.rot * 100) / 100]) : undefined,
    sn: sentries.length ? sentries.map((s) => [s.id, r1(s.x), r1(s.y), Math.round(s.aim * 100) / 100, Math.round((s.hp / SENTRY.hp) * 100) / 100, s.target && s.lockT < SENTRY.lock ? 1 : 0, s.target]) : undefined,
    wd: Math.round(wind),
    fi: fires.length ? fires.map((f) => [r1(f.x), r1(f.y), Math.round((1 - f.age / f.life) * 100) / 100]) : undefined,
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
  weaponOff: (wi) => !!wOff[wi],
  event: () => (event ? event.k : null),
  wind: () => wind,
  flags: () => flags,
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
        if (back && back.until > now() && mode === 'ctf' && (back.team === 0 || back.team === 1)) p.team = back.team;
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
        p.flameOn = !!msg.on && p.alive && (p.fuel ?? 1) > 0.05 && !wOff[FLAME];
        break;
      case 'shield':
        if (!msg.on) p.defOn = false;
        else {
          const wi = WEAPONS[msg.w | 0] && WEAPONS[msg.w | 0].hold ? msg.w | 0 : DEFLECT; // which shield: deflector or scutum
          if (p.alive && (p.defEnergy ?? 1) > 0.1 && !wOff[wi]) { p.weapon = wi; p.defOn = true; }
        }
        break;
      case 'laser':
        if (!msg.on) p.laserOn = false;
        else if (p.alive && p.laserEnergy > 0.1 && !wOff[LASER]) p.laserOn = true;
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

// ---------------------------------------------------------------- main loop
let tickCount = 0;
let lastTick = now();
setInterval(() => {
  if (pausedAt) { // frozen: only keep the snapshots coming
    if (++tickCount % (C.TICK_HZ / C.SNAP_HZ) === 0 && players.size) broadcast(snapshot());
    lastTick = now();
    return;
  }
  const t = now();
  const dt = Math.min(0.05, (t - lastTick) / 1000);
  lastTick = t;
  const bumped = terrain.stepMovers(dt);
  if (bumped) for (const i of bumped) { const m = terrain.movers[i]; broadcast({ t: 'fx', k: 'clank', x: m.x, y: m.y }); }
  bots.update(dt);
  updateShields(dt);
  updateLances();
  updateLasers(dt);
  updateHeat(dt);
  updateFires(dt);
  updateFlames(dt);
  updateDigging(dt);
  updateProjectiles(dt);
  updateCrates(dt);
  updateGems(dt);
  updateFlags(dt);
  updateArmor();
  updatePowers();
  updateBarrels(dt);
  updateSentries(dt);
  updateRollers(dt);
  updateEvents(dt);
  wind = windBase * (1 + 0.35 * Math.sin(t / 6000));
  updateRegen(dt);
  updateBonuses(dt);
  gadgetFx();
  if (roundEndAt && t >= roundEndAt && !roundOverAt) finishRound(leader(), 'time');
  if (roundEndAt && !roundOverAt && !timeWarned && roundEndAt - t < 30000 && cfg.time >= 1) { timeWarned = true; broadcast({ t: 'near', time: 30 }); }
  if (roundOverAt && t >= roundOverAt) startRound();
  if (emptySince && t - emptySince > EMPTY_GRACE) { // nobody came back: bots leave, fresh map next time
    emptySince = 0;
    bots.maintain();
    if (![...players.values()].some((q) => q.joined && !q.bot)) newMap();
  }
  if (tickCount % 600 === 0) for (const [k, v] of recentPlayers) if (v.until < t) recentPlayers.delete(k);
  for (const p of players.values()) {
    if (p.joined && !p.alive && t >= p.respawnAt) spawnPlayer(p);
  }
  if (++tickCount % (C.TICK_HZ / C.SNAP_HZ) === 0 && players.size) broadcast(snapshot());
  // performance watch: report if ticks get slow (e.g. lots of bots on a small VM)
  const took = now() - t;
  tickStats.sum += took; tickStats.max = Math.max(tickStats.max, took); tickStats.n++;
  if (t - tickStats.since > 10000) {
    const avg = tickStats.sum / tickStats.n;
    if (tickStats.max > 16 || process.env.TICK_LOG) console.log(`[perf] tick avg ${avg.toFixed(1)} ms, max ${tickStats.max} ms, ${players.size} players, ${projectiles.length} projectiles`);
    tickStats.sum = 0; tickStats.max = 0; tickStats.n = 0; tickStats.since = t;
  }
}, 1000 / C.TICK_HZ);
const tickStats = { sum: 0, max: 0, n: 0, since: Date.now() };

newMap();
server.listen(PORT, () => {
  console.log(`Shrapnel server running:`);
  console.log(`  local:   http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) if (ni.family === 'IPv4' && !ni.internal) console.log(`  network: http://${ni.address}:${PORT}`);
  }
});
