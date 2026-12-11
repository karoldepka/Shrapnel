// Server-side AI players. Bots use the exact same movement/rope physics as humans
// (Shared.Phys) and fire through the same server weapon code.
'use strict';

const S = require('../public/shared.js');
const { C, WEAPONS, Phys } = S;
const R = C.PLAYER_R;

const NAMES = ['Kenji', 'Hanzo', 'Mei', 'Akira', 'Yuki', 'Ronin', 'Kage', 'Sora', 'Riku', 'Nami', 'Taro', 'Hoshi'];
const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ecf0f1'];
const DIFFICULTY = {
  easy: { aimErr: 0.11, powErr: 0.1, react: [1.6, 2.6], accept: 1.4, shield: 0.1 },
  normal: { aimErr: 0.05, powErr: 0.05, react: [0.9, 1.6], accept: 1, shield: 0.3 },
  hard: { aimErr: 0.018, powErr: 0.02, react: [0.45, 0.9], accept: 0.8, shield: 0.5 },
};
const MAX_BOTS = 50;

const rand = (a, b) => a + Math.random() * (b - a);
// A far goal across the map: head for a waypoint on the ground surface a few hundred px that way, so
// bots go over the hills (rope, jump, jetpack) instead of tunnelling into them.
function farWaypoint(T, b, ai) {
  const g = ai.goal;
  if (!g || Math.abs(g.x - b.x) <= 450) return;
  const wx = clampX(b.x + Math.sign(g.x - b.x) * 360), sy = floorNear(T, wx, b.y);
  ai.goal = { x: wx, y: sy === null ? Math.min(b.y, g.y) - 40 : sy - R - 2 };
  ai.flagGoal = false; ai.far = true;
}
// the floor in column x closest to height y (a little above counts as closer than below), or null over water
function floorNear(T, x, y) {
  let best = null, bs = 1e9;
  for (let fy = T.underRoof(x, 4), s; (s = T.surfaceBelow(x, fy)) !== null && s < C.WATER_Y - 20; fy = s + 24) {
    const d = s - y, sc = d < 0 ? -d * 0.8 : d * 1.2;
    if (sc < bs) { bs = sc; best = s; }
  }
  return best;
}
const clampX = (x) => Math.max(120, Math.min(C.MAP_W - 120, x));
const DIG_REACH = 320;
const MG = WEAPONS.findIndex((w) => w.key === 'mg');
const SHOTGUN = WEAPONS.findIndex((w) => w.key === 'shotgun');
const LASER = WEAPONS.findIndex((w) => w.key === 'laser');
const MISSILE = WEAPONS.findIndex((w) => w.key === 'missile');
const FLAME = WEAPONS.findIndex((w) => w.key === 'flame');
const SNIPER = WEAPONS.findIndex((w) => w.key === 'sniper');
const ROCKETS = WEAPONS.findIndex((w) => w.key === 'rockets');
const MOLOTOV = WEAPONS.findIndex((w) => w.key === 'molotov');
const NAPALM = WEAPONS.findIndex((w) => w.key === 'napalm');
const RAIL = WEAPONS.findIndex((w) => w.key === 'rail');
const TESLA = WEAPONS.findIndex((w) => w.key === 'tesla');
const DRILL = WEAPONS.findIndex((w) => w.key === 'drill');
const AIRSTRIKE = WEAPONS.findIndex((w) => w.key === 'airstrike');
const RICOCHET = WEAPONS.findIndex((w) => w.key === 'ricochet');
const CALTROPS = WEAPONS.findIndex((w) => w.key === 'caltrops');
const TELEPORT = WEAPONS.findIndex((w) => w.key === 'teleport');
const BUBBLE = WEAPONS.findIndex((w) => w.key === 'bubble');
const DEFLECT = WEAPONS.findIndex((w) => w.key === 'deflector');
const SCUTUM = WEAPONS.findIndex((w) => w.key === 'scutum');
const BERSERK = WEAPONS.findIndex((w) => w.key === 'berserk');
const LANCE = WEAPONS.findIndex((w) => w.key === 'lance');
const AXE = WEAPONS.findIndex((w) => w.key === 'axe');
// steel (which stops railgun slugs and drills) between two points
function steelBetween(T, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  for (let t = 0; t <= d; t += 6) { const x = x0 + ((x1 - x0) * t) / d, y = y0 + ((y1 - y0) * t) / d; if (T.matAt(x, y) === 2 && T.solid(x, y)) return true; }
  return false;
}
// open sky above a point (bombs from an airstrike can get there)
function openSky(T, x, y) { for (let yy = y - 12; yy > 0; yy -= 8) if (T.solid(x, yy)) return false; return true; }
const hot = (p, wi) => !!(p.locked && p.locked[wi]) || ((p.heat && p.heat[wi]) || 0) > 0.7;
// Hard material (stone bricks, boulders, steel or a moving platform) on the straight line between two points
// (only the first maxLen px are checked). Bots never try to dig through it.
function hardOnLine(T, x0, y0, x1, y1, maxLen) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  if (d < 1) return T.matAt(x0, y0) >= 1;
  const len = Math.min(d, maxLen || d);
  for (let t = 0; t <= len; t += 5) if (T.matAt(x0 + ((x1 - x0) * t) / d, y0 + ((y1 - y0) * t) / d) >= 1) return true;
  return false;
}
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

// Mirror of the server's projectile motion. Returns where it explodes and how close that is to the target.
let WIND = 0; // current wind (px/s²), refreshed every tick: bots aim with it
function simShot(T, ox, oy, ang, speed, w, tgt, self) {
  const contact = w.key === 'bazooka' || w.key === 'molotov' || w.key === 'napalm' || w.key === 'axe';
  let bouncesLeft = contact ? w.bounces || 0 : 0; // tuned to bounce off the terrain before going off
  const grav = w.grav ?? 1, e = 1 + (w.bounce ?? 0.45);
  let x = ox + Math.cos(ang) * (R + 4), y = oy + Math.sin(ang) * (R + 4);
  if (T.solid(x, y)) return null;
  let vx = Math.cos(ang) * speed, vy = Math.sin(ang) * speed;
  const dt = 1 / 60, maxT = w.fuse || 3;
  for (let t = 0; t < maxT; t += dt) {
    vy += C.GRAVITY * grav * dt;
    vx += WIND * dt;
    const steps = Math.max(1, Math.ceil((Math.hypot(vx, vy) * dt) / 3));
    for (let i = 0; i < steps; i++) {
      const nx = x + (vx * dt) / steps, ny = y + (vy * dt) / steps;
      if (contact) {
        if (Math.hypot(nx - tgt.x, ny - tgt.y) < R + 3) return { x: nx, y: ny, d: 0 };
        if (t > 0.25 && Math.hypot(nx - self.x, ny - self.y) < R + 3) return null;
      }
      if (T.solid(nx, ny)) {
        if (contact && bouncesLeft-- <= 0) return { x: nx, y: ny, d: Math.hypot(nx - tgt.x, ny - tgt.y) };
        const n = T.normalAt(nx, ny, 4);
        const vn = vx * n.x + vy * n.y;
        if (vn < 0) { vx -= e * vn * n.x; vy -= e * vn * n.y; if (!contact) { vx *= C.PROJ_BOUNCE_KEEP; vy *= C.PROJ_BOUNCE_KEEP; } }
        break;
      }
      x = nx; y = ny;
    }
    if (y > C.WATER_Y || x < -300 || x > C.MAP_W + 300) return null;
  }
  if (contact) return null;
  return { x, y, d: Math.hypot(x - tgt.x, y - tgt.y) };
}

