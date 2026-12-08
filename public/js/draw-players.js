// Shrapnel client – Drawing players: weapons, ninjas, name tags, flags, shields and power-up auras.
'use strict';

function drawWeapon(wi, aim, facing) {
  ctx.save();
  ctx.rotate(aim);
  if (Math.cos(aim) < 0) ctx.scale(1, -1);
  const key = WEAPONS[wi] ? WEAPONS[wi].key : 'bazooka';
  if (key === 'bazooka') {
    ctx.fillStyle = '#5d6b3a'; ctx.fillRect(-5, -2.5, 19, 5);
    ctx.fillStyle = '#3c4626'; ctx.fillRect(12, -3, 3, 6);
    ctx.fillStyle = '#2a2a2a'; ctx.fillRect(1, 2, 2, 3);
  } else if (key === 'missile') {
    ctx.fillStyle = '#4a5a6e'; ctx.fillRect(-5, -3, 18, 6);
    ctx.fillStyle = '#2f80ed'; ctx.fillRect(10, -3.5, 3, 7);
    ctx.fillStyle = '#9fdcff'; ctx.fillRect(2, -5, 4, 2);
  } else if (key === 'laser') {
    ctx.fillStyle = '#d8dde3'; ctx.fillRect(-3, -2.5, 12, 4.5);
    ctx.fillStyle = '#7a8591'; ctx.fillRect(-3, 1.5, 3, 3);
    ctx.fillStyle = '#39e6ff'; ctx.fillRect(9, -1.5, 4, 2.5);
    ctx.fillStyle = 'rgba(57,230,255,0.5)'; ctx.fillRect(1, -1.2, 6, 1.4);
  } else if (key === 'flame') {
    ctx.fillStyle = '#b8322a'; ctx.fillRect(-6, -1, 7, 5.5);
    ctx.fillStyle = '#7a1f19'; ctx.fillRect(-6, 3, 7, 1.2);
    ctx.fillStyle = '#6d747c'; ctx.fillRect(0, -2, 11, 3);
    ctx.fillStyle = '#3a3f45'; ctx.fillRect(10, -2.6, 3, 4.2);
    ctx.fillStyle = `rgba(90,170,255,${0.6 + Math.random() * 0.4})`; ctx.fillRect(13, -1, 1.6, 1.6); // pilot light
  } else if (key === 'mg') {
    ctx.fillStyle = '#3b3f45'; ctx.fillRect(-4, -2, 11, 4);
    ctx.fillStyle = '#5c636b'; ctx.fillRect(7, -1.2, 9, 1.8);
    ctx.fillStyle = '#2a2d31'; ctx.fillRect(14, -1.8, 2, 3);
    ctx.fillStyle = '#6b4423'; ctx.fillRect(-7, -1.5, 4, 3.5);
    ctx.fillStyle = '#b08a3a'; ctx.fillRect(1, 2, 3, 3.5);
  } else if (key === 'sniper') {
    ctx.fillStyle = '#5b4a3a'; ctx.fillRect(-7, -1.2, 8, 3.2);
    ctx.fillStyle = '#2e3238'; ctx.fillRect(0, -1.5, 9, 2.6);
    ctx.fillStyle = '#4a5058'; ctx.fillRect(8, -0.8, 11, 1.4);
    ctx.fillStyle = '#1d2024'; ctx.fillRect(1, -4.2, 7, 2.2);
    ctx.fillStyle = '#7fe0ff'; ctx.fillRect(7.2, -3.8, 1, 1.4);
  } else if (key === 'mine') {
    ctx.fillStyle = '#3d4248'; ctx.beginPath(); ctx.ellipse(8, 1, 6, 3.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff3b2f'; ctx.beginPath(); ctx.arc(8, -2.4, 1.2, 0, TAU); ctx.fill();
  } else if (key === 'sticky') {
    ctx.fillStyle = '#7ec850'; ctx.beginPath(); ctx.arc(9, 0, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff4a3a'; ctx.fillRect(8.2, -0.8, 1.6, 1.6);
  } else if (key === 'rail') {
    ctx.fillStyle = '#2b2f36'; ctx.fillRect(-6, -2.5, 22, 5);
    ctx.fillStyle = '#4fa3ff'; ctx.fillRect(-2, -1, 16, 2);
    ctx.fillStyle = '#1b1e22'; ctx.fillRect(-1, 2, 3, 3);
  } else if (key === 'airstrike') {
    ctx.fillStyle = '#4b5059'; ctx.fillRect(1, -3, 10, 6);
    ctx.fillStyle = '#ff3b2f'; ctx.fillRect(10, -3.5, 3, 3);
    ctx.strokeStyle = '#9aa3ad'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(12, -0.5); ctx.lineTo(14, -6); ctx.stroke();
  } else if (key === 'drill') {
    ctx.fillStyle = '#5d6470'; ctx.fillRect(-5, -2.5, 12, 5);
    ctx.fillStyle = '#e0b43a'; ctx.beginPath(); ctx.moveTo(7, -3); ctx.lineTo(15, 0); ctx.lineTo(7, 3); ctx.fill();
  } else if (key === 'boomerang') {
    ctx.strokeStyle = '#c98a3a'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(3, 4); ctx.lineTo(9, -3); ctx.lineTo(15, 4); ctx.stroke();
  } else if (key === 'vortex') {
    ctx.fillStyle = '#4a2d7a'; ctx.beginPath(); ctx.arc(9, 0, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#c79bff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(9, 0, 2.2, time * 6, time * 6 + 4); ctx.stroke();
  } else if (key === 'tesla') {
    ctx.fillStyle = '#6b4f2a'; ctx.fillRect(-4, -2, 9, 4);
    ctx.fillStyle = '#b87333'; for (let k = 0; k < 4; k++) ctx.fillRect(5 + k * 2.2, -2.5, 1.4, 5);
    ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.arc(15, 0, 1.8 + Math.random() * 0.6, 0, TAU); ctx.fill();
  } else if (key === 'teleport') {
    ctx.fillStyle = '#d8dde3'; ctx.fillRect(-2, -2.5, 11, 5);
    ctx.fillStyle = `hsl(${(time * 200) % 360},90%,65%)`; ctx.beginPath(); ctx.arc(12, 0, 3, 0, TAU); ctx.fill();
  } else if (key === 'dynamite') {
    ctx.fillStyle = '#c8322a'; ctx.fillRect(3, -2.5, 11, 5);
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(6, -2.5, 1.2, 5); ctx.fillRect(10, -2.5, 1.2, 5);
    ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(15.5, -3.5, 1.2 + Math.random() * 0.6, 0, TAU); ctx.fill();
  } else if (key === 'mudball') {
    ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.arc(9, 0, 4.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a6438'; ctx.beginPath(); ctx.arc(7.8, -1.2, 1.7, 0, TAU); ctx.fill();
  } else if (key === 'ricochet') {
    ctx.fillStyle = '#39424d'; ctx.fillRect(-3, -2, 13, 4);
    ctx.fillStyle = '#b6ff6a'; ctx.fillRect(10, -1.5, 3, 3);
    ctx.fillStyle = '#20262c'; ctx.fillRect(0, 2, 3, 3);
  } else if (key === 'hopper') {
    ctx.fillStyle = '#e07a1f'; ctx.beginPath(); ctx.arc(9, 0, 4, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a2c08'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(13, 0); ctx.stroke();
  } else if (key === 'bubble') { // emitter puck with a little bubble over it
    ctx.fillStyle = '#4a5468'; ctx.fillRect(2, -2, 7, 4);
    ctx.strokeStyle = 'rgba(140,220,255,0.95)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(11, 0, 4.5, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(140,220,255,0.3)'; ctx.fill();
  } else if (key === 'deflector') { // handle and a curved plate
    ctx.fillStyle = '#4a5468'; ctx.fillRect(0, -1.2, 9, 2.4);
    ctx.strokeStyle = '#ffd66b'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(4, 0, 9, -0.9, 0.9); ctx.stroke(); ctx.lineCap = 'butt';
  } else if (key === 'caltrops') {
    ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 1.3;
    for (const [cx, cy] of [[6, 1], [11, -1], [12, 3]]) for (let k = 0; k < 3; k++) { const a = (k * TAU) / 3 + cx; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 2.8, cy + Math.sin(a) * 2.8); ctx.stroke(); }
  } else if (key === 'molotov') {
    ctx.fillStyle = 'rgba(90,140,60,0.9)'; ctx.fillRect(4, -2.6, 7, 5.2); // bottle
    ctx.fillRect(11, -1.2, 3, 2.4);
    ctx.fillStyle = 'rgba(230,140,40,0.75)'; ctx.fillRect(4.6, -0.4, 5.8, 2.4); // fuel
    ctx.fillStyle = '#e8dcc0'; ctx.fillRect(13.5, -1, 2, 2); // rag
    ctx.fillStyle = Math.sin(time * 25) > 0 ? '#ffd24a' : '#ff7a2a';
    ctx.beginPath(); ctx.arc(16, -1.2 - Math.random(), 1.6, 0, TAU); ctx.fill();
  } else if (key === 'napalm') { // olive canister with a red band and a fuse
    ctx.fillStyle = '#4f5a34'; ctx.fillRect(2, -3.4, 11, 6.8);
    ctx.fillStyle = '#b8352a'; ctx.fillRect(6, -3.4, 2, 6.8);
    ctx.fillStyle = '#2b2f1e'; ctx.fillRect(13, -1.6, 2, 3.2);
    ctx.fillStyle = Math.sin(time * 25) > 0 ? '#ffd24a' : '#ff7a2a';
    ctx.beginPath(); ctx.arc(16, -0.5 - Math.random(), 1.5, 0, TAU); ctx.fill();
  } else if (key === 'rockets') {
    ctx.fillStyle = '#5d6b3a'; ctx.fillRect(-4, -3.5, 15, 7);
    ctx.fillStyle = '#2a2f1c';
    for (const yy of [-2.2, 0, 2.2]) { ctx.beginPath(); ctx.arc(11, yy, 1, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#e8b23a'; ctx.fillRect(-1, -3.5, 2, 7);
  } else if (key === 'shotgun') {
    ctx.fillStyle = '#6b4423'; ctx.fillRect(-4, -1.5, 7, 3.5);
    ctx.fillStyle = '#9aa3ad'; ctx.fillRect(3, -1.5, 12, 2);
    ctx.fillStyle = '#5a6168'; ctx.fillRect(3, 0.5, 8, 1.2);
  } else {
    ctx.fillStyle = key === 'grenade' ? '#3f6b35' : '#b8322a';
    ctx.beginPath(); ctx.arc(9, 0, 3.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#bbb'; ctx.fillRect(8, -5, 2, 2.5);
  }
  ctx.restore();
}

function drawNinja(x, y, color, aim, facing, weapon, charge, walkPhase, vx) {
  ctx.save();
  ctx.translate(x, y);
  // headband tails flutter behind
  const tail = -facing;
  ctx.strokeStyle = '#1b1b22'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  for (let k = 0; k < 2; k++) {
    const wob = Math.sin(time * 14 + k * 1.7) * 1.6;
    ctx.beginPath();
    ctx.moveTo(tail * 5, -4);
    ctx.quadraticCurveTo(tail * 9, -4 + k * 2 + wob, tail * (13 + Math.min(4, Math.abs(vx) / 60)), -2 + k * 3 - wob);
    ctx.stroke();
  }
  // jetpack on the back
  ctx.fillStyle = '#5d6270';
  ctx.fillRect(-facing * (R + 0.5) - 2.5, -4, 5, 9);
  ctx.fillStyle = '#3a3e49';
  ctx.fillRect(-facing * (R + 0.5) - 1.8, 5, 3.6, 2);
  ctx.fillStyle = '#c94b3a';
  ctx.fillRect(-facing * (R + 0.5) - 2.5, -3, 5, 1.5);
  // feet
  const step = Math.sin(walkPhase) * 2;
  ctx.fillStyle = '#1b1b22';
  ctx.beginPath(); ctx.ellipse(-3 + step, R - 0.5, 2.6, 1.6, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3 - step, R - 0.5, 2.6, 1.6, 0, 0, TAU); ctx.fill();
  // body
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(0, 0, R + 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = shade(color, 0.55); ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(-2, -3, 2.5, 0, TAU); ctx.fill();
  // headband
  ctx.fillStyle = '#1b1b22';
  ctx.fillRect(-R, -5.5, R * 2, 2.2);
  // eye slit + eyes looking at aim
  ctx.fillStyle = '#f2cfa5';
  ctx.beginPath(); ctx.ellipse(facing * 1.5, -1.2, 5.2, 2.2, 0, 0, TAU); ctx.fill();
  const ex = Math.cos(aim) * 1.1, ey = Math.sin(aim) * 0.8;
  ctx.fillStyle = '#111';
  ctx.fillRect(facing * 1.5 - 3 + ex, -2 + ey, 1.6, 1.8);
  ctx.fillRect(facing * 1.5 + 1.2 + ex, -2 + ey, 1.6, 1.8);
  drawWeapon(weapon, aim, facing);
  // charge meter
  if (charge > 0) {
    const n = Math.ceil(charge * 10);
    for (let i = 0; i < n; i++) {
      const d = 14 + i * 4.5;
      ctx.fillStyle = `hsl(${50 - i * 5},100%,${60 - i * 2}%)`;
      ctx.beginPath(); ctx.arc(Math.cos(aim) * d, Math.sin(aim) * d, 1.2 + i * 0.25, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// name, health (+ armor) bar, and in Harvester how many crystals they carry
function drawTag(x, y, name, color, hp, armor, gemsN, maxHp = 100) {
  ctx.font = 'bold 7px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const showGems = hasGems(gameMode);
  const top = showGems ? y - 28 : y - 20;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillText(name, x + 0.5, top + 0.5);
  ctx.fillStyle = color;
  ctx.fillText(name, x, top);
  if (showGems) {
    const txt = '◆ ' + (gemsN || 0);
    ctx.font = 'bold 8px system-ui, sans-serif';
    const w = ctx.measureText(txt).width + 6;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - w / 2, y - 25.5, w, 9);
    ctx.fillStyle = gemsN ? '#7ff7ff' : '#7d8a99'; ctx.fillText(txt, x, y - 18.5);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - 10, y - 16, 20, 3);
  const fr = Math.max(0, hp) / Math.max(1, maxHp);
  ctx.fillStyle = fr > 0.5 ? '#5fe07a' : fr > 0.25 ? '#ffc94a' : '#ff5b4a';
  ctx.fillRect(x - 10, y - 16, 20 * Math.min(1, fr), 3);
  if (armor > 0) { ctx.fillStyle = '#8fc0ff'; ctx.fillRect(x - 10, y - 13, (20 * armor) / 100, 1.5); }
}

function drawFlag(x, y, team, carried) {
  const c = TEAM_COLORS[team];
  ctx.save();
  ctx.translate(x, y);
  if (carried) { ctx.translate(-5, -4); ctx.scale(0.75, 0.75); }
  ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(0, -22); ctx.stroke();
  ctx.fillStyle = '#ffd24a'; ctx.beginPath(); ctx.arc(0, -22.5, 1.6, 0, TAU); ctx.fill();
  ctx.fillStyle = c;
  ctx.beginPath(); ctx.moveTo(0.8, -21);
  for (let k = 0; k <= 6; k++) { const fx = 0.8 + k * 2.4, w = Math.sin(time * 7 - k * 0.9) * 1.4 * (k / 6); ctx.lineTo(fx, -21 + w); }
  for (let k = 6; k >= 0; k--) { const fx = 0.8 + k * 2.4, w = Math.sin(time * 7 - k * 0.9) * 1.4 * (k / 6); ctx.lineTo(fx, -12 + w); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();
  ctx.restore();
}
function drawFlags() {
  for (const f of flags) { // home bases
    ctx.fillStyle = TEAM_COLORS[f.team];
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 3);
    ctx.beginPath(); ctx.ellipse(f.hx, f.hy + 7, 16, 4, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const f of flags) {
    if (f.carrier) {
      const p = posOf(f.carrier);
      if (p) drawFlag(p.x, p.y - 4, f.team, true);
      continue;
    }
    // glow so flags are easy to spot
    const g = ctx.createRadialGradient(f.x, f.y - 8, 0, f.x, f.y - 8, 30);
    g.addColorStop(0, f.team ? 'rgba(61,139,253,0.35)' : 'rgba(232,69,60,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y - 8, 30, 0, TAU); ctx.fill();
    drawFlag(f.x, f.y, f.team, false);
  }
}
// Bubble shield: a shimmering sphere; it flickers in its last second
function drawBubble(x, y, left) {
  const Rb = WEAPONS[BUBBLE_W].radius;
  if (left < 1 && Math.floor(time * 14) % 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x - 6, y - 7, 2, x, y, Rb);
  g.addColorStop(0, 'rgba(180,240,255,0.08)'); g.addColorStop(0.75, 'rgba(110,200,255,0.12)'); g.addColorStop(1, 'rgba(140,220,255,0.38)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, Rb, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(160,230,255,${0.55 + 0.2 * Math.sin(time * 7)})`; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(x, y, Rb, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, Rb - 4, -2.5, -1.7); ctx.stroke(); // highlight
  ctx.strokeStyle = 'rgba(160,230,255,0.25)'; ctx.lineWidth = 1;
  for (let k = 0; k < 3; k++) { const a = time * 1.3 + (k * TAU) / 3; ctx.beginPath(); ctx.ellipse(x, y, Rb, Math.abs(Math.cos(a)) * Rb, 0, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
// Deflector: a bright curved plate on the aim side
function drawDeflector(x, y, aim) {
  const w = WEAPONS[DEFLECT_W];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,200,80,0.25)'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(x, y, w.radius, aim - w.arc, aim + w.arc); ctx.stroke();
  ctx.strokeStyle = `rgba(255,230,140,${0.75 + 0.2 * Math.sin(time * 20)})`; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(x, y, w.radius, aim - w.arc, aim + w.arc); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x, y, w.radius - 2.5, aim - w.arc * 0.7, aim + w.arc * 0.7); ctx.stroke();
  ctx.restore();
}
function drawPowerAura(x, y, kind, vx) {
  if (kind === 'gh') return;
  const P = POWER_INFO[kind];
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const r = 16 + Math.sin(time * 10) * 2;
  const g = ctx.createRadialGradient(x, y, 4, x, y, r);
  g.addColorStop(0, `rgba(${P.rgb},0.45)`); g.addColorStop(1, `rgba(${P.rgb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.restore();
  if (kind === 'ha' && Math.abs(vx) > 60 && Math.random() < 0.5) particles.push({ type: 'spark', x: x - Math.sign(vx) * 6, y: y + rand(-5, 5), vx: -vx * 0.3, vy: 0, life: 0.2, max: 0.2, size: 1.5, grav: 0, color: '#ffd24a' });
  if (kind === 'od' && Math.random() < 0.15) particles.push({ type: 'spark', x: x + rand(-7, 7), y: y + rand(-7, 7), vx: 0, vy: -40, life: 0.3, max: 0.3, size: 1.4, grav: 0, color: '#ff6a4a' });
}
function drawPower(a) {
  const P = POWER_INFO[a.kind] || POWER_INFO.od, bob = Math.sin(time * 3 + a.id) * 2;
  ctx.save();
  ctx.translate(a.x, a.y + bob);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
  g.addColorStop(0, `rgba(${P.rgb},0.55)`); g.addColorStop(1, `rgba(${P.rgb},0)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.rotate(time * 1.5);
  ctx.strokeStyle = P.col; ctx.lineWidth = 1.6;
  ctx.beginPath(); for (let k = 0; k < 6; k++) { const an = (k * TAU) / 6; ctx.lineTo(Math.cos(an) * 9, Math.sin(an) * 9); } ctx.closePath(); ctx.stroke();
  ctx.rotate(-time * 1.5);
  ctx.fillStyle = '#16131f'; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.fill();
  ctx.fillStyle = P.col; ctx.font = 'bold 8px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(a.kind === 'od' ? '2×' : a.kind === 'ha' ? '»' : '◌', 0, 3);
  ctx.restore();
}
