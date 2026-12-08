// Shrapnel server – Explosive barrels.
'use strict';

function placeBarrel() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(120, C.MAP_W - 120), y = terrain.surfaceBelow(x, terrain.underRoof(x, 60));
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
