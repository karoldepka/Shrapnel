// Shrapnel client – Drawing map objects: jump pads, portals, boulders, sentries, barrels, pickups, projectiles, crystals, crates and particles.
'use strict';

function padFx(x, y) {
  const v = volAt(x, y);
  thump(v * 0.4, 90, 260, 0.18); noise(v * 0.2, 0.2, 'bandpass', 700, 1800, 2); bell(v * 0.05, 330, 0.3, 0, METAL);
  for (let i = 0; i < 12; i++) particles.push({ type: 'spark', x: x + rand(-10, 10), y, vx: rand(-40, 40), vy: rand(-320, -120), life: 0.35, max: 0.35, size: 1.6, grav: 0.3, color: '#7dffb0' });
}
const PORTAL_COLS = ['168,110,255', '80,240,170', '255,170,60'];
function portalFx(x, y, ex, ey) {
  const v = Math.max(volAt(x, y), volAt(ex, ey));
  noise(v * 0.3, 0.35, 'bandpass', 400, 3000, 3); bell(v * 0.08, 622, 0.4, 0, GLASS); bell(v * 0.06, 932, 0.4, 0.08, GLASS);
  for (const [cx, cy, out] of [[x, y, -1], [ex, ey, 1]]) for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, d = out > 0 ? 4 : 22; particles.push({ type: 'spark', x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, vx: Math.cos(a) * 110 * out, vy: Math.sin(a) * 110 * out, life: 0.35, max: 0.35, size: 1.6, grav: 0, color: '#d9b8ff' }); }
}
// jump pads and portals live in the terrain (seeded on both sides)
function drawGadgets() {
  for (const pd of terrain.pads) {
    if (!terrain.solid(pd.x, pd.y + 5)) continue;
    ctx.fillStyle = '#3b434d'; ctx.fillRect(pd.x - 13, pd.y - 1, 26, 5);
    const glow = 0.55 + 0.45 * Math.sin(time * 5 + pd.x);
    ctx.fillStyle = `rgba(110,255,170,${0.5 + 0.4 * glow})`; ctx.fillRect(pd.x - 11, pd.y - 2.5, 22, 2);
    ctx.strokeStyle = `rgba(110,255,170,${0.35 * glow})`; ctx.lineWidth = 1.4;
    for (let k = 0; k < 3; k++) { const yy = pd.y - 8 - k * 6 - ((time * 18) % 6); ctx.beginPath(); ctx.moveTo(pd.x - 5, yy + 3); ctx.lineTo(pd.x, yy); ctx.lineTo(pd.x + 5, yy + 3); ctx.stroke(); }
  }
  terrain.portals.forEach((pt, i) => {
    const col = PORTAL_COLS[i % PORTAL_COLS.length];
    for (const [x, y] of [[pt.ax, pt.ay], [pt.bx, pt.by]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
      g.addColorStop(0, `rgba(${col},0.05)`); g.addColorStop(0.6, `rgba(${col},0.3)`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill();
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) { // swirling arcs
        const a = time * (2.2 + k * 0.7) + k * 2.1;
        ctx.strokeStyle = `rgba(${col},${0.85 - k * 0.2})`;
        ctx.beginPath(); ctx.ellipse(0, 0, 13 - k * 3, 16 - k * 3.5, 0, a, a + 3.6); ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(14,8,30,0.85)'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 7, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  });
}
// Name + what it does for the nearest pickup / map object within reach of you
function drawNearbyTip() {
  let best = null, bd = 95;
  const consider = (x, y, tip) => { const d = Math.hypot(x - me.x, y - me.y); if (d < bd && tip) { bd = d; best = [x, y, tip]; } };
  for (const a of powerups.values()) { const P = POWER_INFO[a.kind]; if (P) consider(a.x, a.y, [P.name, P.desc, P.col]); }
  for (const a of armors.values()) consider(a.x, a.y, THING_TIPS.armor);
  for (const c of crates.values()) if (c.landed) consider(c.x, c.y, THING_TIPS.crate);
  for (const b of barrels.values()) consider(b.x, b.y, THING_TIPS.barrel);
  for (const s of sentries.values()) consider(s.x, s.y - 6, THING_TIPS.sentry);
  for (const b of rollers.values()) consider(b.x, b.y, THING_TIPS.roller);
  for (const p of terrain.pads) consider(p.x, p.y, THING_TIPS.pad);
  for (const p of terrain.portals) { consider(p.ax, p.ay, THING_TIPS.portal); consider(p.bx, p.by, THING_TIPS.portal); }
  if (!best) return;
  const [x, y, [title, desc, col]] = best, a = Math.min(1, (95 - bd) / 30);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.textAlign = 'center';
  ctx.font = '7px system-ui, sans-serif';
  const w = Math.max(ctx.measureText(desc).width, 40) + 10, ty = y - 34;
  ctx.fillStyle = 'rgba(12,10,26,0.72)'; roundRect(x - w / 2, ty - 10, w, 21, 4); ctx.fill();
  ctx.font = 'bold 7px system-ui, sans-serif'; ctx.fillStyle = col; ctx.fillText(title, x, ty - 1);
  ctx.font = '7px system-ui, sans-serif'; ctx.fillStyle = '#e8e0f4'; ctx.fillText(desc, x, ty + 8);
  ctx.restore();
}
function drawRoller(b) {
  b.x += (b.tx - b.x) * 0.45; b.y += (b.ty - b.y) * 0.45;
  if (Math.hypot(b.tx - b.x, b.ty - b.y) > 60) { b.x = b.tx; b.y = b.ty; }
  let dr = b.trot - b.rot; if (Math.abs(dr) > 3) b.rot = b.trot; else b.rot += dr * 0.45;
  const fast = Math.abs(b.tx - b.x) > 1.5;
  if (fast && Math.random() < 0.3 && terrain.solid(b.x, b.y + b.r + 3)) particles.push({ type: 'smoke', x: b.x + rand(-4, 4), y: b.y + b.r, vx: rand(-20, 20), vy: rand(-20, -4), life: 0.5, max: 0.5, size: rand(2, 3.5), grav: 0, color: '160,140,115' });
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(1.5, 2, b.r, b.r * 0.95, 0, 0, TAU); ctx.fill();
  ctx.rotate(b.rot);
  // lumpy rock outline (fixed per boulder), shaded from the top-left
  ctx.beginPath();
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU, rr = b.r * (0.9 + 0.1 * Math.sin(b.id * 3.7 + k * 2.3)); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath();
  const g = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, 1, 0, 0, b.r);
  g.addColorStop(0, '#a49a8c'); g.addColorStop(1, '#5d564d');
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#3a352f'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.strokeStyle = 'rgba(40,35,30,0.55)'; ctx.lineWidth = 1; // cracks, so you can see it roll
  ctx.beginPath(); ctx.moveTo(-b.r * 0.5, -b.r * 0.1); ctx.lineTo(0, b.r * 0.15); ctx.lineTo(b.r * 0.35, -b.r * 0.4); ctx.moveTo(0, b.r * 0.15); ctx.lineTo(b.r * 0.1, b.r * 0.6); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.3, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawSentry(s) {
  let da = s.taim - s.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
  s.aim += da * Math.min(1, 0.25);
  ctx.save();
  ctx.translate(s.x, s.y);
  // tripod
  ctx.strokeStyle = '#2b3138'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(-8, 8); ctx.moveTo(0, -6); ctx.lineTo(8, 8); ctx.moveTo(0, -6); ctx.lineTo(0, 8); ctx.stroke();
  // head
  ctx.translate(0, -9);
  ctx.save();
  ctx.rotate(s.aim);
  if (Math.cos(s.aim) < 0) ctx.scale(1, -1);
  ctx.fillStyle = '#20252b'; ctx.fillRect(2, -1.6, 13, 3.2); // barrel
  ctx.fillStyle = '#59626e'; ctx.fillRect(-6, -5, 11, 10);
  ctx.fillStyle = '#3d444d'; ctx.fillRect(-6, 2, 11, 3);
  ctx.restore();
  const blink = s.target ? (s.locking ? Math.floor(time * 16) % 2 : 1) : Math.floor(time * 2) % 2;
  ctx.fillStyle = s.target ? (blink ? '#ff3b30' : '#5a1410') : blink ? '#ffcf4a' : '#5a4a10';
  ctx.beginPath(); ctx.arc(0, -2, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
  if (s.target) { // red aiming line
    const ex = s.x + Math.cos(s.aim) * 120, ey = s.y - 9 + Math.sin(s.aim) * 120;
    const g = ctx.createLinearGradient(s.x, s.y - 9, ex, ey);
    g.addColorStop(0, `rgba(255,50,40,${s.locking ? 0.6 : 0.3})`); g.addColorStop(1, 'rgba(255,50,40,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(s.x, s.y - 9); ctx.lineTo(ex, ey); ctx.stroke();
  }
  if (s.hp < 1) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(s.x - 10, s.y - 24, 20, 3);
    ctx.fillStyle = s.hp > 0.5 ? '#9be05a' : s.hp > 0.25 ? '#ffc94a' : '#ff5b4a'; ctx.fillRect(s.x - 10, s.y - 24, 20 * s.hp, 3);
  }
}
// King of the Hill's zone and Domination's control points: a glowing ring on the ground, a soft column of
// light, and (Domination) the point's letter with a capture ring in the colour of the team taking it
function drawZones() {
  const zs = hillZone ? [{ ...hillZone, hill: true }] : domPts;
  for (const z of zs) {
    const col = z.hill ? (z.contested ? '#ff6b5a' : z.holder ? (z.holder === myId ? me.color : (remotes.get(z.holder) || {}).color || '#ffd34a') : '#ffd34a')
      : z.owner >= 0 ? TEAM_COLORS[z.owner] : '#d8d2ea';
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + z.x);
    ctx.save();
    const g = ctx.createRadialGradient(z.x, z.y, z.r * 0.2, z.x, z.y, z.r);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, hexA(col, 0.16 + pulse * 0.08));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.fill();
    ctx.setLineDash([10, 8]); ctx.lineDashOffset = -time * 20;
    ctx.strokeStyle = hexA(col, 0.85); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    if (!z.hill && z.team >= 0 && z.amt > 0 && z.amt < 1) { // capture in progress
      ctx.strokeStyle = TEAM_COLORS[z.team]; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(z.x, z.y, z.r - 6, -Math.PI / 2, -Math.PI / 2 + TAU * z.amt); ctx.stroke();
    }
    ctx.textAlign = 'center'; ctx.font = 'bold 22px system-ui, sans-serif'; ctx.fillStyle = hexA(col, 0.9);
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 3;
    const label = z.hill ? (z.contested ? 'CONTESTED' : '♛') : z.name;
    ctx.strokeText(label, z.x, z.y - z.r * 0.55); ctx.fillText(label, z.x, z.y - z.r * 0.55);
    ctx.restore();
  }
}
const hexA = (c, a) => { if (c[0] !== '#') return c; const n = parseInt(c.slice(1, 7), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
// the leader's crown
function drawCrown(x, y) {
  const top = hasGems(gameMode) ? y - 40 : y - 32, bob = Math.sin(time * 3) * 1;
  ctx.save();
  ctx.translate(x, top + bob);
  ctx.fillStyle = '#ffcf3a'; ctx.strokeStyle = '#7a4a08'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-6, 3); ctx.lineTo(-6, -2); ctx.lineTo(-3, 1); ctx.lineTo(0, -4); ctx.lineTo(3, 1); ctx.lineTo(6, -2); ctx.lineTo(6, 3); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ff4a6b'; ctx.beginPath(); ctx.arc(0, 1, 1.1, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawBarrel(b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-6, -8, 13, 18);
  ctx.fillStyle = b.lit && Math.sin(time * 40) > 0 ? '#ffec80' : '#c4301f'; ctx.fillRect(-6.5, -9, 13, 18);
  ctx.fillStyle = '#8a1d12'; ctx.fillRect(-6.5, -4, 13, 1.6); ctx.fillRect(-6.5, 3, 13, 1.6);
  ctx.fillStyle = '#f0c040'; ctx.font = 'bold 7px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 0, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(-5, -8, 2, 16);
  ctx.restore();
  if (b.lit && Math.random() < 0.6) particles.push({ type: 'spark', x: b.x + rand(-3, 3), y: b.y - 9, vx: rand(-40, 40), vy: rand(-90, -30), life: 0.25, max: 0.25, size: 1.3, grav: 0.4, color: '#ffd27a' });
}
function announcePower(kind) {
  const P = POWER_INFO[kind];
  if (!P) return;
  showAnnounce(P.name + '!', P.col, 2.6, P.desc);
}
function drawArmor(a) {
  const bob = Math.sin(time * 3 + a.id) * 1.5;
  ctx.save();
  ctx.translate(a.x, a.y + bob);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
  g.addColorStop(0, 'rgba(120,170,255,0.45)'); g.addColorStop(1, 'rgba(120,170,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#1c2a44';
  ctx.beginPath(); ctx.moveTo(0, -8.5); ctx.lineTo(7.5, -5.5); ctx.lineTo(6, 3); ctx.lineTo(0, 8.5); ctx.lineTo(-6, 3); ctx.lineTo(-7.5, -5.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7fb0ff';
  ctx.beginPath(); ctx.moveTo(0, -6.5); ctx.lineTo(5.8, -4.3); ctx.lineTo(4.6, 2.2); ctx.lineTo(0, 6.5); ctx.lineTo(-4.6, 2.2); ctx.lineTo(-5.8, -4.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d8e8ff'; ctx.fillRect(-0.8, -5, 1.6, 9);
  ctx.fillRect(-3.5, -1.5, 7, 1.6);
  ctx.restore();
}
// sniper laser sight (yours, and others' faintly: it gives the target a fair warning)
function drawSight(x, y, aim, mine) {
  const dx = Math.cos(aim), dy = Math.sin(aim), range = WEAPONS[SNIPER].range;
  let ex = x + dx * range, ey = y + dy * range, hit = false;
  for (let t = R + 4; t <= range; t += 3) {
    const px = x + dx * t, py = y + dy * t;
    let blocked = terrain.solid(px, py);
    if (!blocked) for (const r of remotes.values()) if (r.alive && Math.hypot(r.x - px, r.y - py) < R + 1) { blocked = true; break; }
    if (!blocked && !mine && me.alive && Math.hypot(me.x - px, me.y - py) < R + 1) blocked = true;
    if (blocked) { ex = px; ey = py; hit = true; break; }
  }
  ctx.strokeStyle = mine ? 'rgba(255,40,40,0.45)' : 'rgba(255,40,40,0.18)'; ctx.lineWidth = mine ? 0.8 : 0.6;
  ctx.beginPath(); ctx.moveTo(x + dx * (R + 10), y + dy * (R + 10)); ctx.lineTo(ex, ey); ctx.stroke();
  if (hit) { ctx.fillStyle = mine ? 'rgba(255,60,60,0.95)' : 'rgba(255,60,60,0.6)'; ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, TAU); ctx.fill(); }
}

function drawProjectile(p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.type === 'meteor') {
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
    g.addColorStop(0, 'rgba(255,190,90,0.8)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.rotate(time * 3 + p.id);
    ctx.fillStyle = '#4a3a32'; ctx.beginPath();
    for (let k = 0; k < 7; k++) { const a = (k / 7) * TAU, rr = 6.5 * (0.85 + 0.15 * Math.sin(p.id + k * 2.1)); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8a3c'; ctx.beginPath(); ctx.arc(1.5, 1.5, 2.6, 0, TAU); ctx.fill();
  } else if (p.type === 'rocket') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = '#c8c8c0'; ctx.fillRect(-5, -2, 9, 4);
    ctx.fillStyle = '#d6402f'; ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(7, 0); ctx.lineTo(4, 2); ctx.fill();
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(-5, -1.5); ctx.lineTo(-9 - Math.random() * 3, 0); ctx.lineTo(-5, 1.5); ctx.fill();
  } else if (p.type === 'missile') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = '#eef2f5'; ctx.fillRect(-6, -2.2, 11, 4.4);
    ctx.fillStyle = '#2f80ed'; ctx.fillRect(-2, -2.2, 2, 4.4);
    ctx.fillStyle = '#2f80ed'; ctx.beginPath(); ctx.moveTo(5, -2.2); ctx.lineTo(8.5, 0); ctx.lineTo(5, 2.2); ctx.fill();
    ctx.fillStyle = '#556'; ctx.beginPath(); ctx.moveTo(-6, -2.2); ctx.lineTo(-8, -4.5); ctx.lineTo(-4, -2.2); ctx.moveTo(-6, 2.2); ctx.lineTo(-8, 4.5); ctx.lineTo(-4, 2.2); ctx.fill();
    ctx.fillStyle = '#9fdcff'; ctx.beginPath(); ctx.moveTo(-6, -1.5); ctx.lineTo(-10 - Math.random() * 4, 0); ctx.lineTo(-6, 1.5); ctx.fill();
  } else if (p.type === 'bullet') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = 'rgba(255,200,90,0.45)'; ctx.fillRect(-16, -0.6, 16, 1.2);
    ctx.fillStyle = '#fff1b0'; ctx.fillRect(-2.5, -0.9, 4, 1.8);
  } else if (p.type === 'slug') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-60, -0.5, 60, 1);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-4, -1, 6, 2);
  } else if (p.type === 'mine') {
    ctx.fillStyle = '#3d4248'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5f666e'; ctx.fillRect(-3, -3.5, 6, 1.5);
    ctx.fillStyle = p.flag === 2 ? (Math.sin(time * 9) > 0 ? '#ff3b2f' : '#5a1410') : '#7fdc6a';
    ctx.beginPath(); ctx.arc(0, -3.3, 1.1, 0, TAU); ctx.fill();
  } else if (p.type === 'sticky') {
    ctx.fillStyle = '#7ec850'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(160,255,120,0.6)'; ctx.beginPath(); ctx.arc(-1, -1, 1.4, 0, TAU); ctx.fill();
    ctx.fillStyle = Math.sin(time * (p.fuse >= 0 && p.fuse < 0.8 ? 40 : 14)) > 0 ? '#ff4a3a' : '#5a1410'; ctx.fillRect(-0.8, -0.8, 1.6, 1.6);
  } else if (p.type === 'bomb') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = '#4b5059'; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 2.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2e3238'; ctx.fillRect(-7.5, -2.6, 2.5, 5.2);
  } else if (p.type === 'drill') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = '#7d858f'; ctx.fillRect(-6, -2.2, 8, 4.4);
    ctx.fillStyle = '#e0b43a'; ctx.beginPath(); ctx.moveTo(2, -2.6); ctx.lineTo(8, 0); ctx.lineTo(2, 2.6); ctx.fill();
    ctx.strokeStyle = '#8a6a1a'; ctx.lineWidth = 0.7; const sh = (time * 40) % 2;
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(2.5 + k * 2 + sh, -2 + k * 0.6); ctx.lineTo(3.5 + k * 2 + sh, 2 - k * 0.6); ctx.stroke(); }
  } else if (p.type === 'axe') {
    if (p.flag === 1) { ctx.rotate(p.rot + Math.PI / 2); ctx.translate(-7.5, 10); } // bitten in blade first, the haft sticking out
    else if (p.flag === 2) ctx.translate(0, 2); // lying on the ground
    else { ctx.rotate((p.tvx >= 0 ? 1 : -1) * (time * 19 + p.id)); ctx.translate(-8, 3); } // end over end round the head
    drawAxeShape();
  } else if (p.type === 'boomerang') {
    ctx.rotate(time * 22);
    ctx.strokeStyle = '#c98a3a'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, 3); ctx.lineTo(0, -2); ctx.lineTo(6, 3); ctx.stroke();
  } else if (p.type === 'vortex') {
    if (p.flag) {
      const r = 10 + Math.sin(time * 12) * 2;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 3);
      g.addColorStop(0, 'rgba(10,0,20,1)'); g.addColorStop(0.35, 'rgba(60,20,110,0.8)'); g.addColorStop(1, 'rgba(140,90,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r * 3, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(200,160,255,0.7)'; ctx.lineWidth = 1.2;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(0, 0, r * (1 + k * 0.6), time * (6 - k) + k, time * (6 - k) + k + 2.2); ctx.stroke(); }
    } else {
      ctx.fillStyle = '#4a2d7a'; ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c79bff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, 2, time * 10, time * 10 + 4); ctx.stroke();
    }
  } else if (p.type === 'dynamite') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx) * 0.3);
    ctx.fillStyle = '#c8322a'; ctx.fillRect(-5, -2, 10, 4);
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(-2, -2, 1.2, 4); ctx.fillRect(1, -2, 1.2, 4);
    ctx.strokeStyle = '#ddd'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(4, -1); ctx.lineTo(6, -4); ctx.stroke();
    if (p.fuse >= 0) { ctx.font = 'bold 7px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(p.fuse), 0, -7); }
  } else if (p.type === 'mudball') {
    ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a6438'; ctx.beginPath(); ctx.arc(-1.2, -1.2, 1.6, 0, TAU); ctx.fill();
  } else if (p.type === 'ricochet') {
    ctx.fillStyle = 'rgba(182,255,106,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#eaffc8'; ctx.beginPath(); ctx.arc(0, 0, 2.2, 0, TAU); ctx.fill();
  } else if (p.type === 'hopper') {
    ctx.rotate(time * 8);
    ctx.fillStyle = '#e07a1f'; ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a2c08'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-3.8, 0); ctx.lineTo(3.8, 0); ctx.stroke();
  } else if (p.type === 'spike') {
    ctx.rotate(p.id * 1.3 + (p.flag ? 0 : time * 12));
    ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 1.2;
    for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 3.5, Math.sin(a) * 3.5); ctx.stroke(); }
  } else if (p.type === 'molotov') {
    ctx.rotate(time * 14 + p.id);
    ctx.fillStyle = 'rgba(90,140,60,0.95)'; ctx.fillRect(-3.5, -2.4, 6, 4.8); ctx.fillRect(2.5, -1.1, 2.5, 2.2);
    ctx.fillStyle = 'rgba(230,140,40,0.8)'; ctx.fillRect(-3, -0.3, 5, 2.2);
    ctx.fillStyle = Math.sin(time * 30) > 0 ? '#ffd24a' : '#ff6a2a';
    ctx.beginPath(); ctx.arc(5.5, 0, 1.8, 0, TAU); ctx.fill();
  } else if (p.type === 'napalm') {
    ctx.rotate(time * 9 + p.id);
    ctx.fillStyle = '#4f5a34'; ctx.fillRect(-5, -3, 10, 6);
    ctx.fillStyle = '#b8352a'; ctx.fillRect(-1, -3, 2, 6);
    ctx.fillStyle = Math.sin(time * 30) > 0 ? '#ffd24a' : '#ff6a2a';
    ctx.beginPath(); ctx.arc(6, 0, 1.8, 0, TAU); ctx.fill();
  } else if (p.type === 'mini') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = '#d8d4c8'; ctx.fillRect(-3.5, -1.3, 6, 2.6);
    ctx.fillStyle = '#e8b23a'; ctx.beginPath(); ctx.moveTo(2.5, -1.3); ctx.lineTo(4.5, 0); ctx.lineTo(2.5, 1.3); ctx.fill();
    ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.moveTo(-3.5, -1); ctx.lineTo(-6.5 - Math.random() * 2.5, 0); ctx.lineTo(-3.5, 1); ctx.fill();
  } else if (p.type === 'pellet') {
    ctx.rotate(Math.atan2(p.tvy, p.tvx));
    ctx.fillStyle = 'rgba(255,230,140,0.4)'; ctx.fillRect(-10, -0.6, 10, 1.2);
    ctx.fillStyle = '#fff3c4'; ctx.fillRect(-1.5, -1, 3, 2);
  } else {
    const big = p.type !== 'bomblet';
    ctx.fillStyle = p.type === 'grenade' ? '#3f6b35' : '#b8322a';
    ctx.beginPath(); ctx.arc(0, 0, big ? 3.5 : 2.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.8; ctx.stroke();
    if (big) {
      ctx.fillStyle = Math.sin(time * 30) > 0 ? '#ffec80' : '#ff7a3d';
      ctx.fillRect(-0.8, -5.5, 1.6, 1.6);
      if (p.fuse >= 0) {
        ctx.font = 'bold 7px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#fff'; ctx.fillText(Math.max(0, Math.ceil(p.fuse)), 0, -8);
      }
    }
  }
  ctx.restore();
}

