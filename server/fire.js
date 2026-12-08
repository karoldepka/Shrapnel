// Shrapnel server – Flamethrower, molotov fire puddles and napalm gel.
'use strict';

// Server-side flame puffs (gameplay only; clients draw their own flame particles from the flamer's aim).
const FLAME = WEAPONS.findIndex((w) => w.key === 'flame');
const flames = [];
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
  if (fires.length > 500) fires.splice(0, fires.length - 500);
}
// Napalm: a carpet of sticky gel thrown forward, low and wide, along the way the canister flew.
// Each blob sticks to the first terrain it touches (walls and ceilings too) and burns long and hot.
const NAPALM = WEAPONS.findIndex((w) => w.key === 'napalm');
function burstNapalm(pr, victim) {
  const w = WEAPONS[NAPALM];
  pr.dead = true;
  explode(pr.x, pr.y, w.radius, w.damage, pr.owner, 'napalm', 1);
  broadcast({ t: 'fx', k: 'napalm', x: r1(pr.x), y: r1(pr.y) });
  if (victim) { victim.burnT = Math.max(victim.burnT || 0, w.burn * 1.5); victim.burnBy = pr.owner; }
  const sp0 = Math.hypot(pr.vx, pr.vy) || 1, ux = pr.vx / sp0, uy = pr.vy / sp0;
  // the surface it hit: its outward normal (away from the solid around the impact) and the way along it
  // that the canister was going. The gel sprays along the surface and off it: along the ground, up or
  // down a wall, under a ceiling
  let nx = 0, ny = 0;
  for (let a = 0; a < 16; a++) { const an = (a / 16) * Math.PI * 2; if (terrain.solid(pr.x + Math.cos(an) * 12, pr.y + Math.sin(an) * 12)) { nx -= Math.cos(an); ny -= Math.sin(an); } }
  let nl = Math.hypot(nx, ny);
  if (nl < 0.01) { nx = -ux; ny = -uy; nl = 1; } // hit a player in the open: splash back the way it came
  nx /= nl; ny /= nl;
  let tx = -ny, ty = nx;
  if (tx * ux + ty * uy < 0) { tx = -tx; ty = -ty; }
  if (Math.abs(tx * ux + ty * uy) < 0.15 && ty > 0) { tx = -tx; ty = -ty; } // head-on: spray upward rather than down
  for (let i = 0; i < w.blobs; i++) {
    const k = i / Math.max(1, w.blobs - 1); // spread from a short splash to far ahead
    const along = w.spread * (0.15 + k * 0.95) * rand(0.85, 1.15) * (i % 6 === 0 ? -0.25 : 1), off = rand(80, 230);
    fires.push({ x: pr.x + nx * 8, y: pr.y + ny * 8, vx: tx * along + nx * off + rand(-30, 30), vy: ty * along + ny * off, age: 0, life: w.fireLife * rand(0.8, 1.15), owner: pr.owner, stuck: false, sticky: true, dps: w.fireDps, burn: w.burn, wk: 'napalm' });
  }
  if (fires.length > 500) fires.splice(0, fires.length - 500);
}
// is there terrain right next to (x, y) for gel to cling to?
const clingAt = (x, y) => terrain.solid(x, y + 4) || terrain.solid(x, y - 4) || terrain.solid(x + 4, y) || terrain.solid(x - 4, y);
function updateFires(dt) {
  if (!fires.length) return;
  const w = WEAPONS[MOLOTOV];
  const inFire = new Map(); // player -> owner of the fire they stand in
  for (const f of fires) {
    f.age += dt;
    if (f.age >= f.life || f.y > C.WATER_Y || f.y > C.MAP_H + 40) { f.dead = true; continue; }
    if (f.stuck && !(f.sticky ? clingAt(f.x, f.y) : terrain.solid(f.x, f.y + 3))) f.stuck = false; // ground blown away: fall again
    if (!f.stuck) {
      f.vy += C.GRAVITY * dt; f.vx *= 1 - 0.8 * dt;
      for (let i = 0; i < 3; i++) {
        const nx = f.x + (f.vx * dt) / 3, ny = f.y + (f.vy * dt) / 3;
        if (terrain.solid(nx, ny)) {
          if (f.sticky && f.age > 0.15) { // gel: smears along a floor, sticks to walls and ceilings where it hits
            if (!terrain.solid(nx, f.y) && Math.abs(f.vx) > 50) { f.x = nx; f.vy = 0; f.vx *= 0.75; break; }
            f.vx = f.vy = 0; f.stuck = true; break;
          }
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
      if (Math.abs(v.x - f.x) < C.PLAYER_R + 6 && Math.abs(v.y - f.y) < C.PLAYER_R + 9) { const o = inFire.get(v); if (!o || (f.dps || 0) > (o.dps || 0)) inFire.set(v, f); }
    }
  }
  for (const [v, f] of inFire) { // the hottest fire you stand in counts
    const owner = f.owner;
    if (owner !== v.id) { const o = players.get(owner); if (o && S.isTeamMode(mode) && !cfg.ff && o.team === v.team) continue; }
    v.flameDmg = (v.flameDmg || 0) + (f.dps ?? w.fireDps) * dt;
    v.flameBy = owner; v.flameW = f.wk || 'molotov';
    v.burnT = Math.max(v.burnT || 0, f.burn ?? w.burn); v.burnBy = owner;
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
