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
let seed, terrain, carves, style = -1;
let mode = 'dm'; // 'dm' (deathmatch) or 'harvest'
const HARVEST_TARGET = 30;
const GEM_COUNT = 45;
let roundOverAt = 0;

function newMap() {
  seed = (Math.random() * 0xffffffff) >>> 0;
  const forced = S.STYLES.findIndex((st) => st.key === process.env.MAP_STYLE);
  if (forced >= 0) style = forced;
  else { let n; do { n = (Math.random() * S.STYLES.length) | 0; } while (n === style && S.STYLES.length > 1); style = n; }
  terrain = new S.Terrain(seed, style);
  carves = [];
  projectiles.length = 0;
  crates.length = 0;
  gems.length = 0;
  if (mode === 'harvest') for (let i = 0; i < GEM_COUNT; i++) placeGem();
  console.log(`[map] ${S.STYLES[style].name}, seed ${seed}, mode ${mode}`);
}

function setMode(m) {
  m = m === 'harvest' ? 'harvest' : 'dm';
  if (m === mode) return;
  mode = m;
  gems.length = 0;
  if (mode === 'harvest') for (let i = 0; i < GEM_COUNT; i++) placeGem();
}

// New map + reset scores for everyone currently in the game.
function startRound() {
  roundOverAt = 0;
  newMap();
  broadcast({ t: 'map', seed, style, mode, target: HARVEST_TARGET });
  for (const p of players.values()) {
    if (!p.joined) continue;
    p.kills = 0; p.deaths = 0; p.gems = 0;
    spawnPlayer(p);
  }
}

// ---------------------------------------------------------------- harvester gems
const gems = [];
let nextGemId = 1;
let gemRefillAt = 0;
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]];

// About a third of the crystals lie loose on a floor (a surface or a cave floor), the rest are buried.
function placeGem() {
  if (Math.random() < 0.35 && placeSurfaceGem()) return;
  placeBuriedGem();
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
    const x = rand(150, C.MAP_W - 150), y = rand(110, C.WATER_Y - 30);
    if (!terrain.solid(x, y)) continue;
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
  const pieces = Math.min(8, total);
  for (let i = 0; i < pieces; i++) {
    const v = Math.floor(total / pieces) + (i < total % pieces ? 1 : 0);
    const a = -Math.PI / 2 + rand(-1.2, 1.2), sp = rand(120, 280);
    gems.push({ id: nextGemId++, x, y: y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, v, embedded: false, age: 0 });
  }
}