const GEM_PAL = {
  1: { rgb: '90,235,255', light: '#e6feff', mid: '#38dcff', dark: '#0b6f99', deep: '#063e5c', line: '#011620' },
  3: { rgb: '255,90,245', light: '#fff0fe', mid: '#ff45ee', dark: '#a0128f', deep: '#5c0852', line: '#1c0019' },
};
function drawGem(g) {
  const P = GEM_PAL[g.v >= 3 ? 3 : 1];
  const s = g.v >= 3 ? 9.5 : 7;
  const pulse = 0.7 + 0.3 * Math.sin(time * 4 + g.id);
  ctx.save();
  ctx.translate(g.x, g.y);
  // additive glow, visible through rock and from far away
  ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 5);
  gl.addColorStop(0, `rgba(${P.rgb},${0.7 * pulse})`);
  gl.addColorStop(0.3, `rgba(${P.rgb},${0.25 * pulse})`);
  gl.addColorStop(1, `rgba(${P.rgb},0)`);
  ctx.fillStyle = gl;
  ctx.beginPath(); ctx.arc(0, 0, s * 5, 0, TAU); ctx.fill();
  if (g.spill) { // loot from a dead player: gold twinkles (no magnet: you have to touch it)
    ctx.fillStyle = `rgba(255,220,120,${0.6 + 0.4 * Math.sin(time * 9 + g.id)})`;
    for (let k = 0; k < 3; k++) { const a = time * 2.5 + g.id + (k * TAU) / 3, d = s * 1.8; ctx.fillRect(Math.cos(a) * d - 1, Math.sin(a) * d - 1, 2, 2); }
  }
  if (g.embedded) { // pulsing ring marks crystals still stuck in the rock
    const ph = (time * 0.9 + g.id * 0.37) % 1;
    ctx.strokeStyle = `rgba(${P.rgb},${0.9 * (1 - ph)})`; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, s * (1.4 + ph * 2.6), 0, TAU); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  if (g.chute) { // parachute: canopy with stripes and lines down to the crystal, swaying
    ctx.save();
    ctx.rotate(Math.sin(time * 1.7 + g.id) * 0.18);
    const cw = s * 2.2, cy = -s * 3.2;
    ctx.strokeStyle = 'rgba(230,225,215,0.8)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-cw, cy); ctx.lineTo(0, -s * 0.6); ctx.lineTo(cw, cy); ctx.moveTo(-cw * 0.35, cy - s * 0.4); ctx.lineTo(0, -s * 0.6); ctx.lineTo(cw * 0.35, cy - s * 0.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-cw, cy); ctx.quadraticCurveTo(0, cy - s * 2.6, cw, cy);
    for (let k = 3; k >= 0; k--) ctx.quadraticCurveTo(-cw + (k + 0.5) * cw / 2, cy - s * 0.35, -cw + k * cw / 2, cy);
    ctx.closePath();
    ctx.fillStyle = g.v >= 3 ? '#ff8cf7' : '#7ff7ff'; ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.moveTo(-cw * 0.2, cy - s * 0.15); ctx.quadraticCurveTo(0, cy - s * 2.55, cw * 0.2, cy - s * 0.15); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,15,40,0.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-cw, cy); ctx.quadraticCurveTo(0, cy - s * 2.6, cw, cy); ctx.stroke();
    ctx.restore();
  }
  ctx.translate(0, g.embedded ? 0 : Math.sin(time * 3 + g.id) * 1.2);
  // faceted crystal: shaded facets around an off-centre apex, with a hard dark outline. Small ones are a
  // tall rhombus; big ones a wide hexagonal cut with a flat table on top, so the two read apart by
  // shape alone (not only by colour)
  const big = g.v >= 3;
  const O = big
    ? [[-s * 0.5, -s * 0.8], [s * 0.5, -s * 0.8], [s, -s * 0.15], [0, s * 0.95], [-s, -s * 0.15]]
    : [[0, -s], [s * 0.75, -s * 0.05], [0, s], [-s * 0.75, -s * 0.05]];
  const SH = big ? [P.light, P.mid, P.deep, P.dark, P.light] : [P.mid, P.deep, P.dark, P.light];
  const M = big ? [-s * 0.1, -s * 0.3] : [-s * 0.12, -s * 0.22];
  const outline = () => { ctx.beginPath(); ctx.moveTo(O[0][0], O[0][1]); for (let i = 1; i < O.length; i++) ctx.lineTo(O[i][0], O[i][1]); ctx.closePath(); };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = P.line; ctx.lineWidth = 2.6;
  outline(); ctx.stroke();
  for (let i = 0; i < O.length; i++) {
    const p1 = O[i], p2 = O[(i + 1) % O.length];
    ctx.fillStyle = SH[i]; ctx.beginPath(); ctx.moveTo(M[0], M[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.closePath(); ctx.fill();
  }
  if (big) { // the table: a flat bright top facet and a girdle line
    ctx.fillStyle = P.light;
    ctx.beginPath(); ctx.moveTo(-s * 0.5, -s * 0.8); ctx.lineTo(s * 0.5, -s * 0.8); ctx.lineTo(s * 0.32, -s * 0.42); ctx.lineTo(-s * 0.32, -s * 0.42); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-s, -s * 0.15); ctx.lineTo(s, -s * 0.15); ctx.stroke();
  }
  // moving glint sweeping across the gem every couple of seconds
  const sweep = ((time * 0.55 + g.id * 0.13) % 1.6) - 0.3;
  if (sweep >= 0 && sweep <= 1) {
    ctx.save();
    outline(); ctx.clip();
    const gx = -s + sweep * 2 * s;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.moveTo(gx - s * 0.2, -s); ctx.lineTo(gx + s * 0.25, -s); ctx.lineTo(gx - s * 0.25, s); ctx.lineTo(gx - s * 0.7, s); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-s * 0.28, -s * 0.42, s * 0.13, 0, TAU); ctx.fill();
  // star twinkle
  const tw = Math.max(0, Math.sin(time * 2.3 + g.id * 1.7));
  if (tw > 0.5) {
    const k = ((tw - 0.5) / 0.5) * s * 1.6, cx = s * 0.35, cy = -s * 0.55;
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1.1;
    ctx.beginPath(); ctx.moveTo(cx - k, cy); ctx.lineTo(cx + k, cy); ctx.moveTo(cx, cy - k); ctx.lineTo(cx, cy + k); ctx.stroke();
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(cx - k * 0.4, cy - k * 0.4); ctx.lineTo(cx + k * 0.4, cy + k * 0.4); ctx.moveTo(cx + k * 0.4, cy - k * 0.4); ctx.lineTo(cx - k * 0.4, cy + k * 0.4); ctx.stroke();
  }
  ctx.restore();
}

