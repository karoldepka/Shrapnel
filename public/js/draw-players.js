// Shrapnel client – Drawing players: weapons, ninjas, name tags, flags, shields and power-up auras.
'use strict';

// Viking throwing axe: wooden haft along +x, the bearded iron head at the far end with its edge toward -y
function drawAxeShape() {
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(-9, -1, 20, 2); // haft
  ctx.fillStyle = '#4a2e14'; ctx.fillRect(-9, -1.25, 4.5, 2.5); // leather grip
  ctx.fillStyle = '#8f98a3'; // head: socket round the haft, the blade sweeping up and back into a beard
  ctx.beginPath(); ctx.moveTo(6, 1.6); ctx.lineTo(6, -2); ctx.quadraticCurveTo(4.6, -5, 2.4, -8.2);
  ctx.quadraticCurveTo(8, -9.2, 12.4, -6.6); ctx.quadraticCurveTo(10.2, -3.4, 10.4, 1.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#eef2f6'; ctx.lineWidth = 0.9; // honed edge
  ctx.beginPath(); ctx.moveTo(2.8, -8.2); ctx.quadraticCurveTo(8, -9.1, 12.1, -6.7); ctx.stroke();
}

function drawWeapon(wi, aim, facing) {
  if (wi < 0) return; // nothing in hand (the raised scutum is drawn on its own)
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
  } else if (key === 'berserk') { // weapon-bar icon: a bear's face (in game it is worn as a mask, see drawBearMask)
    ctx.fillStyle = '#5a3a22';
    ctx.beginPath(); ctx.arc(4, -5, 2.3, 0, TAU); ctx.arc(12, -5, 2.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7a5232'; ctx.beginPath(); ctx.arc(8, 0, 5.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#b08458'; ctx.beginPath(); ctx.ellipse(8, 2.2, 2.8, 2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a1010'; ctx.beginPath(); ctx.ellipse(8, 1.2, 1.2, 0.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff2a1a'; ctx.fillRect(5.2, -2, 1.4, 1.2); ctx.fillRect(9.4, -2, 1.4, 1.2);
  } else if (key === 'scutum') { // a small curved scutum on a handle
    ctx.fillStyle = '#4a3a2a'; ctx.fillRect(0, -1, 6, 2);
    ctx.fillStyle = '#b3202a';
    ctx.beginPath(); ctx.arc(-3, 0, 14, -0.62, 0.62); ctx.arc(-3, 0, 10.5, 0.62, -0.62, true); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e2b54a'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = '#f0cf6a'; ctx.beginPath(); ctx.arc(11.6, 0, 1.9, 0, TAU); ctx.fill();
  } else if (key === 'lance') { // long wooden lance couched under the arm: grip, guard, two-tailed pennant, steel point
    ctx.translate(0, 2.5);
    const fl = Math.sin(time * 16) * 0.8, fl2 = Math.sin(time * 16 + 1.3) * 0.8;
    ctx.fillStyle = '#f4f4f4'; // white tail on top, red below, streaming back from near the point
    ctx.beginPath(); ctx.moveTo(18, -0.5); ctx.lineTo(18, -4.2); ctx.lineTo(9, -3.4 + fl); ctx.lineTo(12, -2.4 + fl * 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d42a2a';
    ctx.beginPath(); ctx.moveTo(18, -0.5); ctx.lineTo(18, -2.6); ctx.lineTo(8, -0.8 + fl2); ctx.lineTo(11.5, -0.6 + fl2 * 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.moveTo(-7, -1.1); ctx.lineTo(19, -0.6); ctx.lineTo(19, 0.6); ctx.lineTo(-7, 1.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a3a1a'; ctx.fillRect(-1, -1.4, 4, 2.8);
    ctx.fillStyle = '#d9b04a'; ctx.fillRect(3, -1.8, 1.2, 3.6);
    ctx.fillStyle = '#d8dde4'; ctx.beginPath(); ctx.moveTo(19, -1.1); ctx.lineTo(24.5, 0); ctx.lineTo(19, 1.1); ctx.closePath(); ctx.fill();
  } else if (key === 'axe') { // held by the end of the haft, blade up
    ctx.translate(4, 0);
    drawAxeShape();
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

// Winged hussar: two wooden frames rising from the back, lined with white feathers
function drawHussarWings(facing, vx) {
  const b = -facing; // the back side
  const lean = Math.max(-1, Math.min(1, (vx || 0) / 220)) * facing; // wings sweep back when running
  const flutter = Math.sin(time * 9) * 0.35;
  for (const [off, shadeF, feather] of [[2.2, 0.7, '#cfd2d8'], [0, 1, '#ffffff']]) { // far wing first, then near
    const x0 = b * (5 + off * 0.4), y0 = 3;
    const cx = b * (13 + off + lean * 3), cy = -8 - off;
    const x2 = b * (3.5 + off + lean * 4), y2 = -19 - off * 0.6 + flutter;
    const pt = (t) => [(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x2, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y2];
    // feathers: leaves pointing outward from the frame, longest in the middle
    ctx.fillStyle = feather; ctx.strokeStyle = 'rgba(70,70,90,0.55)'; ctx.lineWidth = 0.4;
    for (let k = 0; k < 9; k++) {
      const t = 0.12 + (k / 8) * 0.88, [px, py] = pt(t);
      let dx = px - b * 1, dy = py + 3; // away from a point inside the body
      const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const len = 4.2 + Math.sin(t * Math.PI) * 2.6;
      const wav = Math.sin(time * 10 + k * 0.8) * 0.08;
      const a = Math.atan2(dy, dx) + wav + b * 0.25;
      ctx.beginPath();
      ctx.ellipse(px + Math.cos(a) * len * 0.5, py + Math.sin(a) * len * 0.5, len * 0.55, 1.25, a, 0, TAU);
      ctx.fill(); ctx.stroke();
    }
    // the frame
    ctx.strokeStyle = shade('#7a4a22', shadeF); ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x2, y2); ctx.stroke();
    ctx.fillStyle = '#e8c15a';
    for (const t of [0.3, 0.65]) { const [px, py] = pt(t); ctx.beginPath(); ctx.arc(px, py, 0.6, 0, TAU); ctx.fill(); }
  }
}

// Hussar charge: the lance is couched level (tipped a little down) and dust flies off the heels
const LANCE_W = WEAPONS.findIndex((w) => w.key === 'lance');
const lanceAim = (dir) => (dir > 0 ? 0.06 : Math.PI - 0.06);
function lanceDust(x, y, dir) {
  if (Math.random() < 0.6) particles.push({ type: 'smoke', x: x - dir * 6 + rand(-2, 2), y: y + R - 1, vx: -dir * rand(30, 80), vy: rand(-40, -10), life: rand(0.3, 0.6), max: 0.6, size: rand(2, 3.5), grav: 0, color: '190,170,140' });
  if (Math.random() < 0.35) particles.push({ type: 'spark', x: x - dir * rand(8, 18), y: y + rand(-6, 6), vx: -dir * 260, vy: 0, life: 0.12, max: 0.12, size: 1, grav: 0, color: 'rgba(255,255,255,0.7)' });
}

// Roman centurion: a red cloak from the shoulders that streams out behind
function drawCenturionCape(facing, vx) {
  const b = -facing, s = Math.min(5, Math.abs(vx || 0) / 70);
  const w1 = Math.sin(time * 11) * 1.2, w2 = Math.sin(time * 11 + 1.6) * 1.4;
  ctx.fillStyle = '#a8202a';
  ctx.beginPath();
  ctx.moveTo(b * 1, -5.5);
  ctx.quadraticCurveTo(b * (10 + s), -5 + w1 - s * 0.6, b * (12.5 + s * 1.6), 4 + w2 - s);
  ctx.quadraticCurveTo(b * (10.5 + s), 9 + w1 * 0.5, b * (7 + s * 0.8), 10 - s * 0.4);
  ctx.lineTo(b * 2, 7);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#6e1218'; ctx.lineWidth = 0.6; ctx.stroke();
}

// Viking: fur over the shoulders and a round wooden shield slung on the back
function drawVikingBack(facing) {
  const b = -facing;
  ctx.fillStyle = '#6b4a2e';
  ctx.beginPath(); ctx.ellipse(b * 4.5, -3.5, 5, 3.6, b * 0.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#87603c';
  for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(b * (1.5 + k * 1.5), -6 + Math.abs(k - 2) * 0.8, 1.4, 0, TAU); ctx.fill(); }
  const sx = b * (R + 1.8), sy = -1.5, sr = 6;
  ctx.fillStyle = '#9a6a3a'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.clip();
  ctx.fillStyle = '#b83a2e'; // painted quarters
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, sr, 0, Math.PI / 2); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.arc(sx, sy, sr, Math.PI, Math.PI * 1.5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#5c5f66'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx, sy, sr - 0.4, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#c3c8cf'; ctx.beginPath(); ctx.arc(sx, sy, 1.6, 0, TAU); ctx.fill();
}

// Berserker: a bear's head worn as a mask, snout forward, the pelt hanging down the back.
// The wearer's eyes look out of it (and blink red while raging).
function drawBearMask(aim, facing) {
  const f = facing;
  // pelt down the back
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath(); ctx.moveTo(-f * 1, -9); ctx.quadraticCurveTo(-f * 10, -7, -f * 9.5, 1); ctx.quadraticCurveTo(-f * 8, 5, -f * 4.5, 4); ctx.lineTo(-f * 3, -2); ctx.closePath(); ctx.fill();
  // ears
  for (const ex of [-3.8, 1.6]) {
    ctx.fillStyle = '#5a3a22'; ctx.beginPath(); ctx.arc(f * ex, -9.2, 2.3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a3a'; ctx.beginPath(); ctx.arc(f * ex, -9.2, 1.1, 0, TAU); ctx.fill();
  }
  // skull and brow
  const g = ctx.createLinearGradient(0, -10, 0, -1);
  g.addColorStop(0, '#8a5e38'); g.addColorStop(1, '#5e3e24');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(0, -4.2, R + 0.9, 5.4, 0, Math.PI * 0.92, Math.PI * 2.08); ctx.closePath(); ctx.fill();
  // snout with a dark nose
  ctx.fillStyle = '#7a5232'; ctx.beginPath(); ctx.ellipse(f * 6.2, -2.6, 4.2, 2.5, f * 0.12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#b08458'; ctx.beginPath(); ctx.ellipse(f * 7.6, -2.2, 2.4, 1.4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a1010'; ctx.beginPath(); ctx.ellipse(f * 10, -3, 1.3, 1, 0, 0, TAU); ctx.fill();
  // fangs along the upper jaw
  ctx.fillStyle = '#f2ecdc';
  for (const tx of [4.2, 6.4, 8.4]) { ctx.beginPath(); ctx.moveTo(f * (tx - 0.7), -0.6); ctx.lineTo(f * tx, 1.3); ctx.lineTo(f * (tx + 0.7), -0.6); ctx.closePath(); ctx.fill(); }
  // fur texture
  ctx.strokeStyle = 'rgba(40,24,12,0.55)'; ctx.lineWidth = 0.4;
  for (const [x0, y0] of [[-4, -7], [-1.5, -8.2], [1.2, -8], [-5.6, -4.6], [3.4, -6.6]]) { ctx.beginPath(); ctx.moveTo(f * x0, y0); ctx.lineTo(f * (x0 - 0.8), y0 + 1.4); ctx.stroke(); }
  // eye holes with the wearer's eyes
  ctx.fillStyle = '#1e120a'; ctx.beginPath(); ctx.ellipse(f * 1.4, -4.4, 3.6, 1.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8dcc8'; ctx.fillRect(f * 1.4 - 2.8, -5.3, 2.3, 1.8); ctx.fillRect(f * 1.4 + 0.5, -5.3, 2.3, 1.8);
  const ex = Math.cos(aim) * 0.4, ey = Math.sin(aim) * 0.2;
  drawEyes(f * 1.4 - 2.4 + ex, f * 1.4 + 0.9 + ex, -5.1 + ey, 1.5, 1.4);
}

// a metal helmet dome over the top half of the head
function helmetDome(light, dark) {
  const hg = ctx.createLinearGradient(-R, -R - 2, R, -2);
  hg.addColorStop(0, light); hg.addColorStop(1, dark);
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(0, -2.6, R + 0.6, Math.PI, TAU); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(dark, 0.6); ctx.lineWidth = 0.6; ctx.stroke();
}
// face under a helmet, with eyes looking at the aim
function helmetFace(aim, facing) {
  ctx.fillStyle = '#f2cfa5';
  ctx.beginPath(); ctx.ellipse(facing * 1.5, -0.6, 5, 3, 0, 0, TAU); ctx.fill();
}
function helmetEyes(aim, facing) {
  const ex = Math.cos(aim) * 1.1, ey = Math.sin(aim) * 0.6;
  drawEyes(facing * 1.5 - 3 + ex, facing * 1.5 + 1.3 + ex, -1.6 + ey, 1.5, 1.6);
}
// Berserker: the eyes blink red while raging (2), and glow steady red while the bonus is kept (1)
let rageEyes = 0, hideEyes = false; // hideEyes: the face's own eyes are under the bear mask
function drawEyes(x1, x2, y, w, h) {
  if (hideEyes) return;
  const red = rageEyes === 2 ? Math.floor(time * 7) % 2 === 0 : rageEyes === 1;
  if (red) {
    ctx.fillStyle = 'rgba(255,40,30,0.45)';
    ctx.beginPath(); ctx.arc(x1 + w / 2, y + h / 2, 2.4, 0, TAU); ctx.arc(x2 + w / 2, y + h / 2, 2.4, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = red ? '#ff2a1a' : '#111';
  ctx.fillRect(x1, y, w, h);
  ctx.fillRect(x2, y, w, h);
}

// skin: 0 = ninja, 1 = winged hussar, 2 = roman centurion, 3 = viking
const SKIN_FEET = ['#1b1b22', '#e0b030', '#8a5a2b', '#5a3c24'];
function drawNinja(x, y, color, aim, facing, weapon, charge, walkPhase, vx, skin, rage) {
  ctx.save();
  ctx.translate(x, y);
  rageEyes = rage | 0;
  const berserkHeld = weapon === BERSERK_W, bear = berserkHeld || rage === 2;
  hideEyes = bear;
  if (rage === 2) { // a pulsing red haze around a raging berserker
    const g = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 2.4);
    g.addColorStop(0, `rgba(255,40,30,${0.25 + 0.15 * Math.sin(time * 9)})`); g.addColorStop(1, 'rgba(255,40,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 2.4, 0, TAU); ctx.fill();
  }
  skin = skin | 0;
  if (skin === 1) drawHussarWings(facing, vx);
  else if (skin === 2) drawCenturionCape(facing, vx);
  else if (skin === 3) drawVikingBack(facing);
  else {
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
  }
  // jetpack on the back
  ctx.fillStyle = '#5d6270';
  ctx.fillRect(-facing * (R + 0.5) - 2.5, -4, 5, 9);
  ctx.fillStyle = '#3a3e49';
  ctx.fillRect(-facing * (R + 0.5) - 1.8, 5, 3.6, 2);
  ctx.fillStyle = '#c94b3a';
  ctx.fillRect(-facing * (R + 0.5) - 2.5, -3, 5, 1.5);
  // feet (hussars wear yellow boots, centurions sandals, vikings leather boots)
  const step = Math.sin(walkPhase) * 2;
  ctx.fillStyle = SKIN_FEET[skin] || SKIN_FEET[0];
  ctx.beginPath(); ctx.ellipse(-3 + step, R - 0.5, 2.6, 1.6, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3 - step, R - 0.5, 2.6, 1.6, 0, 0, TAU); ctx.fill();
  // body
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(0, 0, R + 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = shade(color, 0.55); ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(-2, -3, 2.5, 0, TAU); ctx.fill();
  if (skin === 1) {
    // gold sash across the coat
    ctx.strokeStyle = '#e8c15a'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-R + 1, 4); ctx.lineTo(R - 1, 4); ctx.stroke();
    helmetFace(aim, facing);
    // steel helmet: dome, neck guard, rim and spike
    helmetDome('#eef2f6', '#7d8794');
    ctx.fillStyle = '#9aa4b0';
    ctx.beginPath(); ctx.moveTo(-facing * (R + 0.4), -3); ctx.lineTo(-facing * (R + 2.2), 1.5); ctx.lineTo(-facing * (R - 1.5), 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c15a'; ctx.fillRect(-R - 0.6, -3.4, (R + 0.6) * 2, 1.2);
    ctx.fillStyle = '#c8ced6';
    ctx.beginPath(); ctx.moveTo(-1, -R - 2.4); ctx.lineTo(0, -R - 5.5); ctx.lineTo(1, -R - 2.4); ctx.closePath(); ctx.fill();
    helmetEyes(aim, facing);
    // nose guard
    ctx.fillStyle = '#aab3be'; ctx.fillRect(facing * 1.5 - 0.5, -3.2, 1, 4.2);
    // a proper moustache
    ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 1; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(facing * 1.5 - 3.6, 1.2); ctx.quadraticCurveTo(facing * 1.5 - 1.5, 3, facing * 1.5, 1.6);
    ctx.quadraticCurveTo(facing * 1.5 + 1.5, 3, facing * 1.5 + 3.6, 1.2);
    ctx.stroke();
  } else if (skin === 2) {
    // segmented armour bands over the tunic
    ctx.strokeStyle = '#d3d8de'; ctx.lineWidth = 1.1;
    for (const yy of [2.6, 4.9]) { const hw = Math.sqrt(Math.max(0, (R + 0.2) ** 2 - yy * yy)); ctx.beginPath(); ctx.moveTo(-hw, yy); ctx.lineTo(hw, yy); ctx.stroke(); }
    ctx.fillStyle = '#e8c15a'; ctx.fillRect(-1, 2.1, 2, 1); // buckle
    helmetFace(aim, facing);
    // crest: a red brush across the top
    const fl = Math.sin(time * 9) * 0.3;
    ctx.fillStyle = '#c4222c';
    ctx.beginPath(); ctx.ellipse(0, -R - 1.6, 6.2, 4 + fl, 0, Math.PI, TAU); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7e1018'; ctx.lineWidth = 0.4;
    for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 1.6, -R - 1.8); ctx.lineTo(k * 2.4, -R - 4.6 - fl + Math.abs(k) * 0.9); ctx.stroke(); }
    // brass helmet with a brow ridge and neck flare
    helmetDome('#f6dc8a', '#9c7428');
    ctx.fillStyle = '#b88d36';
    ctx.beginPath(); ctx.moveTo(-facing * (R + 0.2), -3.4); ctx.lineTo(-facing * (R + 2.6), -0.6); ctx.lineTo(-facing * (R - 1), -1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9b04a'; ctx.fillRect(-R - 0.6, -3.6, (R + 0.6) * 2, 1.1);
    ctx.fillStyle = '#7a5a20'; ctx.fillRect(-R - 0.3, -2.6, (R + 0.3) * 2, 0.4);
    helmetEyes(aim, facing);
    // cheek guard on the near side, and a stern brow
    ctx.fillStyle = '#c9a048';
    ctx.beginPath(); ctx.moveTo(facing * 4.2, -2.6); ctx.lineTo(facing * 6.4, -2.6); ctx.lineTo(facing * 6, 2); ctx.lineTo(facing * 4.6, 2.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 0.6;
    ctx.beginPath(); ctx.moveTo(facing * 1.5 - 3.2, -2.3); ctx.lineTo(facing * 1.5 + 3, -2.3); ctx.stroke();
  } else if (skin === 3) {
    // belt
    ctx.fillStyle = '#4a3020'; ctx.fillRect(-R, 3.4, R * 2, 1.4);
    ctx.fillStyle = '#c9a048'; ctx.fillRect(-0.8, 3.3, 1.6, 1.6);
    helmetFace(aim, facing);
    // horns curving up and out from both sides of the helmet
    for (const sgn of [-1, 1]) {
      ctx.fillStyle = '#efe6cf'; ctx.strokeStyle = '#a89a78'; ctx.lineWidth = 0.4;
      ctx.beginPath();
      ctx.moveTo(sgn * (R - 1.5), -6.2);
      ctx.quadraticCurveTo(sgn * (R + 3.5), -6.5, sgn * (R + 4), -12.5);
      ctx.quadraticCurveTo(sgn * (R + 1.5), -8.4, sgn * (R - 1.2), -3.6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // iron helmet with bronze bands
    helmetDome('#b9c0c8', '#4f565e');
    ctx.fillStyle = '#b8873a'; ctx.fillRect(-R - 0.6, -3.5, (R + 0.6) * 2, 1.2);
    ctx.fillRect(-0.6, -R - 3, 1.2, R - 0.5);
    helmetEyes(aim, facing);
    // big braided beard
    const f = facing, bx = f * 1.5;
    ctx.fillStyle = '#d27a2a';
    ctx.beginPath();
    ctx.moveTo(bx - 4.6, -0.2); ctx.quadraticCurveTo(bx - 5, 4.5, bx - 1, 6);
    ctx.lineTo(bx + f * 0.6, 9.5); ctx.lineTo(bx + 1.6, 6);
    ctx.quadraticCurveTo(bx + 5.2, 4.5, bx + 4.6, -0.2);
    ctx.quadraticCurveTo(bx, 2.2, bx - 4.6, -0.2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8c15a'; ctx.fillRect(bx + f * 0.6 - 0.9, 7, 1.8, 0.9); // bead on the braid
    ctx.strokeStyle = '#a85a1a'; ctx.lineWidth = 1; ctx.lineCap = 'round'; // moustache
    ctx.beginPath(); ctx.moveTo(bx - 3.4, 1.4); ctx.quadraticCurveTo(bx, -0.2, bx + 3.4, 1.4); ctx.stroke();
    // nose guard
    ctx.fillStyle = '#7d858e'; ctx.fillRect(f * 1.5 - 0.5, -3.2, 1, 3.8);
  } else {
    // headband
    ctx.fillStyle = '#1b1b22';
    ctx.fillRect(-R, -5.5, R * 2, 2.2);
    // eye slit + eyes looking at aim
    ctx.fillStyle = '#f2cfa5';
    ctx.beginPath(); ctx.ellipse(facing * 1.5, -1.2, 5.2, 2.2, 0, 0, TAU); ctx.fill();
    const ex = Math.cos(aim) * 1.1, ey = Math.sin(aim) * 0.8;
    drawEyes(facing * 1.5 - 3 + ex, facing * 1.5 + 1.2 + ex, -2 + ey, 1.6, 1.8);
  }
  // Berserker: the bear mask is worn while it is selected and all through the rage; nothing in hand
  hideEyes = false;
  if (bear) drawBearMask(aim, facing);
  if (!berserkHeld) drawWeapon(weapon, aim, facing);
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
// Centurion Shield: a tall curved scutum held out on the aim side, over the same arc the deflector covers.
// Red with a brass rim, a brass boss in the middle and gold thunderbolt wings; it flashes as energy runs out.
function drawScutum(x, y, aim, energy) {
  const w = WEAPONS[DEFLECT_W], a = w.arc * 0.95, r0 = w.radius - 4.5, r1 = w.radius;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(aim);
  if (energy < 0.2) ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(time * 18));
  const g = ctx.createLinearGradient(0, -r1, 0, r1);
  g.addColorStop(0, '#8e1820'); g.addColorStop(0.5, '#d0303a'); g.addColorStop(1, '#8e1820');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r1, -a, a); ctx.arc(0, 0, r0, a, -a, true); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e2b54a'; ctx.lineWidth = 1.1; ctx.stroke();
  const rm = (r0 + r1) / 2;
  // gold wings and thunderbolts on both halves
  ctx.strokeStyle = '#f0cf6a'; ctx.lineWidth = 0.7;
  for (const sg of [-1, 1]) {
    ctx.beginPath(); ctx.arc(0, 0, rm + 1.2, sg * 0.22, sg * 0.75, sg < 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, rm - 1.2, sg * 0.22, sg * 0.6, sg < 0); ctx.stroke();
    const za = sg * 0.45; // zig-zag bolt
    ctx.beginPath();
    ctx.moveTo(Math.cos(za - sg * 0.1) * (r0 + 0.8), Math.sin(za - sg * 0.1) * (r0 + 0.8));
    ctx.lineTo(Math.cos(za + sg * 0.05) * rm, Math.sin(za + sg * 0.05) * rm);
    ctx.lineTo(Math.cos(za) * rm, Math.sin(za) * rm);
    ctx.lineTo(Math.cos(za + sg * 0.12) * (r1 - 0.8), Math.sin(za + sg * 0.12) * (r1 - 0.8));
    ctx.stroke();
  }
  // brass boss (umbo) bulging out of the middle
  ctx.fillStyle = '#c99a3a'; ctx.beginPath(); ctx.ellipse(rm + 0.6, 0, 3.4, 3.8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f6dc8a'; ctx.beginPath(); ctx.ellipse(rm + 1.2, -0.8, 1.5, 1.7, 0, 0, TAU); ctx.fill();
  ctx.restore();
}
const BERSERK_W = WEAPONS.findIndex((w) => w.key === 'berserk');
const holdingScutum = (wi) => WEAPONS[wi] && WEAPONS[wi].key === 'scutum';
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
