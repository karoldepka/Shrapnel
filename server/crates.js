// Shrapnel server – Health crates.
'use strict';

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
        p.hp = Math.max(p.hp, Math.min(p.maxHp || C.MAX_HP, p.hp + 40)); // (never takes away health over the max)
        broadcast({ t: 'fx', k: 'pickup', x: c.x, y: c.y, id: p.id });
        break;
      }
    }
  }
  for (let i = crates.length - 1; i >= 0; i--) if (crates[i].dead) crates.splice(i, 1);
}