function drawCrate(c) {
  ctx.save();
  ctx.translate(c.x, c.y);
  if (!c.landed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(-6, -5); ctx.lineTo(-11, -18); ctx.moveTo(6, -5); ctx.lineTo(11, -18); ctx.stroke();
    ctx.fillStyle = '#e8e2d0';
    ctx.beginPath(); ctx.arc(0, -18, 12, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#d6402f';
    ctx.beginPath(); ctx.arc(0, -18, 12, Math.PI * 1.33, Math.PI * 1.66); ctx.lineTo(0, -18); ctx.fill();
  }
  ctx.fillStyle = '#b07c42'; ctx.fillRect(-6, -6, 12, 12);
  ctx.strokeStyle = '#6e4a22'; ctx.lineWidth = 1; ctx.strokeRect(-5.5, -5.5, 11, 11);
  ctx.fillStyle = '#fff'; ctx.fillRect(-4, -1.5, 8, 3); ctx.fillRect(-1.5, -4, 3, 8);
  ctx.fillStyle = '#e03a3a'; ctx.fillRect(-3, -1, 6, 2); ctx.fillRect(-1, -3, 2, 6);
  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    const a = clamp(p.life / p.max, 0, 1);
    switch (p.type) {
      case 'smoke':
        ctx.fillStyle = `rgba(${p.color},${a * 0.45})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
        break;
      case 'flame': {
        const t = 1 - a, r = p.small ? 1.5 + t * 3 : 3 + t * 11;
        if (t < 0.75) {
          ctx.globalCompositeOperation = 'lighter';
          const c = t < 0.18 ? '255,240,190' : t < 0.42 ? '255,165,55' : '225,75,25';
          ctx.fillStyle = `rgba(${c},${(1 - t / 0.75) * 0.55})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.fillStyle = `rgba(60,55,50,${(1 - t) * 0.5})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, r * 1.1, 0, TAU); ctx.fill();
        }
        break;
      }
      case 'spark':
        ctx.strokeStyle = p.color; ctx.globalAlpha = a; ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02); ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      case 'debris': case 'drop':
        ctx.fillStyle = p.color; ctx.globalAlpha = Math.min(1, a * 2);
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        ctx.globalAlpha = 1;
        break;
      case 'flash': {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        g.addColorStop(0, `rgba(255,255,230,${a})`);
        g.addColorStop(0.4, `rgba(255,200,90,${a * 0.8})`);
        g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
        break;
      }
      case 'beam':
        ctx.lineCap = 'round';
        ctx.globalAlpha = a;
        ctx.strokeStyle = p.color; ctx.lineWidth = 1 + 4 * a;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2 * a + 0.3;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
        ctx.globalAlpha = 1;
        break;
      case 'ring':
        ctx.strokeStyle = `rgba(255,240,210,${a * 0.6})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - a) + 4, 0, TAU); ctx.stroke();
        break;
      case 'text':
        ctx.font = `bold ${p.big ? 13 : 9}px system-ui, sans-serif`; ctx.textAlign = 'center';
        ctx.globalAlpha = Math.min(1, a * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(p.text, p.x + 0.7, p.y + 0.7);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
        break;
    }
  }
}
