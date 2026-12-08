// Shrapnel server – World and match state: the map, settings, round end and leader, the game clock (pause), and messaging.
'use strict';

let seed, terrain, carves, style = -1, mapStart = Date.now();
// match + map settings (see SETTINGS in shared.js). The first player picks them on join; anyone can
// change them from the in-game menu. Changing a `map` setting (mode, style, land...) starts a new round.
let cfg = S.cleanSettings({});
let mode = cfg.mode;
let wOff = S.weaponsOff(cfg); // per weapon index: switched off in the settings
// can p use weapon wi? (allowed in the match, and carried in p's character build)
const canUse = (p, wi) => !wOff[wi] && !(p && p.wNo && p.wNo[wi]);
// Character build (see Shared.cleanBuild): kept as asked, in force from the next spawn. Bots get the
// balanced default with a few points moved between stats, so they differ a little.
function setBuild(p, src) {
  p.buildSrc = src && typeof src === 'object' ? src : null;
  if (!p.buildSrc && p.bot) p.buildSrc = botBuild();
}
// Bots spend their points in different ways: a few character types, each with its own taste in stats and
// in weapons (dropping some families for points), with a little randomness on top. Stats a bot's brain
// relies on (walking, digging, the jetpack) never go below a few points; only the jetpacker drops the rope.
const BOT_TYPES = [
  { name: 'balanced', w: null, drop: [] },
  { name: 'tank', w: { speed: 0.8, jet: 0.8, rope: 0.9, dig: 0.7, hp: 2.2, start: 1.6, regen: 1.6 }, drop: ['Utility', 'Energy'] },
  { name: 'runner', w: { speed: 2, jet: 1.8, rope: 1.6, dig: 0.7, hp: 0.7, start: 0.8, regen: 0.6 }, drop: ['Shields', 'Utility'] },
  { name: 'jetpacker', w: { speed: 1, jet: 3.2, rope: 0, dig: 0.8, hp: 1, start: 1, regen: 0.8 }, drop: ['Utility'] },
  { name: 'mole', w: { speed: 0.9, jet: 0.7, rope: 0.9, dig: 2.6, hp: 1.2, start: 1, regen: 1 }, drop: ['Energy', 'Shields'] },
  { name: 'bomber', w: { speed: 1, jet: 1, rope: 1, dig: 1, hp: 1.1, start: 1, regen: 1 }, drop: ['Guns', 'Energy'] },
  { name: 'gunner', w: { speed: 1.2, jet: 1, rope: 1, dig: 0.9, hp: 1, start: 1, regen: 1 }, drop: ['Fire', 'Utility'] },
];
function botBuild() {
  const T = BOT_TYPES[(Math.random() * BOT_TYPES.length) | 0], b = S.defaultBuild();
  const drop = S.WEAPON_GROUPS.filter(([g]) => T.drop.includes(g)).flatMap(([, keys]) => keys);
  b.woff = drop.join(',');
  const pool = S.buildPool(wOff), spend = pool - S.buildCost(Object.assign({}, b, Object.fromEntries(S.BUILD_STATS.map((s) => [s.key, 0]))), wOff);
  const w = T.w || Object.fromEntries(S.BUILD_STATS.map((s) => [s.key, 1]));
  const ws = S.BUILD_STATS.map((s) => (w[s.key] || 0) * (T.w ? 0.8 + Math.random() * 0.4 : 1)), tot = ws.reduce((a, c) => a + c, 0);
  let left = spend;
  S.BUILD_STATS.forEach((s, i) => { b[s.key] = Math.floor((spend * ws[i]) / tot); left -= b[s.key]; });
  for (const s of S.BUILD_STATS) if (left > 0 && w[s.key]) { b[s.key]++; left--; }
  for (const k of ['speed', 'jet', 'dig']) while (b[k] < 5) { const rich = S.BUILD_STATS.reduce((m, s) => (b[s.key] > b[m.key] ? s : m)); b[rich.key]--; b[k]++; }
  b.type = T.name;
  return b;
}
// the build in force for p: their own, or the one the match forces on everybody
const buildFor = (p) => (cfg.force === 1 ? null : cfg.force === 2 && cfg.fbuild ? cfg.fbuild : p.buildSrc);
function applyBuild(p) {
  p.build = S.cleanBuild(buildFor(p), wOff);
  p.mods = S.buildMods(p.build);
  p.wNo = S.buildOff(p.build);
  p.maxHp = p.mods.maxHp;
}
S.applyTuning(cfg.tune);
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

const mapOpts = () => ({ mirror: S.isTeamMode(cfg.mode) ? 1 : 0, cover: cfg.cover, land: cfg.land, hard: cfg.hard, water: cfg.water, roof: cfg.roof, movers: cfg.movers, rocks: cfg.rocks, pads: cfg.pads, portals: cfg.portals, mw: cfg.mapw, mh: cfg.maph });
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
  S.applyTuning(cfg.tune);
  if (event && event.k === 'lowgrav') C.GRAVITY = C.BASE_GRAVITY * 0.45;
  if (event && String(cfg.evoff || '').split(',').includes(event.k)) endEvent(); // switched off while running
  for (const p of players.values()) {
    if (p.joined) { const hp = p.maxHp; applyBuild(p); p.maxHp = hp; p.wNo = S.buildOff(p.build); } // the pool may have changed (health waits for the respawn)
    if (!canUse(p, p.weapon)) { p.laserOn = false; p.flameOn = false; p.defOn = false; }
  }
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
  if (S.isTeamMode(mode)) {
    if (teamScore[0] === teamScore[1]) return null;
    const t = teamScore[0] > teamScore[1] ? 0 : 1;
    return { isTeam: true, team: t, name: TEAM_NAMES[t] + ' team' };
  }
  let best = null;
  for (const p of players.values()) {
    if (!p.joined) continue;
    const score = mode === 'harvest' ? p.gems * 1000 + p.kills : mode === 'koth' ? (p.hill || 0) * 1000 + p.kills : p.kills * 1000 - p.deaths;
    if (!best || score > best.score) best = { p, score };
  }
  if (!best || (mode === 'harvest' ? best.p.gems : mode === 'koth' ? best.p.hill || 0 : best.p.kills) <= 0) return null;
  return best.p;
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
  if (S.isTeamMode(mode)) return null;
  let best = null, bs = 0, tie = false;
  for (const p of players.values()) {
    if (!p.joined) continue;
    const s = mode === 'harvest' ? p.gems : mode === 'koth' ? Math.floor(p.hill || 0) : p.kills;
    if (s > bs) { bs = s; best = p; tie = false; } else if (s === bs && s > 0) tie = true;
  }
  return tie ? null : best;
}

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
