// Shrapnel server – Jump pads and portals.
'use strict';

// Players move themselves (shared physics), so the server only spots when someone was thrown by a pad
// or came out of a portal, and tells everyone (for the sound and sparkle).
function gadgetFx() {
  const T = terrain;
  if (!T.pads.length && !T.portals.length) return;
  for (const p of players.values()) {
    if (!p.alive) { p.gx = undefined; continue; }
    if (p.gx !== undefined) {
      if (T.portals.length && Math.hypot(p.x - p.gx, p.y - p.gy) > 150) {
        const pt = T.portalAt(p.gx, p.gy, 45);
        if (pt && Math.hypot(p.x - pt[2], p.y - pt[3]) < 80) broadcast({ t: 'fx', k: 'portal', x: Math.round(pt[0]), y: Math.round(pt[1]), ex: Math.round(pt[2]), ey: Math.round(pt[3]), id: p.id });
      }
      if (T.pads.length && p.vy < -600 && p.gvy > -400) {
        const pd = T.pads.find((q) => Math.abs(q.x - p.x) < 30 && Math.abs(q.y - p.y) < 40);
        if (pd) broadcast({ t: 'fx', k: 'pad', x: Math.round(pd.x), y: Math.round(pd.y), id: p.id });
      }
    }
    p.gx = p.x; p.gy = p.y; p.gvy = p.vy;
  }
}
