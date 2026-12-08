// Shrapnel client – Rendering a frame: the world in draw order, and the blackout overlay.
'use strict';

function render() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSky();
  if (!terrain) return;

  const vw = W / zoom, vh = H / zoom;
  const sx = (Math.random() - 0.5) * shake, sy = (Math.random() - 0.5) * shake;
  const s = zoom * DPR;
  const camX = Math.round((cam.x + sx) * s) / s, camY = Math.round((cam.y + sy) * s) / s;
  ctx.setTransform(s, 0, 0, s, -camX * s, -camY * s);
  ctx.imageSmoothingEnabled = false;

  drawWater(camX - 10, camX + vw + 10, camY + vh, false);

  // terrain (only the visible part)
  drawTerrain(camX - 4, camY - 4, camX + vw + 4, camY + vh + 4);
  drawMovers();

  for (const c of crates.values()) drawCrate(c);
  for (const a of armors.values()) drawArmor(a);
  for (const a of powerups.values()) drawPower(a);
  for (const b of barrels.values()) drawBarrel(b);
  drawGadgets();
  for (const s of sentries.values()) drawSentry(s);
  for (const b of rollers.values()) drawRoller(b);
  for (const g of gems.values()) drawGem(g);
  drawFlags();
  drawZones();

  for (const r of remotes.values()) {
    if (!r.alive) continue;
    drawRope(r.x, r.y, r.rope);
  }
  if (me.alive && me.rope.state) drawRope(me.x, me.y, me.rope);

  for (const r of remotes.values()) {
    if (!r.alive) continue;
    if (r.weapon === SNIPER && r.x > camX - 50 && r.x < camX + vw + 50 && r.y > camY - 50 && r.y < camY + vh + 50) drawSight(r.x, r.y, r.aim, false);
    if (r.pw) drawPowerAura(r.x, r.y, r.pw, r.tvx || 0);
    if (r.bubble) drawBubble(r.x, r.y, r.bubble);
    if (r.def) { if (holdingScutum(r.weapon)) drawScutum(r.x, r.y, r.aim, 1); else drawDeflector(r.x, r.y, r.aim); }
    if (r.pw === 'gh') ctx.globalAlpha = 0.1 + 0.05 * Math.sin(time * 6);
    if (r.lance) lanceDust(r.x, r.y, r.lance);
    drawNinja(r.x, r.y, r.color, r.lance ? lanceAim(r.lance) : r.aim, r.lance || r.facing, r.lance ? LANCE_W : r.def && holdingScutum(r.weapon) ? -1 : r.weapon, r.charge, r.walkPhase, r.tvx, r.skin, r.bz > 0 ? 2 : r.bd > 0 ? 1 : 0);
    ctx.globalAlpha = 1;
    if (r.pw !== 'gh') drawTag(r.x, r.y, r.name, r.color, r.hp, r.armor, r.gems, r.maxHp);
    if (r.id === leaderId && r.pw !== 'gh') drawCrown(r.x, r.y);
  }
  if (me.alive) {
    if (me.weapon === SNIPER) drawSight(me.x, me.y, me.aim, true);
    if (me.pw) drawPowerAura(me.x, me.y, me.pw, me.vx);
    if (me.bubble) drawBubble(me.x, me.y, me.bubble);
    if (me.shielding && (me.defEnergy ?? 1) > 0) { if (holdingScutum(me.weapon)) drawScutum(me.x, me.y, me.aim, me.defEnergy ?? 1); else drawDeflector(me.x, me.y, me.aim); }
    if (me.pw === 'gh') ctx.globalAlpha = 0.45;
    const lancing = me.lanceT > 0;
    if (lancing) lanceDust(me.x, me.y, me.lanceDir);
    drawNinja(me.x, me.y, me.color, lancing ? lanceAim(me.lanceDir) : me.aim, me.facing, lancing ? LANCE_W : me.shielding && holdingScutum(me.weapon) ? -1 : me.weapon, me.charging ? me.charge : 0, me.walkPhase, me.vx, me.skin, me.bz > 0 ? 2 : me.bd > 0 ? 1 : 0);
    if (myId === leaderId) drawCrown(me.x, me.y);
    drawNearbyTip();
    ctx.globalAlpha = 1;
    if (weaponToast > 0) {
      ctx.globalAlpha = Math.min(1, weaponToast * 2);
      ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(WEAPONS[me.weapon].name, me.x + 0.7, me.y - 23.3);
      ctx.fillStyle = '#ffd59a'; ctx.fillText(WEAPONS[me.weapon].name, me.x, me.y - 24);
      ctx.globalAlpha = 1;
    }
    // aim guide
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    for (let i = 0; i < 4; i++) {
      const d = 22 + i * 7;
      ctx.fillRect(me.x + Math.cos(me.aim) * d - 0.6, me.y + Math.sin(me.aim) * d - 0.6, 1.2, 1.2);
    }
  }

  for (const p of projs.values()) drawProjectile(p);
  drawBeams();
  drawBolts();
  drawParticles();
  drawWater(camX - 10, camX + vw + 10, camY + vh, true);

  // crosshair (world space so it scales with zoom)
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (curEvent && curEvent.k === 'dark') drawBlackout(camX, camY);
  drawHud();
}

