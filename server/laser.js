// Shrapnel server – The continuous laser.
'use strict';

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
