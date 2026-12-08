// Shrapnel server – Harvester crystals: placing, falling (parachutes), picking up, spilling.
'use strict';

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
  if (!S.hasGems(mode)) return;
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
      if (mode === 'harvest') { // (Team Harvester counts the team's crystals: see modes.js)
        if (p.gems >= cfg.target) finishRound(p, 'target');
        else warnNearWin(p, cfg.target - p.gems);
      }
      break;
    }
  }
  for (let i = gems.length - 1; i >= 0; i--) if (gems[i].dead) gems.splice(i, 1);
}

const players = new Map(); // id -> player
const projectiles = [];
const crates = [];