function updateGems(dt) {
  if (mode !== 'harvest') return;
  const t = now();
  if (gems.length < GEM_COUNT && t > gemRefillAt) { placeGem(); gemRefillAt = t + 1500; }
  for (const g of gems) {
    if (g.dead) continue;
    if (g.embedded) {
      if (terrain.solid(g.x, g.y)) continue;
      g.embedded = false; g.vx = rand(-40, 40); g.vy = -80; g.age = 0; // dug free
    }
    g.age = (g.age || 0) + dt;
    g.vy = Math.min(600, g.vy + C.GRAVITY * dt);
    const steps = Math.max(1, Math.ceil((Math.hypot(g.vx, g.vy) * dt) / 2));
    for (let i = 0; i < steps; i++) {
      const nx = g.x + (g.vx * dt) / steps;
      if (terrain.solid(nx, g.y)) g.vx *= -0.4; else g.x = nx;
      const ny = g.y + (g.vy * dt) / steps;
      if (terrain.solid(g.x, ny + 3)) { g.vy = g.vy > 80 ? -g.vy * 0.35 : 0; g.vx *= 0.8; break; }
      g.y = ny;
    }
    if (g.y > C.WATER_Y + 2 || g.x < -100 || g.x > C.MAP_W + 100) {
      g.dead = true;
      broadcast({ t: 'fx', k: 'splash', x: g.x, y: C.WATER_Y });
      continue;
    }
    if (g.age < 0.3) continue;
    for (const p of players.values()) {
      if (!p.alive || Math.hypot(p.x - g.x, p.y - g.y) > 14) continue;
      g.dead = true;
      p.gems += g.v;
      broadcast({ t: 'fx', k: 'gem', x: g.x, y: g.y, id: p.id, v: g.v });
      if (p.gems >= HARVEST_TARGET && !roundOverAt) {
        roundOverAt = t + 6000;
        broadcast({ t: 'win', id: p.id, name: p.name });
        console.log(`[round] ${p.name} wins the harvest`);
      }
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

const now = () => Date.now();
const rand = (a, b) => a + Math.random() * (b - a);

function send(p, msg) {
  if (p.ws && p.ws.readyState === 1) p.ws.send(JSON.stringify(msg));
}
function broadcast(msg) {
  const s = JSON.stringify(msg);
  for (const p of players.values()) if (p.ws && p.ws.readyState === 1 && p.joined) p.ws.send(s);
}

// ---------------------------------------------------------------- spawning
function findSpawn() {
  const R = C.PLAYER_R;
  let best = null, bestScore = -1;
  for (let attempt = 0; attempt < 60; attempt++) {
    const x = rand(260, C.MAP_W - 260);
    const spots = [];
    for (let y = 40; y < C.WATER_Y - 40; y++) {
      if (terrain.solid(x, y + R + 1) && !terrain.circleHit(x, y, R) && !terrain.circleHit(x, y - 12, R)) {
        spots.push(y);
        y += 20;
      }
    }
    if (!spots.length) continue;
    const y = spots[(Math.random() * spots.length) | 0];
    let minD = 1e9;
    for (const p of players.values()) if (p.alive) minD = Math.min(minD, Math.hypot(p.x - x, p.y - y));
    const score = Math.min(minD, 600) + Math.random() * 100;
    if (score > bestScore) { bestScore = score; best = { x, y }; }
  }
  return best || { x: C.MAP_W / 2, y: 100 };
}

function spawnPlayer(p) {
  const s = findSpawn();
  p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
  p.hp = C.MAX_HP;
  p.alive = true;
  p.rope = null;
  p.lastHitBy = 0;
  p.spawnedAt = now();
  if (p.bot) { p.body = Phys.newBody(s.x, s.y); p.ai.pending = null; p.charge = 0; }
  send(p, { t: 'spawn', x: s.x, y: s.y });
}

// ---------------------------------------------------------------- damage
function hurt(p, amount, attackerId, weapon) {
  if (!p.alive || amount <= 0) return;
  // short spawn protection
  if (now() - p.spawnedAt < 1500) return;
  p.hp -= amount;
  if (attackerId && attackerId !== p.id) { p.lastHitBy = attackerId; p.lastHitAt = now(); p.lastHitWeapon = weapon; }
  if (p.hp <= 0) killPlayer(p, attackerId, weapon);
}

function killPlayer(p, killerId, weapon) {
  if (!p.alive) return;
  p.alive = false;
  p.hp = 0;
  p.deaths++;
  p.respawnAt = now() + C.RESPAWN_MS;
  if (mode === 'harvest' && p.gems > 0) {
    const drop = Math.ceil(p.gems / 2);
    p.gems -= drop;
    dropGems(p.x, p.y, drop);
  }
  const killer = killerId && killerId !== p.id ? players.get(killerId) : null;
  if (killer) killer.kills++;
  broadcast({ t: 'kill', k: killer ? killer.id : 0, v: p.id, w: weapon });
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
    if (d < reach && d > 0.5) { const f = (1 - d / reach) * (150 + radius * 8); g.vx += ((g.x - x) / d) * f; g.vy += ((g.y - y) / d) * f - 60; }
  }
  const hits = [];
  for (const p of players.values()) {
    if (!p.alive) continue;
    const dx = p.x - x, dy = p.y - y;
    const dist = Math.hypot(dx, dy);
    const d = Math.max(0, dist - C.PLAYER_R);
    if (d >= reach) continue;
    const f = 1 - d / reach;
    let dmg = Math.round(damage * f);
    if (p.id === ownerId) dmg = Math.round(dmg * 0.6);
    if (now() - p.spawnedAt < 1500) dmg = 0; // spawn protection
    const nx = dist > 0.5 ? dx / dist : 0, ny = dist > 0.5 ? dy / dist : -1;
    const kb = (120 + radius * 9) * f;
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
  if (!w) return;
  const t = now();
  const last = p.lastFire[msg.w | 0] || 0;
  if (t - last < w.cooldown * 1000 * 0.85) return;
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

  if (w.key === 'missile') {
    spawnProjectile({ type: 'missile', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: 0, contact: true, fuel: w.fuel, turn: w.turn, maxSpeed: w.maxSpeed });
    broadcast({ t: 'fx', k: 'launch', x: sx, y: sy, a: ang });
    return;
  }

  const sp = w.minSpeed + (w.maxSpeed - w.minSpeed) * power;
  const base = { x: sx, y: sy, vx: dx * sp, vy: dy * sp, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage };
  if (w.key === 'bazooka') spawnProjectile(Object.assign(base, { type: 'rocket', grav: 1, contact: true }));
  else if (w.key === 'grenade') spawnProjectile(Object.assign(base, { type: 'grenade', grav: 1, bounce: 0.45, fuse: w.fuse }));
  else if (w.key === 'cluster') spawnProjectile(Object.assign(base, { type: 'cluster', grav: 1, bounce: 0.4, fuse: w.fuse }));
  broadcast({ t: 'fx', k: w.key === 'bazooka' ? 'launch' : 'throw', x: sx, y: sy, a: ang });
}

// ---------------------------------------------------------------- continuous laser
const LASER = WEAPONS.findIndex((w) => w.key === 'laser');

function traceBeam(p, w) {
  const dx = Math.cos(p.aim), dy = Math.sin(p.aim);
  const sx = p.x + dx * (C.PLAYER_R + 4), sy = p.y + dy * (C.PLAYER_R + 4);
  let ex = sx, ey = sy;
  for (let t = 0; t <= w.range; t += 2) {
    const x = sx + dx * t, y = sy + dy * t;
    ex = x; ey = y;
    if (terrain.solid(x, y)) return { x: ex, y: ey, wall: true, victim: null, dx, dy };
    if (y > C.WATER_Y) break;
    for (const q of players.values()) {
      if (q !== p && q.alive && Math.hypot(q.x - x, q.y - y) < C.PLAYER_R + 1.5) return { x: ex, y: ey, wall: false, victim: q, dx, dy };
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

// ---------------------------------------------------------------- digging
const DIG_RADIUS = 10;
function updateDigging(dt) {
  for (const p of players.values()) {
    if (!p.bot || !p.alive || !p.digOn) continue; // humans dig client-side and send 'dg'
    p.digT = (p.digT || 0) + dt;
    if (p.digT < 0.07) continue;
    p.digT = 0;
    const x = p.x + Math.cos(p.aim) * (C.PLAYER_R + 3), y = p.y + Math.sin(p.aim) * (C.PLAYER_R + 3);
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

function detonate(pr) {
  pr.dead = true;
  explode(pr.x, pr.y, pr.radius, pr.damage, pr.owner, pr.weapon, pr.type === 'pellet' ? 1 : 0);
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
  for (const pr of projectiles) {
    if (pr.dead) continue;
    pr.age += dt;
    if (pr.fuse && pr.age >= pr.fuse) { detonate(pr); continue; }
    if (pr.life && pr.age >= pr.life) { pr.dead = true; continue; }
    if (pr.type === 'missile') { steerMissile(pr, dt); if (pr.dead) continue; }
    pr.vy += C.GRAVITY * pr.grav * dt;
    const dist = Math.hypot(pr.vx, pr.vy) * dt;
    const steps = Math.max(1, Math.ceil(dist / 2));
    const sx = (pr.vx * dt) / steps, sy = (pr.vy * dt) / steps;
    for (let i = 0; i < steps; i++) {
      const nx = pr.x + sx, ny = pr.y + sy;
      if (pr.contact && pr.age > (pr.armAt || 0)) {
        let hitPlayer = false;
        for (const p of players.values()) {
          if (!p.alive) continue;
          if (p.id === pr.owner && pr.age < 0.25) continue;
          if (Math.hypot(p.x - nx, p.y - ny) < C.PLAYER_R + 3) { hitPlayer = true; break; }
        }
        if (hitPlayer) { pr.x = nx; pr.y = ny; detonate(pr); break; }
      }
      if (terrain.solid(nx, ny)) {
        if (pr.contact) { pr.x = nx; pr.y = ny; detonate(pr); break; }
        // bounce
        const n = terrain.normalAt(nx, ny, 4);
        const vn = pr.vx * n.x + pr.vy * n.y;
        if (vn < 0) {
          pr.vx -= (1 + pr.bounce) * vn * n.x;
          pr.vy -= (1 + pr.bounce) * vn * n.y;
          pr.vx *= 0.85; pr.vy *= 0.85;
        }
        // nudge out of terrain
        for (let k = 0; k < 4 && terrain.solid(pr.x, pr.y); k++) { pr.x += n.x; pr.y += n.y; }
        break;
      }
      pr.x = nx; pr.y = ny;
    }
    if (pr.dead) continue;
    if (pr.y > C.WATER_Y + 6) {
      pr.dead = true;
      broadcast({ t: 'fx', k: 'splash', x: pr.x, y: C.WATER_Y });
    } else if (pr.x < -300 || pr.x > C.MAP_W + 300) pr.dead = true;
  }
  for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].dead) projectiles.splice(i, 1);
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
    if (c.y > C.WATER_Y) { c.dead = true; broadcast({ t: 'fx', k: 'splash', x: c.x, y: C.WATER_Y }); continue; }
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
      id: p.id, n: p.name, c: p.color, al: p.alive ? 1 : 0, hp: Math.max(0, Math.round(p.hp)),
      x: r1(p.x), y: r1(p.y), vx: r1(p.vx), vy: r1(p.vy), a: r1(p.aim * 100) / 100, w: p.weapon,
      ch: Math.round(p.charge * 100) / 100, f: p.facing, r: p.alive ? p.rope : null, k: p.kills, d: p.deaths, b: p.bot ? 1 : 0, gm: p.gems, lz: p.alive ? p.beam : null, le: Math.round((p.laserEnergy ?? 1) * 100) / 100,
    });
  }
  return {
    t: 'snap',
    p: ps,
    pr: projectiles.map((q) => [q.id, q.type, r1(q.x), r1(q.y), r1(q.vx), r1(q.vy), q.fuse ? r1(q.fuse - q.age) : -1, q.owner]),
    cr: crates.map((c) => [c.id, r1(c.x), r1(c.y), c.landed ? 1 : 0]),
    gm: mode === 'harvest' ? gems.map((g) => [g.id, r1(g.x), r1(g.y), g.v, g.embedded ? 1 : 0]) : null,
  };
}

function newPlayer(ws) {
  return {
    id: nextId++, ws, joined: false, bot: false, name: 'Ninja', color: '#e74c3c',
    x: 0, y: 0, vx: 0, vy: 0, aim: 0, weapon: 0, charge: 0, facing: 1, rope: null,
    hp: 0, alive: false, kills: 0, deaths: 0, lastFire: {}, respawnAt: 0, spawnedAt: 0,
    lastHitBy: 0, lastHitAt: 0, lastHitWeapon: '', gems: 0,
    laserOn: false, laserEnergy: 1, beam: null,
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
  mode: () => mode,
  fire: (p, msg) => handleFire(p, msg),
  drown,
  addPlayer(opts) {
    const p = newPlayer(null);
    p.bot = true; p.joined = true; p.name = opts.name; p.color = opts.color;
    p.ai = {};
    players.set(p.id, p);
    spawnPlayer(p);
    broadcast({ t: 'info', m: `${p.name} joined` });
    return p;
  },
  removePlayer(p) {
    players.delete(p.id);
    broadcast({ t: 'leave', id: p.id });
    broadcast({ t: 'info', m: `${p.name} left` });
  },
});
const DEFAULT_BOTS = Math.max(0, Math.min(8, Number(process.env.BOTS) || 3));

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
        p.name = String(msg.name || 'Ninja').replace(/[<>]/g, '').trim().slice(0, 16) || 'Ninja';
        p.color = /^#[0-9a-fA-F]{6}$/.test(msg.color) ? msg.color : '#e74c3c';
        const firstHuman = ![...players.values()].some((q) => q.joined && !q.bot);
        p.joined = true;
        // the first player to arrive decides mode + bot setup; later joiners keep it
        if (firstHuman) { setMode(msg.mode); roundOverAt = 0; }
        send(p, { t: 'welcome', id: p.id, seed, style, carves, mode, target: HARVEST_TARGET });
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
        break;
      }
      case 'fire': handleFire(p, msg); break;
      case 'drown': drown(p); break;
      case 'dig': p.digOn = !!msg.on && p.alive; break;
      case 'dg': { // a human's dig bite, carved locally first so their character can move straight in
        const x = +msg.x, y = +msg.y, t = now();
        if (!p.alive || !Number.isFinite(x) || !Number.isFinite(y)) break;
        if (Math.hypot(x - p.x, y - p.y) > C.PLAYER_R + 3 + 30 || t - (p.lastDg || 0) < 45) break;
        p.lastDg = t;
        if (terrain.circleHit(x, y, DIG_RADIUS)) carveOnly(x, y, DIG_RADIUS, 3);
        break;
      }
      case 'laser':
        if (!msg.on) p.laserOn = false;
        else if (p.alive && p.laserEnergy > 0.1) p.laserOn = true;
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
    players.delete(p.id);
    if (p.joined) {
      broadcast({ t: 'leave', id: p.id });
      broadcast({ t: 'info', m: `${p.name} left` });
      console.log(`[leave] ${p.name} (#${p.id}), ${players.size} connected`);
    }
    bots.maintain(); // bots leave when the last human does
    if (players.size === 0) newMap(); // fresh terrain for the next session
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
  const t = now();
  const dt = Math.min(0.05, (t - lastTick) / 1000);
  lastTick = t;
  bots.update(dt);
  updateLasers(dt);
  updateDigging(dt);
  updateProjectiles(dt);
  updateCrates(dt);
  updateGems(dt);
  if (roundOverAt && t >= roundOverAt) startRound();
  for (const p of players.values()) {
    if (p.joined && !p.alive && t >= p.respawnAt) spawnPlayer(p);
  }
  if (++tickCount % (C.TICK_HZ / C.SNAP_HZ) === 0 && players.size) broadcast(snapshot());
}, 1000 / C.TICK_HZ);

newMap();
server.listen(PORT, () => {
  console.log(`Shrapnel server running:`);
  console.log(`  local:   http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) if (ni.family === 'IPv4' && !ni.internal) console.log(`  network: http://${ni.address}:${PORT}`);
  }
});
