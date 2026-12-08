// Shrapnel server – Sentry turrets.
'use strict';

// Neutral auto-turrets on the ground: they track the nearest player in sight and fire short bursts.
// Shoot or blow them up (they come back elsewhere after a while). Kills by a sentry belong to nobody.
const SENTRY = { hp: 90, range: 470, turn: 3.2, lock: 0.55, burst: 3, gap: 0.1, reload: 1.8, dmg: 5, speed: 1250, spread: 0.05, respawn: 35000 };
function placeSentry() {
  for (let tries = 0; tries < 300; tries++) {
    const x = rand(160, C.MAP_W - 160), y = terrain.surfaceBelow(x, terrain.underRoof(x, 60));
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