module.exports = function createBots(api) {
  let wanted = 0;
  let difficulty = 'normal';
  let lastAirstrike = 0;

  const bots = () => [...api.players.values()].filter((p) => p.bot);
  const humans = () => [...api.players.values()].filter((p) => !p.bot && p.joined).length;
  // ready to fire and not switched off in the match settings
  const cdReady = (p, wi) => !api.weaponOff(wi, p) && api.now() - (p.lastFire[wi] || 0) > WEAPONS[wi].cooldown * 1000;

  // the held shield a bot raises: centurions prefer the scutum; -1 if it carries neither
  function shieldOf(p) {
    const order = p.skin === 2 ? [SCUTUM, DEFLECT] : [DEFLECT, SCUTUM];
    return order.find((wi) => wi >= 0 && !api.weaponOff(wi, p)) ?? -1;
  }

  function makeBot() {
    const used = new Set([...api.players.values()].map((p) => p.name));
    const free = NAMES.filter((n) => !used.has('Bot ' + n));
    let name = free.length ? 'Bot ' + free[(Math.random() * free.length) | 0] : '';
    for (let k = 2; !name; k++) { const n = 'Bot ' + NAMES[(Math.random() * NAMES.length) | 0] + ' ' + k; if (!used.has(n)) name = n; }
    const p = api.addPlayer({ bot: true, name, color: COLORS[(Math.random() * COLORS.length) | 0], skin: (Math.random() * 4) | 0 }); // ninja, hussar, centurion or viking
    p.ai = { thinkT: 0, aimT: rand(1, 2), pending: null, ropeT: 0, ropeCd: 0, stuckT: 0, lastX: 0, goal: null, target: 0, wander: null, wanderT: 0 };
  }

  function maintain() {
    const want = humans() > 0 ? wanted : 0;
    let list = bots();
    while (list.length < want) { makeBot(); list = bots(); }
    while (list.length > want) api.removePlayer(list.pop());
  }

  function setCount(n, diff) {
    wanted = Math.max(0, Math.min(MAX_BOTS, n | 0));
    if (diff && DIFFICULTY[diff]) difficulty = diff;
    maintain();
  }

  // ------------------------------------------------------------ shooting
  function planShot(T, p, b, tgt) {
    const D = DIFFICULTY[difficulty];
    const dx = tgt.x - b.x, dy = tgt.y - b.y;
    const dist = Math.hypot(dx, dy);
    const los = !T.raycast(b.x, b.y, tgt.x, tgt.y, R + 3, R + 1);
    const direct = Math.atan2(dy, dx);

    // Rate the direct-fire weapons for this situation (range + line of sight + what's ready).
    let bestDirect = null;
    const consider = (score, plan) => { if (api.weaponOff(plan.w, p)) return; score *= rand(0.85, 1.15); if (!bestDirect || score > bestDirect.score) bestDirect = { score, plan }; };
    if (los) {
      if (dist < 190 && (p.fuel ?? 1) > 0.35) consider(dist < 120 ? 10.5 : 7.5, { w: FLAME, angle: direct, power: 1, hold: rand(0.8, 1.6), aimOff: gauss() * D.aimErr * 0.5 });
      if (dist < 240 && cdReady(p, SHOTGUN)) consider(dist < 130 ? 10 : 7, { w: SHOTGUN, angle: direct + gauss() * D.aimErr, power: 1 });
      if (dist < 620 && !hot(p, MG)) consider(dist < 350 ? 8 : 5.5, { w: MG, angle: direct, power: 1, hold: rand(0.6, 1.4), aimOff: gauss() * D.aimErr });
      if (dist > 140 && dist < 520 && !hot(p, ROCKETS)) consider(dist < 350 ? 8.5 : 6, { w: ROCKETS, angle: direct, power: 1, hold: rand(0.5, 1.1), aimOff: gauss() * D.aimErr });
      if (dist > 380 && cdReady(p, SNIPER)) consider(dist > 700 ? 9 : 7, { w: SNIPER, angle: direct + gauss() * D.aimErr * 0.6, power: 1 });
      if (dist > 160 && dist < 880 && p.laserEnergy > 0.5) consider(dist > 450 ? 7.5 : 5, { w: LASER, angle: direct, power: 1, hold: rand(0.6, 1.3), aimOff: gauss() * D.aimErr });
      if (dist < 280 && cdReady(p, TESLA)) consider(9, { w: TESLA, angle: direct, power: 1 });
      if (dist > 120 && dist < 620 && cdReady(p, RICOCHET)) consider(6, { w: RICOCHET, angle: direct + gauss() * D.aimErr, power: 1 });
      if (dist < 200 && cdReady(p, CALTROPS)) consider(5, { w: CALTROPS, angle: direct, power: 1 });
      // hussar charge: someone close at about the same height, and no drop right ahead
      if (dist < 300 && Math.abs(dy) < 36 && cdReady(p, LANCE) && !cliffAhead(T, b, dx >= 0 ? 1 : -1)) consider(dist < 200 ? 11 : 8.5, { w: LANCE, angle: dx >= 0 ? 0 : Math.PI, power: 1 });
      if (dist > 200 && dist < 1300 && cdReady(p, RAIL)) consider(dist > 500 ? 7 : 5.5, { w: RAIL, angle: direct + gauss() * D.aimErr * 0.5, power: 1 });
      if (dist > 320 && cdReady(p, MISSILE)) consider(dist > 600 ? 7 : 4.5, { w: MISSILE, angle: direct, power: 1 });
    }
    if (!los) { // through the ground: the railgun pierces it, the drill bores through
      if (dist < 1100 && cdReady(p, RAIL) && !steelBetween(T, b.x, b.y, tgt.x, tgt.y)) consider(Math.random() < 0.35 ? 9.5 : 6, { w: RAIL, angle: direct + gauss() * D.aimErr * 0.5, power: 1 });
      if (dist < 420 && cdReady(p, DRILL) && !steelBetween(T, b.x, b.y, tgt.x, tgt.y)) consider(8.5, { w: DRILL, angle: direct + gauss() * D.aimErr, power: 1 });
    }
    // airstrikes are rare: one bot at a time, now and then, at targets far away under open sky
    if (dist > 450 && api.now() - lastAirstrike > 15000 && cdReady(p, AIRSTRIKE) && Math.random() < 0.25 && openSky(T, tgt.x, tgt.y)) { lastAirstrike = api.now(); consider(6.5, { w: AIRSTRIKE, angle: direct, power: 1 }); }
    // Artillery is worth the planning when nothing direct is good: the target is behind cover, or far.
    const artilleryValue = !los ? 9 : dist < 250 ? 3 : dist < 600 ? 6 : 6.5;
    // vikings reach for their throwing axe first whenever there is a clean throw
    if (p.skin === 3 && dist > 60 && dist < 650 && Math.random() < 0.6) { const axe = lob([AXE]); if (axe) return axe; }
    if (bestDirect && bestDirect.score >= artilleryValue) return bestDirect.plan;
    if (dist > 1100) return bestDirect ? bestDirect.plan : null;

    // behind cover, bouncing grenades and cluster bombs get around corners; in the open the bazooka is quickest
    const order = !los ? (Math.random() < 0.5 ? [1, 3, 0] : [3, 1, 0]) : Math.random() < 0.7 ? [0, 1, 3] : [1, 0, 3];
    if (dist > 110 && dist < 650 && Math.random() < 0.3) order.unshift(MOLOTOV); // a fire bomb now and then
    if (dist > 160 && dist < 600 && Math.random() < 0.2) order.unshift(NAPALM); // or a carpet of napalm
    if (dist > 60 && dist < 700 && Math.random() < 0.12) order.unshift(AXE); // or an axe
    return lob(order) || (bestDirect ? bestDirect.plan : null); // no artillery solution: fall back to the best direct option

    // the first of these lobbed weapons (ready to fire) with a throw that lands on the target, simulated
    function lob(order) {
      for (const wi of order) {
        if (!cdReady(p, wi)) continue;
        const w = WEAPONS[wi];
        const evalShot = (ang, pw) => {
          const r = simShot(T, b.x, b.y, ang, w.minSpeed + (w.maxSpeed - w.minSpeed) * pw, w, tgt, b);
          if (!r) return null;
          if (Math.hypot(r.x - b.x, r.y - b.y) < (wi === MOLOTOV ? 90 : wi === NAPALM ? 150 : wi === AXE ? 40 : w.radius * 1.6)) return null; // would hurt itself
          return r.d + pw * 3;
        };
        let best = null;
        const N = 28;
        for (let i = 0; i < N; i++) {
          const ang = -Math.PI + ((i + 0.5) * 2 * Math.PI) / N;
          if (Math.sin(ang) > 0.5) continue; // never lob straight down
          for (const pw of [0.32, 0.5, 0.68, 0.84, 1]) {
            const s = evalShot(ang, pw);
            if (s !== null && (!best || s < best.s)) best = { s, ang, pw };
          }
        }
        if (!best) continue;
        // refine around the best coarse solution
        const da = Math.PI / N;
        for (let ia = -2; ia <= 2; ia++) {
          for (let ip = -2; ip <= 2; ip++) {
            const ang = best.ang + (ia * da) / 2, pw = Math.max(0, Math.min(1, best.pw + ip * 0.04));
            const s = evalShot(ang, pw);
            if (s !== null && s < best.s) best = { s, ang, pw };
          }
        }
        const ok = (wi === 0 ? w.radius * 0.7 : wi === MOLOTOV ? 26 : wi === NAPALM ? 40 : wi === AXE ? 3 : w.radius * 0.8) * D.accept + 3; // the axe needs a direct hit
        if (best.s < ok) {
          return { w: wi, angle: best.ang + gauss() * D.aimErr, power: Math.max(0, Math.min(1, best.pw + gauss() * D.powErr)) };
        }
      }
      return null;
    }
  }

  // ------------------------------------------------------------ movement helpers
  // True if falling from here would land in the water.
  function deadlyBelow(T, x, y) {
    for (let yy = y + R; yy < C.WATER_Y; yy += 3) if (T.solid(x, yy)) return false;
    return true;
  }
  // Somewhere high to stand: the highest of a few random spots (the top of the land there, under any roof),
  // within reach of a long walk. Bots drift up to hills, ledges and islands when there is nothing to do,
  // where they see more and are closer to crystals falling from the sky.
  // Half the time that includes the very top: the roof, or the land over a cave ceiling (they dig up to it).
  function highGround(T, b) {
    let best = null;
    const top = Math.random() < 0.5;
    for (let i = 0; i < 6; i++) {
      const x = clampX(b.x + rand(-900, 900));
      let y = T.surfaceBelow(x, top ? 30 : T.underRoof(x, 4));
      if (y === null) continue;
      y -= R + 2;
      if (!best || y < best.y) best = { x, y };
    }
    return best;
  }
  // rock right over the head (a ceiling within ~70 px)?
  // this build can dig, and digging isn't on hold after a failed attempt
  const mayDig = (p) => (!p.mods || p.mods.dig > 0) && !(p.ai.noDig > 0);
  // brick or steel right in front of the bot in direction a (just past its body)
  const hardAhead = (T, b, a) => [R + 5, R + 9, R + 13].some((d) => { const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d; return T.solid(x, y) && T.matAt(x, y) >= 1; });
  // give up digging for a few seconds (and drop a crystal that can't be dug out from here)
  function stopDigging(p, b, secs) {
    const ai = p.ai;
    p.digOn = false; ai.digT = 0; ai.digUp = null; ai.noDig = secs; ai.digWatch = null;
    if (ai.gem && ai.gem.embedded) { (ai.badGems || (ai.badGems = new Map())).set(ai.gem.id, api.now() + 10000); ai.gem = null; }
    ai.thinkT = 0; b.jumpQueued = 0.15;
  }
  // the nearest spot along the ceiling (side `pref` first) with open air going up: where to go round it
  function findGap(T, b, pref) {
    const y = b.y - R - 6;
    for (let d = 16; d <= 420; d += 12) {
      for (const sd of [pref, -pref]) {
        const x = b.x + sd * d;
        if (x < 30 || x > C.MAP_W - 30) continue;
        if (!T.solid(x, y) && !T.solid(x, y - 24) && !T.solid(x, y - 48)) return x;
      }
    }
    return null;
  }
  function ceilingAbove(T, b) {
    for (let yy = b.y - R - 3; yy > b.y - R - 70; yy -= 4) if (T.solid(b.x, yy)) return true;
    return false;
  }
  function cliffAhead(T, b, dir) {
    const x = b.x + dir * (R + 6);
    for (let yy = b.y; yy < Math.min(C.WATER_Y, b.y + 220); yy += 2) if (T.solid(x, yy)) return false;
    return true;
  }
  function tryRope(T, p, b, dir, emergency) {
    const ai = p.ai;
    if (ai.ropeCd > 0 || b.rope.state !== 0 || Phys.ropeMax(b) < 8) return false;
    const degs = emergency ? [-90, -70, -110, -55, -125, -40, -140, -20, -160] : [-60, -45, -75, -32, -88, -105, -20];
    for (const d of degs) {
      let ang = (d * Math.PI) / 180;
      if (dir < 0) ang = Math.PI - ang;
      const ex = b.x + Math.cos(ang) * Phys.ropeMax(b) * 0.95, ey = b.y + Math.sin(ang) * Phys.ropeMax(b) * 0.95;
      const h = T.raycast(b.x, b.y, ex, ey, R + 2, 0);
      if (h && h.t > 45) {
        Phys.fireRope(b, ang);
        ai.ropeCd = 0.4;
        ai.ropeT = 0;
        return true;
      }
    }
    ai.ropeCd = 0.25;
    return false;
  }

  // ------------------------------------------------------------ brain
  function think(p, dt) {
    const T = api.terrain();
    const b = p.body;
    const ai = p.ai;
    const D = DIFFICULTY[difficulty];
    ai.thinkT -= dt; ai.aimT -= dt; ai.ropeCd -= dt; ai.wanderT -= dt; ai.strafeT = (ai.strafeT || 0) - dt; ai.jumpCd = (ai.jumpCd || 0) - dt;

    if (ai.thinkT <= 0) {
      ai.thinkT = rand(0.3, 0.5);
      let best = null, bs = 1e9;
      const ctf = api.mode() === 'ctf', teams = S.isTeamMode(api.mode()), dark = api.event && api.event() === 'dark';
      for (const q of api.players.values()) {
        if (q === p || !q.alive || !q.joined || (teams && q.team === p.team)) continue;
        const d = Math.hypot(q.x - b.x, q.y - b.y);
        if (d > C.BOT_SIGHT) continue; // out of sight range
        // only what a player would see on screen from here (and so the player sees the bot, too)
        if (Math.abs(q.x - b.x) > C.BOT_VIEW_W / 2 || Math.abs(q.y - b.y) > C.BOT_VIEW_H / 2) continue;
        if (q.pw === 'gh' && d > C.BOT_SIGHT_GHOST) continue; // a Ghost is only noticed up close
        if (dark && d > C.BOT_SIGHT_DARK) continue; // blackout: only what's near
        const vis = !T.raycast(b.x, b.y, q.x, q.y, R + 2, R + 2);
        const s = d * (vis ? 1 : 1.5) * (q.bot ? 1.15 : 1);
        if (s < bs) { bs = s; best = q; }
      }
      ai.target = best ? best.id : 0;
      ai.goal = null;
      ai.gem = null;
      ai.flagGoal = false;
      ai.far = false; ai.objective = false;
      // Harvester: dig for crystals unless an enemy is close and in sight
      if (S.hasGems(api.mode())) {
        const fight = best && Math.hypot(best.x - b.x, best.y - b.y) < 200 && !T.raycast(b.x, b.y, best.x, best.y, R + 2, R + 2);
        if (!fight) {
          let gs = 1e9;
          const tnow = api.now();
          ai.badGems = ai.badGems || new Map();
          for (const g of api.gems()) {
            if (g.dead || g.y > C.WATER_Y - 10 || (ai.badGems.get(g.id) || 0) > tnow) continue;
            // a buried crystal behind steel can't be dug out from here: skip it
            if (g.embedded && Math.hypot(g.x - b.x, g.y - b.y) < DIG_REACH && hardOnLine(T, b.x, b.y, g.x, g.y)) { ai.badGems.set(g.id, tnow + 6000); continue; }
            // loose crystals (dropped by the dead, or lying around) are the juiciest: chase those first.
            // One floating down on a parachute is met on its way (it sinks slowly), and climbing up for
            // a crystal counts for less than dropping down to one: bots like to go up
            const gy = g.chute ? g.y + 55 * Math.min(3, Math.abs(g.x - b.x) / 170) : g.y, dy = gy - b.y;
            const s = Math.hypot(g.x - b.x, dy * (dy < 0 ? 0.75 : 1.4)) * (g.embedded ? 1 : g.spill ? 0.2 : g.chute ? 0.22 : 0.35) * (g.v >= 3 ? 0.6 : 1);
            if (s < gs) { gs = s; ai.gem = g; }
          }
          if (ai.gem) {
            ai.target = 0;
            ai.goal = { x: ai.gem.x, y: ai.gem.y }; // walk to it; buried ones get dug out once close
          }
        }
      }
      // Capture the flag: carry their flag home, chase whoever has ours, return ours, or go get theirs
      if (ctf && p.team >= 0) {
        const flags = api.flags(), mine = flags.find((f) => f.team === p.team), theirs = flags.find((f) => f.team !== p.team);
        ai.flagRun = false;
        if (mine && theirs) {
          // a third of the team defends (stays around its flag), the rest attack: they keep pushing to the
          // enemy flag while shooting, and only stop to brawl with someone right in their face
          const defender = p.id % 3 === 0;
          const close = best && Math.hypot(best.x - b.x, best.y - b.y) < 110 && !T.raycast(b.x, b.y, best.x, best.y, R + 2, R + 2);
          const toward = p.team === 0 ? 1 : -1; // from our base toward the middle
          if (theirs.carrier === p.id) { ai.goal = { x: mine.hx, y: mine.hy }; ai.flagRun = true; }
          else if (mine.carrier) { const c = api.players.get(mine.carrier); if (c) { ai.target = c.id; ai.goal = { x: c.x, y: c.y }; } }
          else if (!mine.home && (defender || Math.hypot(mine.x - b.x, mine.y - b.y) < 1300)) { ai.goal = { x: mine.x, y: mine.y }; ai.flagGoal = true; } // return it
          else if (defender) {
            // guard: an enemy near our flag gets chased, otherwise patrol a spot near the flag
            const intruder = best && Math.hypot(best.x - mine.hx, best.y - mine.hy) < 520 ? best : null;
            if (intruder) { ai.target = intruder.id; ai.goal = { x: intruder.x, y: intruder.y }; }
            else {
              if (!ai.guard || ai.guardT <= api.now() || Math.abs(ai.guard.x - mine.hx) > 300) {
                const gx = clampX(mine.hx + toward * rand(-60, 240));
                const gy = T.surfaceBelow(gx, Math.max(T.underRoof(gx, 4), mine.hy - 200));
                ai.guard = { x: gx, y: gy === null ? mine.hy : gy - R - 2 };
                ai.guardT = api.now() + rand(3000, 6000);
              }
              ai.goal = ai.guard;
            }
          }
          else if (theirs.carrier) { const c = api.players.get(theirs.carrier); if (c && !close) ai.goal = { x: c.x + (b.x < c.x ? -60 : 60), y: c.y }; } // escort
          else if (!close) { ai.goal = { x: theirs.x, y: theirs.y }; ai.flagGoal = true; }
          farWaypoint(T, b, ai);
        }
      }
      // King of the Hill: get onto the hill and stay on it (moving about inside, to be hard to hit);
      // only a fight right in the face takes over
      const md = api.mode();
      if (md === 'koth' && api.hill()) {
        const h = api.hill(), close = best && Math.hypot(best.x - b.x, best.y - b.y) < 110;
        const inHill = Math.hypot(h.x - b.x, h.y - b.y) < h.r * 0.75;
        if (!close && (!inHill || !ai.goal || Math.hypot(ai.goal.x - h.x, ai.goal.y - h.y) > h.r * 0.7)) {
          ai.goal = inHill ? { x: h.x + rand(-h.r * 0.5, h.r * 0.5), y: h.y } : { x: h.x, y: h.y };
          ai.gem = null;
        }
        ai.objective = true; farWaypoint(T, b, ai);
      }
      // Domination: attackers go for the nearest point their team doesn't hold (a point being taken from
      // us first); a third of the team guards the held point nearest home
      if (md === 'dom' && p.team >= 0 && api.domPoints().length) {
        const pts = api.domPoints(), close = best && Math.hypot(best.x - b.x, best.y - b.y) < 110;
        const home = p.team === 0 ? 0 : C.MAP_W, dist = (q) => Math.hypot(q.x - b.x, q.y - b.y);
        let q = null;
        if (p.id % 3 === 0) q = pts.filter((o) => o.owner === p.team).sort((u, v) => Math.abs(u.x - home) - Math.abs(v.x - home))[0];
        if (!q) q = pts.filter((o) => o.owner !== p.team || o.team !== p.team).sort((u, v) => dist(u) - dist(v) - (u.owner === p.team ? 400 : 0) + (v.owner === p.team ? 400 : 0))[0];
        if (!q) q = pts.slice().sort((u, v) => dist(u) - dist(v))[0];
        const inside = dist(q) < q.r * 0.7;
        if (!close) { ai.goal = inside ? { x: q.x + rand(-q.r * 0.4, q.r * 0.4), y: q.y } : { x: q.x, y: q.y }; ai.gem = null; }
        ai.objective = true; farWaypoint(T, b, ai);
      }
      const busy = ai.flagRun || ((ctf || ai.objective) && ai.goal); // on a flag job, only a pickup right next to us is worth it
      if (!p.pw && !ai.flagRun) { // power-ups nearby are worth a detour
        let pd = busy ? 140 : 380;
        for (const a of api.powers()) {
          if (a.taken) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < pd) { pd = d; ai.goal = { x: a.x, y: a.y }; }
        }
      }
      if ((p.armor || 0) < 40 && !ai.flagRun) {
        let ad = busy ? 160 : 450;
        for (const a of api.armors()) {
          if (a.taken) continue;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < ad) { ad = d; ai.goal = { x: a.x, y: a.y }; }
        }
      }
      if (p.hp < 55 && !ai.flagRun) {
        let cd = 1e9;
        for (const c of api.crates()) {
          const d = Math.hypot(c.x - b.x, c.y - b.y);
          if (c.landed && d < (busy ? 350 : 900) && d < cd) { cd = d; ai.goal = { x: c.x, y: c.y }; ai.gem = null; } // heal first
        }
      }
      if (!ai.goal && best && !ai.gem) {
        const d = Math.hypot(best.x - b.x, best.y - b.y);
        if (d > 450) ai.goal = { x: best.x, y: best.y };
        else if (d < 90) ai.goal = { x: b.x + Math.sign(b.x - best.x || 1) * 150, y: b.y };
        else {
          // in range: keep strafing around instead of standing still
          if (!ai.strafe || ai.strafeT <= 0 || Math.abs(ai.strafe.x - b.x) < 25) {
            // of a few spots either side, the highest footing (within a jump or a short climb): bots like to be up
            let sb = null;
            for (let k = 0; k < 4; k++) {
              const sx = clampX(b.x + (Math.random() < 0.5 ? -1 : 1) * rand(90, 240)), fy = floorNear(T, sx, b.y - 70);
              const sy = fy === null || fy < b.y - 170 ? b.y : fy - R - 2;
              if (!sb || sy < sb.y) sb = { x: sx, y: sy };
            }
            ai.strafe = sb;
            ai.strafeT = rand(1.5, 3);
          }
          ai.goal = ai.strafe;
        }
      }
      if (!ai.goal && !best && !ai.gem) {
        if (!ai.wander || ai.wanderT <= 0 || Math.abs(ai.wander.x - b.x) < 40) {
          ai.wander = highGround(T, b) || { x: rand(300, C.MAP_W - 300), y: b.y };
          ai.wanderT = rand(6, 12);
        }
        ai.goal = ai.wander;
      }
    }

    const tgt = api.players.get(ai.target);
    // the guided missile follows the "cursor": bots point it at their target
    if (tgt && tgt.alive) { p.cursorX = tgt.x; p.cursorY = tgt.y; }

    // ---- weapons
    if (ai.pending && api.weaponOff(ai.pending.w, p)) ai.pending = null; // switched off mid-plan
    p.digOn = false;
    p.flameOn = false;
    p.defOn = false;
    // shields: a bubble when hurt in a fight; the deflector raised at a shot coming straight at us
    // berserker rage: when a fight is close and going badly
    if (p.hp < 0.65 * (p.maxHp || C.MAX_HP) && tgt && tgt.alive && Math.hypot(tgt.x - b.x, tgt.y - b.y) < 400 && cdReady(p, BERSERK) && Math.random() < dt * 1.5) api.fire(p, { w: BERSERK, a: 0, p: 1, x: b.x, y: b.y });
    if (p.hp < 45 && tgt && tgt.alive && Math.hypot(tgt.x - b.x, tgt.y - b.y) < 420 && cdReady(p, BUBBLE) && Math.random() < dt * D.shield * 4) api.fire(p, { w: BUBBLE, a: 0, p: 1, x: b.x, y: b.y });
    ai.scanT = (ai.scanT || 0) - dt;
    if (ai.scanT <= 0 && !(ai.shieldT > 0)) {
      ai.scanT = 0.1;
      if ((p.defEnergy ?? 1) > 0.3 && !(p.bubbleUntil > api.now()) && shieldOf(p) >= 0) {
        for (const q of api.projectiles()) {
          if (q.owner === p.id || q.stuck || q.att || q.dead || q.pulling) continue;
          const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy), sp = Math.hypot(q.vx, q.vy);
          if (d > 170 || d < 1 || sp < 150 || (q.vx * dx + q.vy * dy) / (sp * d) < 0.92) continue; // not heading at us
          if (Math.random() < D.shield) { ai.shieldT = 0.55; ai.threat = q; }
          break;
        }
      }
    }
    if (ai.shieldT > 0) {
      ai.shieldT -= dt;
      const q = ai.threat;
      if (q && !q.dead) p.aim = Math.atan2(q.y - b.y, q.x - b.x);
      p.weapon = shieldOf(p); p.laserOn = false;
      p.defOn = p.weapon >= 0 && (p.defEnergy ?? 1) > 0.02;
      if (p.weapon < 0) p.weapon = 0;
    } else if (ai.pending && ai.pending.w === LASER) {
      // continuous laser: sweep the beam over the target with a drifting aim error
      const pend = ai.pending;
      p.weapon = 5;
      pend.hold -= dt;
      if (tgt && tgt.alive) {
        pend.aimOff = pend.aimOff * Math.pow(0.3, dt) + gauss() * D.aimErr * dt * 4;
        p.aim = Math.atan2(tgt.y - b.y, tgt.x - b.x) + pend.aimOff;
      }
      p.laserOn = pend.hold > 0 && p.laserEnergy > 0 && !!tgt && tgt.alive;
      if (!p.laserOn) { ai.pending = null; ai.aimT = rand(D.react[0], D.react[1]); }
    } else if (ai.pending && ai.pending.w === FLAME) {
      // flamethrower: hose the target down while it's close
      const pend = ai.pending;
      p.weapon = FLAME;
      pend.hold -= dt;
      if (tgt && tgt.alive) {
        pend.aimOff = pend.aimOff * Math.pow(0.3, dt) + gauss() * D.aimErr * dt * 2;
        p.aim = Math.atan2(tgt.y - b.y, tgt.x - b.x) + pend.aimOff;
      }
      const close = tgt && tgt.alive && Math.hypot(tgt.x - b.x, tgt.y - b.y) < 230;
      p.flameOn = pend.hold > 0 && (p.fuel ?? 1) > 0 && close;
      if (!p.flameOn) { ai.pending = null; ai.aimT = rand(D.react[0], D.react[1]); }
    } else if (ai.pending && (ai.pending.w === MG || ai.pending.w === ROCKETS)) {
      // machine gun / rocket pod burst: track the target with a drifting aim error, fire whenever ready
      const pend = ai.pending, wi = pend.w;
      p.weapon = wi;
      pend.hold -= dt;
      const locked = p.locked && p.locked[wi];
      if (tgt && tgt.alive) {
        pend.aimOff = pend.aimOff * Math.pow(0.3, dt) + gauss() * D.aimErr * dt * 4;
        p.aim = Math.atan2(tgt.y - b.y, tgt.x - b.x) + pend.aimOff;
        if (!locked && cdReady(p, wi)) api.fire(p, { w: wi, a: p.aim, p: 1, x: b.x, y: b.y });
      }
      if (pend.hold <= 0 || locked || !tgt || !tgt.alive) { ai.pending = null; ai.aimT = rand(D.react[0], D.react[1]); }
    } else if (ai.pending) {
      const pend = ai.pending;
      p.aim = pend.angle;
      p.weapon = pend.w;
      const charged = !WEAPONS[pend.w].charge || p.charge >= pend.power - 1e-3;
      if (charged) {
        api.fire(p, { w: pend.w, a: pend.angle, p: pend.power, x: b.x, y: b.y });
        ai.pending = null;
        p.charge = 0;
        // a lobbed shot means standing still while charging: move about before planning the next one
        ai.aimT = rand(D.react[0], D.react[1]) + (WEAPONS[pend.w].charge ? rand(1, 1.8) : 0);
      } else p.charge = Math.min(1, p.charge + dt / 1.1);
    } else {
      p.charge = 0;
      if (ai.gem && ai.gem.dead) ai.gem = null;
      // close to a buried crystal: tunnel straight to it (digging pushes the bot forward)
      const gemD = ai.gem ? Math.hypot(ai.gem.x - b.x, ai.gem.y - b.y) : 1e9;
      p.digOn = !tgt && !!ai.gem && ai.gem.embedded && gemD < DIG_REACH && b.rope.state === 0 && mayDig(p);
      if (p.digOn && (hardOnLine(T, b.x, b.y, ai.gem.x, ai.gem.y, 40) || hardAhead(T, b, Math.atan2(ai.gem.y - b.y, ai.gem.x - b.x)))) { // brick or steel right ahead: give up on this crystal for a while
        p.digOn = false;
        (ai.badGems || (ai.badGems = new Map())).set(ai.gem.id, api.now() + 8000);
        ai.gem = null; ai.thinkT = 0;
      }
      if (p.digOn) p.aim = Math.atan2(ai.gem.y - b.y, ai.gem.x - b.x);
      const shootAt = tgt && tgt.alive ? tgt : null;
      if (shootAt) {
        p.aim = Math.atan2(shootAt.y - b.y, shootAt.x - b.x);
        if (ai.aimT <= 0 && b.rope.state !== 1 && planBudget <= 0) ai.aimT = rand(0.03, 0.15); // CPU budget used up this tick
        else if (ai.aimT <= 0 && b.rope.state !== 1) {
          planBudget--;
          const plan = planShot(T, p, b, shootAt);
          if (plan) { ai.pending = plan; p.weapon = plan.w; }
          else ai.aimT = rand(0.3, 0.6);
        }
      }
    }

    // ---- movement
    const r = b.rope;
    if (ai.gem && !ai.gem.dead) ai.goal = ai.gem.chute ? { x: ai.gem.x + (ai.gem.vx || 0) * 0.4, y: ai.gem.y + 18 } : { x: ai.gem.x, y: ai.gem.y }; // follow it live: crystals bounce, roll and drift
    else if (ai.gem) { ai.gem = null; ai.thinkT = 0; }
    const goal = ai.goal;
    const gdx = goal ? goal.x - b.x : 0;
    const near = ai.gem || ai.flagGoal ? 5 : 30; // walk right onto a crystal / flag to pick it up
    const want = goal && Math.abs(gdx) > near ? Math.sign(gdx) : 0;
    let dir = 0, up = false;
    const gdy = goal ? goal.y - b.y : 0;
    // progress watchdog: no real progress toward the goal for a while means walking won't get there
    if (goal) {
      const gd = Math.hypot(gdx, gdy);
      // a crystal is the same goal while it drifts or rolls: only a different one (or a new spot) resets the watch
      const gkey = ai.gem ? ai.gem.id : 0;
      if (ai.gx === undefined || gkey !== ai.gkey || (!gkey && Math.hypot(goal.x - ai.gx, goal.y - ai.gy) > 60) || gd < ai.bestGd - 20) {
        ai.gx = goal.x; ai.gy = goal.y; ai.gkey = gkey; ai.bestGd = gd; ai.noProg = 0; ai.jumps = 0;
      } else ai.noProg += dt;
    }
    // something a jump can reach (a jump rises ~60 px): hop up to it, steering toward it in the air
    const hopReach = goal && gdy < -12 && gdy > -58 && Math.abs(gdx) < 90;
    if (hopReach && b.grounded && r.state === 0 && !p.digOn && !ai.digT && ai.jumpCd <= 0 && (ai.jumps || 0) < 2) {
      b.jumpQueued = 0.15; ai.jumpCd = 0.7; ai.jumps = (ai.jumps || 0) + 1;
    }
    // goal straight above/below (a ledge or a floor) or no progress: rope up to it, or dig toward it
    const vertical = goal && Math.abs(gdx) <= (ai.gem ? 12 : 30) && Math.abs(gdy) > (ai.gem ? 14 : 25);
    // stuck for a while: blink toward the goal (the server finds free space near the target, or refuses)
    if (goal && ai.noProg > 1.6 && !ai.pending && cdReady(p, TELEPORT) && Math.hypot(gdx, gdy) > 120) {
      const d = Math.hypot(gdx, gdy), s = Math.min(1, 600 / d);
      api.fire(p, { w: TELEPORT, a: 0, p: 1, x: b.x, y: b.y, mx: b.x + gdx * s, my: b.y + gdy * s - 12 });
      ai.noProg = 0;
    }
    // a crystal in the open air above: fly or swing up to it (digging at thin air does nothing)
    const airGoal = !!goal && gdy < -15 && Math.abs(gdx) < 420 && !T.raycast(b.x, b.y, goal.x, goal.y, R + 2, 0);
    // going up, with rock overhead: tunnel up through the ceiling (toward the goal, at most ~40° off
    // straight up) rather than walk around under it. Not into steel, and not if this build can't dig
    const upward = goal && gdy < -60;
    if (!ai.digT) {
      let up = null;
      if (upward && r.state === 0 && !ai.pending && !p.digOn && (b.grounded || ai.digUp) && mayDig(p) && ceilingAbove(T, b)) {
        const ux = Math.max(-0.65, Math.min(0.65, gdx / -gdy));
        if (!hardOnLine(T, b.x, b.y - R, b.x + ux * 90, b.y - 90, 30) && !hardAhead(T, b, Math.atan2(-1, ux))) up = { x: ux };
      }
      ai.digUp = up; // (keeps going up the shaft while there's still rock above; else done)
      if (up) { ai.digT = 1.2; ai.digToGoal = false; ai.noProg = 0; }
    }
    if ((vertical || ai.noProg > 2) && r.state === 0 && !ai.digT && !ai.pending && !p.digOn && !(hopReach && (ai.jumps || 0) < 2)) {
      if (gdy < -60 && b.grounded && tryRope(T, p, b, gdx >= 0 ? 1 : -1, false)) ai.noProg = 0;
      else if (airGoal && (b.jetFuel ?? 1) > 0.2) ai.noProg = 0; // the jetpack below takes it up
      else if ((b.grounded || ai.noProg > 2) && mayDig(p) && !hardOnLine(T, b.x, b.y, goal.x, goal.y, 45) && !hardAhead(T, b, Math.atan2(goal.y - b.y, goal.x - b.x))) { ai.digT = 1.3; ai.digToGoal = true; ai.noProg = 0; }
      else if (tryRope(T, p, b, gdx >= 0 ? 1 : -1, false)) ai.noProg = 0; // steel in the way: go over it
      else { ai.noProg = 0; ai.wander = null; ai.goal = null; ai.thinkT = 0; } // unreachable from here: rethink
    }

    if (p.digOn) {
      dir = 0; // digMove carries the bot through the rock
    } else if (r.state === 2) {
      ai.ropeT += dt;
      dir = want || (b.vx >= 0 ? 1 : -1);
      up = r.len > 80;
      const goodLaunch = ai.ropeT > 0.5 && dir * b.vx > 200 && b.vy < 60;
      const arrived = goal && Math.abs(gdx) < 70 && gdy > -40;
      // dangling still, or without getting closer: let go
      ai.hangT = Math.hypot(b.vx, b.vy) < 40 ? (ai.hangT || 0) + dt : 0;
      const hanging = ai.ropeT > 1 && (ai.noProg > 1.2 || ai.hangT > 0.6);
      if ((goodLaunch || arrived || hanging || ai.ropeT > 3.5) && !(deadlyBelow(T, b.x, b.y) && ai.ropeT < 6)) {
        Phys.resetRope(b);
        ai.ropeCd = 0.3;
      }
    } else if (r.state === 0) {
      if (b.grounded) {
        // only stand still while charging a lobbed shot (its aim was planned from here)
        // (on a flag trip they keep going and fire on the move)
        dir = ai.pending && WEAPONS[ai.pending.w].charge && !ai.far && !ai.flagGoal && !ai.flagRun ? 0 : want;
        if (dir && tgt && tgt.alive && Math.random() < dt * 0.35) b.jumpQueued = 0.15; // hop now and then in a fight
        if (dir && cliffAhead(T, b, dir)) {
          // a big drop ahead: swing over it; failing that, drop down if there's safe ground below,
          // or jump it on the jetpack (which saves us over the water); only stop if none of that works
          if (tryRope(T, p, b, want, false)) dir = 0;
          else if (!deadlyBelow(T, b.x + dir * (R + 8), b.y)) { /* walk off the edge */ }
          else if ((b.jetFuel ?? 1) > 0.6 && Math.abs(gdx) > 60) { b.jumpQueued = 0.15; ai.leap = 1.2; }
          else dir = 0;
        }
        if (dir) {
          ai.stuckT = Math.abs(b.x - ai.lastX) < 0.4 ? ai.stuckT + dt : 0;
          if (ai.stuckT > 0.2) b.jumpQueued = 0.15;
          // still blocked after jumping: tunnel through, and if that doesn't help, rope over
          // (not into steel: jump or rope over that instead)
          if (ai.stuckT > 0.45 && !ai.digT && mayDig(p) && !hardOnLine(T, b.x, b.y - 2, b.x + dir * 40, b.y - 6) && !hardAhead(T, b, dir > 0 ? -0.2 : Math.PI + 0.2)) { ai.digT = 1.2; ai.digDir = dir; ai.digToGoal = false; }
          else if (ai.stuckT > 0.45 && !ai.digT && (ai.stuckT < 0.5 || ai.stuckT % 0.6 < dt)) tryRope(T, p, b, dir, false); // can't dig through: rope over
          if (ai.stuckT > 1.8) { tryRope(T, p, b, dir, false); ai.stuckT = 0; }
        }
        if (want && (Math.abs(gdx) > 500 || ai.far) && Math.random() < dt * (ai.far ? 1.5 : 0.8)) tryRope(T, p, b, want, false); // swing along on long trips
      } else {
        dir = want;
        if (b.vy > 100 && deadlyBelow(T, b.x, b.y + 20)) tryRope(T, p, b, want || (b.vx >= 0 ? 1 : -1), true);
      }
    }
    ai.lastX = b.x;
    if (ai.digT > 0) {
      ai.digT = Math.max(0, ai.digT - dt);
      // hit steel while digging: stop and get round it another way
      const da = ai.digUp ? Math.atan2(-1, ai.digUp.x) : ai.digToGoal && goal ? Math.atan2(goal.y - b.y, goal.x - b.x) : ai.digDir > 0 ? -0.2 : Math.PI + 0.2;
      if (hardAhead(T, b, da)) stopDigging(p, b, 2.5);
    }
    if (ai.digT > 0) {
      if (!ai.pending) {
        p.digOn = true;
        if (ai.digUp) { p.aim = Math.atan2(-1, ai.digUp.x); dir = 0; } // up through the ceiling
        else if (ai.digToGoal && goal) { // straight at the goal; digging carries the bot
          p.aim = Math.atan2(goal.y - b.y, goal.x - b.x);
          dir = 0;
        } else {
          // toward the crystal if that's where we're going, else slightly upward so the tunnel stays walkable
          p.aim = ai.gem && ai.gem.embedded ? Math.atan2(ai.gem.y - b.y, ai.gem.x - b.x) : ai.digDir > 0 ? -0.2 : Math.PI + 0.2;
          dir = ai.digDir;
        }
      }
    }

    // Stuck: hardly moved for a while although there's somewhere to go (charging a lobbed shot doesn't count).
    // Drop that goal (a crystal is skipped for a while) and break out the other way: jump, run, rope, jet.
    if (!ai.still || Math.hypot(b.x - ai.still.x, b.y - ai.still.y) > 45) ai.still = { x: b.x, y: b.y, t: 0 };
    else if (goal && !(ai.pending && WEAPONS[ai.pending.w].charge)) ai.still.t += dt;
    if (ai.still.t > 3.5) {
      if (ai.gem) (ai.badGems || (ai.badGems = new Map())).set(ai.gem.id, api.now() + 10000);
      ai.gem = null; ai.goal = null; ai.wander = null; ai.strafe = null; ai.thinkT = 0.4; ai.noProg = 0; ai.digT = 0; p.digOn = false;
      ai.escapeDir = gdx > 0 ? -1 : gdx < 0 ? 1 : Math.random() < 0.5 ? -1 : 1;
      ai.escapeT = 1.2;
      if (b.rope.state) Phys.resetRope(b); else b.jumpQueued = 0.15;
      ai.still = null;
    }
    let escaping = false;
    if (ai.escapeT > 0) {
      ai.escapeT -= dt; escaping = true;
      dir = ai.escapeDir;
      if (b.rope.state === 0 && ai.escapeT < 0.9 && ai.escapeT > 0.8) tryRope(T, p, b, dir, false);
    }

    // jetpack: fly up to goals above (with hysteresis so the tank isn't sipped dry), and burn to save a fall into the water
    let jet = false;
    const fuel = b.jetFuel ?? 1;
    if (goal && !p.digOn && b.rope.state === 0 && gdy < (airGoal ? -15 : -50) && Math.abs(gdx) < (airGoal ? 420 : 250) && (ai.jetting ? fuel > 0.05 : fuel > (airGoal ? 0.35 : 0.5))) jet = true;
    if (!jet && b.vy > 80 && b.rope.state !== 2 && fuel > 0.05 && deadlyBelow(T, b.x, b.y + 20)) jet = true;
    if (escaping && ai.escapeT > 0.6 && fuel > 0.3 && b.rope.state === 0) jet = true;
    if (ai.leap > 0) { ai.leap -= dt; if (!b.grounded && fuel > 0.05 && b.rope.state === 0) jet = true; } // jumping a gap
    // head against a ceiling while jetting up: dig up through it if it's soil; if it's brick or steel, slide
    // along under it to the nearest gap and go up there; with no gap anywhere near, pick another goal
    if (ai.detour) {
      ai.detour.t -= dt;
      if (ai.detour.t <= 0 || Math.abs(ai.detour.x - b.x) < 12) ai.detour = null;
      else if (!p.digOn && b.rope.state === 0) dir = Math.sign(ai.detour.x - b.x);
    }
    const capped = jet && b.rope.state === 0 && !p.digOn && b.vy > -25 && T.solid(b.x, b.y - R - 4);
    ai.capT = capped ? (ai.capT || 0) + dt : 0;
    if (ai.capT > 0.35 && !ai.detour) {
      ai.capT = 0;
      if (mayDig(p) && !hardAhead(T, b, -Math.PI / 2)) { ai.digUp = { x: 0 }; ai.digT = 1.2; ai.digToGoal = false; }
      else {
        const gx = findGap(T, b, Math.sign(gdx) || 1);
        if (gx !== null) { ai.detour = { x: gx, t: 2.5 }; dir = Math.sign(gx - b.x); }
        else {
          if (ai.gem) { (ai.badGems || (ai.badGems = new Map())).set(ai.gem.id, api.now() + 10000); ai.gem = null; }
          ai.goal = null; ai.wander = null; ai.thinkT = 0; jet = false;
        }
      }
    }
    ai.jetting = jet;
    p.jet = jet;
    const input = { dir, up, down: false, jet, haste: p.pw === 'ha' };
    Phys.stepBody(T, b, input, dt / 2);
    Phys.stepBody(T, b, input, dt / 2);
    if (p.digOn) Phys.digMove(T, b, p.aim, dt);
    // digging that gets nowhere (brick, steel, or too slow a digger): stop, and don't dig again for a bit
    if (ai.noDig > 0) ai.noDig -= dt;
    if (p.digOn) {
      const w = ai.digWatch || (ai.digWatch = { x: b.x, y: b.y, t: 0 });
      w.t += dt;
      if (w.t > 1.5) {
        if (Math.hypot(b.x - w.x, b.y - w.y) < 10) stopDigging(p, b, 3);
        else ai.digWatch = { x: b.x, y: b.y, t: 0 };
      }
    } else ai.digWatch = null;

    p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy;
    if (process.env.BOT_DEBUG) { // BOT_DEBUG=1: log what a bot that hasn't moved for 6 s is up to
      if (!ai.dbg || Math.hypot(b.x - ai.dbg.x, b.y - ai.dbg.y) > 40) ai.dbg = { x: b.x, y: b.y, t: 0, logged: 0 };
      ai.dbg.t += dt;
      if (ai.dbg.t > 6 && ai.dbg.logged < 2 && (ai.dbg.logged === 0 || ai.dbg.t > 9)) {
        ai.dbg.logged++;
        const tg = api.players.get(ai.target);
        console.log('[stuck]', p.name, Math.round(b.x), Math.round(b.y), JSON.stringify({ goal: goal && [Math.round(goal.x), Math.round(goal.y)], gem: ai.gem ? [ai.gem.id, ai.gem.embedded ? 'emb' : ai.gem.chute ? 'chute' : 'loose'] : 0, wander: !!(goal && goal === ai.wander), strafe: !!(goal && goal === ai.strafe), tgt: tg ? Math.round(Math.hypot(tg.x - b.x, tg.y - b.y)) : 0, gr: b.grounded, rope: b.rope.state, ropeT: +(ai.ropeT || 0).toFixed(1), digT: +(ai.digT || 0).toFixed(1), digOn: p.digOn, pend: ai.pending ? WEAPONS[ai.pending.w].key : 0, noProg: +(ai.noProg || 0).toFixed(1), stuckT: +(ai.stuckT || 0).toFixed(1), dir, jet, vx: Math.round(b.vx), vy: Math.round(b.vy), fuel: +(b.jetFuel ?? 1).toFixed(2), jumps: ai.jumps }));
      }
    }
    p.facing = Math.cos(p.aim) >= 0 ? 1 : -1;
    p.rope = Phys.ropeToNet(b);
    if (b.y > C.WATER_Y + 4) api.drown(p);
  }

  let planBudget = 0;
  function update(dt) {
    WIND = api.wind ? api.wind() : 0;
    planBudget = 2; // artillery planning is costly: only a few bots may plan a shot per tick
    for (const p of api.players.values()) if (p.bot && p.alive && p.body) think(p, dt);
  }

  return { update, setCount, maintain, get count() { return wanted; }, get difficulty() { return difficulty; }, MAX_BOTS };
};
