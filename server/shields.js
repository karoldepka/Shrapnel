// Shrapnel server – Bubble shield and deflector.
'use strict';

// Bubble: a sphere around the player for a few seconds (swallows shots, soaks damage).
// Deflector: held; an arc on the aim side that bounces shots back and blocks blasts/beams from that side.
const BUBBLE = WEAPONS.findIndex((w) => w.key === 'bubble');
const DEFLECT = WEAPONS.findIndex((w) => w.key === 'deflector');
const bubbleOn = (p) => p.alive && p.bubbleUntil > now();
// Does p's deflector face a hit coming from (x, y)?
function deflects(p, x, y) {
  if (!p.alive || !p.defOn) return false;
  let da = Math.atan2(y - p.y, x - p.x) - p.aim;
  da = Math.atan2(Math.sin(da), Math.cos(da));
  return Math.abs(da) < WEAPONS[DEFLECT].arc;
}
const shieldBlocks = (p, x, y) => bubbleOn(p) || deflects(p, x, y);
const shieldR = (p) => (bubbleOn(p) ? WEAPONS[BUBBLE].radius : p.defOn ? WEAPONS[DEFLECT].radius : 0);
function shieldUsers() {
  const out = [];
  for (const p of players.values()) if (p.alive && (p.defOn || p.bubbleUntil > now())) out.push(p);
  return out;
}
// a hit on a shield: flash + sound, and the deflector pays some energy
function shieldHit(p, x, y, cost) {
  if (!bubbleOn(p) && p.defOn) { p.defEnergy = Math.max(0, p.defEnergy - cost); if (p.defEnergy <= 0) p.defOn = false; }
  const t = now();
  if (t - (p.shieldFxAt || 0) > 60) { p.shieldFxAt = t; broadcast({ t: 'fx', k: 'shieldhit', x: Math.round(x), y: Math.round(y), id: p.id, b: bubbleOn(p) ? 1 : 0 }); }
}
// A projectile reaching someone's shield: the bubble swallows it, the deflector bounces it back (it changes
// hands, so a guided missile then follows the defender's cursor). Returns true if it was stopped/turned.
function shieldProjectile(pr, nx, ny, shields) {
  for (const q of shields) {
    if (q.id === pr.owner) continue;
    const dx = nx - q.x, dy = ny - q.y, d = Math.hypot(dx, dy), R = shieldR(q);
    if (d > R || d < 0.5 || pr.vx * dx + pr.vy * dy >= 0) continue; // outside, or already on its way out
    if (bubbleOn(q)) { pr.dead = true; shieldHit(q, nx, ny, 0); return true; }
    if (!deflects(q, nx, ny)) continue;
    // it flies off the way the shield points (where the defender aims), a bit faster
    const ux = dx / d, uy = dy / d, sp = Math.min(1600, Math.hypot(pr.vx, pr.vy) * 1.1);
    pr.vx = Math.cos(q.aim) * sp; pr.vy = Math.sin(q.aim) * sp;
    pr.x = q.x + ux * (R + 1); pr.y = q.y + uy * (R + 1);
    pr.owner = q.id; pr.age = Math.max(pr.age, 0.3);
    if (pr.hit) pr.hit.clear();
    shieldHit(q, nx, ny, WEAPONS[DEFLECT].cost);
    broadcast({ t: 'fx', k: 'deflect', x: Math.round(nx), y: Math.round(ny) });
    return true;
  }
  return false;
}
function updateShields(dt) {
  const w = WEAPONS[DEFLECT];
  for (const p of players.values()) {
    if (p.defEnergy === undefined) p.defEnergy = 1;
    if (!p.alive || !(WEAPONS[p.weapon] && WEAPONS[p.weapon].hold)) p.defOn = false; // deflector or scutum
    if (p.defOn) {
      p.defIdle = 0;
      p.defEnergy = Math.max(0, p.defEnergy - dt / w.duration);
      if (p.defEnergy <= 0) p.defOn = false;
    } else {
      p.defIdle = (p.defIdle || 0) + dt;
      if (p.defIdle > 0.5) p.defEnergy = Math.min(1, p.defEnergy + dt / w.recharge);
    }
  }
}