// Blackout: darkness with holes cut where the light is (your torch, players, shots, fire, blasts)
let darkCanvas = null;
function drawBlackout(camX, camY) {
  if (!darkCanvas) darkCanvas = document.createElement('canvas');
  if (darkCanvas.width !== Math.ceil(W / 2) || darkCanvas.height !== Math.ceil(H / 2)) { darkCanvas.width = Math.ceil(W / 2); darkCanvas.height = Math.ceil(H / 2); }
  const d = darkCanvas.getContext('2d'), k = zoom / 2; // half resolution is plenty for soft light
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, darkCanvas.width, darkCanvas.height);
  d.fillStyle = 'rgba(3,2,10,0.95)'; d.fillRect(0, 0, darkCanvas.width, darkCanvas.height);
  d.globalCompositeOperation = 'destination-out';
  const light = (x, y, r, a) => {
    const sx = (x - camX) * k, sy = (y - camY) * k, sr = r * k;
    if (sx < -sr || sy < -sr || sx > darkCanvas.width + sr || sy > darkCanvas.height + sr) return;
    const g = d.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.55, `rgba(0,0,0,${a * 0.75})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g; d.beginPath(); d.arc(sx, sy, sr, 0, TAU); d.fill();
  };
  if (me.alive) {
    light(me.x, me.y, 110, 1);
    // torch: a cone where you aim
    const sx = (me.x - camX) * k, sy = (me.y - camY) * k, L = 360 * k;
    const g = d.createRadialGradient(sx, sy, 0, sx, sy, L);
    g.addColorStop(0, 'rgba(0,0,0,0.95)'); g.addColorStop(0.7, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g; d.beginPath(); d.moveTo(sx, sy); d.arc(sx, sy, L, me.aim - 0.42, me.aim + 0.42); d.closePath(); d.fill();
  }
  for (const r of remotes.values()) if (r.alive && r.pw !== 'gh') light(r.x, r.y, 34, 0.75);
  for (const p of projs.values()) light(p.x, p.y, p.type === 'meteor' ? 70 : 26, 0.8);
  for (const f of fires) light(f[0], f[1], 46, 0.9 * f[2]);
  for (const b of beams) { light(b.x2, b.y2, 40, 0.9); light((b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2, 60, 0.5); }
  for (const pt of terrain.portals) { light(pt.ax, pt.ay, 40, 0.7); light(pt.bx, pt.by, 40, 0.7); }
  for (const fl of flashes) light(fl.x, fl.y, fl.r, Math.min(1, fl.t * 2));
  ctx.drawImage(darkCanvas, 0, 0, W, H);
}
