// Shrapnel server – Rolling boulders.
'use strict';

// Loose round rocks: they roll down slopes, bounce, get thrown by blasts and shoved by anyone walking into
// them. Hitting someone fast hurts (blasted ones credit whoever blasted them). They prefer high ground.
function placeRoller() {
  let best = null, bestY = 1e9;
  for (let tries = 0; tries < 40; tries++) {
    const x = rand(160, C.MAP_W - 160), y = terrain.surfaceBelow(x, terrain.underRoof(x, 60));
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
