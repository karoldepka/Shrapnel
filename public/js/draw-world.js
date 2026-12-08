// Shrapnel client – Drawing the world backdrop: sky, mountains, water, and the ninja rope.
'use strict';

function drawSky() {
  const th = theme;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.sky[0]);
  g.addColorStop(0.45, th.sky[1]);
  g.addColorStop(0.8, th.sky[2]);
  g.addColorStop(1, th.sky[3]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  if (th.aurora) {
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(${k === 1 ? '140,255,200' : '90,220,170'},${0.08 + 0.04 * Math.sin(time * 0.7 + k)})`;
      ctx.lineWidth = 40 + k * 18;
      ctx.beginPath();
      for (let sx = -20; sx <= W + 20; sx += 20) {
        const yy = H * (0.16 + k * 0.05) + Math.sin(sx * 0.004 + time * 0.3 + k) * 30 + Math.sin(sx * 0.011 - time * 0.5) * 12;
        sx === -20 ? ctx.moveTo(sx, yy) : ctx.lineTo(sx, yy);
      }
      ctx.stroke();
    }
  }
  // stars
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 90 * th.stars; i++) {
    const sx = (hash2(i, 1, 5) * (W + 400) - cam.x * 0.05 * zoom) % (W + 400);
    const sy = hash2(i, 2, 5) * H * 0.45;
    ctx.globalAlpha = 0.3 + 0.5 * hash2(i, 3, 5) * (0.7 + 0.3 * Math.sin(time * 2 + i));
    ctx.fillRect((sx + W + 400) % (W + 400) - 200, sy, 1.5, 1.5);
  }
  ctx.globalAlpha = 1;
  // sun / moon
  if (th.sun) {
    const sunX = W * 0.72 - cam.x * 0.03 * zoom, sunY = H * th.sunY - cam.y * 0.04 * zoom;
    const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 160 * zoom);
    sg.addColorStop(0, `rgba(${th.sunGlow},0.9)`);
    sg.addColorStop(0.25, `rgba(${th.sunGlow},0.45)`);
    sg.addColorStop(1, `rgba(${th.sunGlow},0)`);
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 160 * zoom, sunY - 160 * zoom, 320 * zoom, 320 * zoom);
    ctx.fillStyle = `rgb(${th.sun.join(',')})`;
    ctx.beginPath(); ctx.arc(sunX, sunY, th.sunR * zoom, 0, TAU); ctx.fill();
  }
  // parallax mountains
  mountains(0.12, 0.5, th.mount[0], 1, 260);
  mountains(0.25, 0.62, th.mount[1], 2, 180);
}
function mountains(par, base, color, seed, scale) {
  const baseY = H * base - (cam.y - MH / 2) * par * zoom * 0.5;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let sx = 0; sx <= W + 8; sx += 8) {
    const wx = sx / zoom + cam.x * par;
    const h = fbm(wx / scale, seed * 10, seed * 31, 4);
    ctx.lineTo(sx, baseY - h * H * 0.35);
  }
  ctx.lineTo(W, H);
  ctx.fill();
}

function drawWater(vx0, vx1, vy1, front) {
  const base = C.WATER_Y;
  ctx.fillStyle = front ? theme.liquid[1] : theme.liquid[0];
  ctx.beginPath();
  ctx.moveTo(vx0, vy1 + 10);
  for (let x = Math.floor(vx0 / 6) * 6; x <= vx1 + 6; x += 6) {
    const y = base + (front ? 4 : 0) + Math.sin(x * 0.03 + time * (front ? 2.2 : 1.6)) * 2.5 + Math.sin(x * 0.011 - time * 1.3) * 2;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(vx1 + 6, vy1 + 10);
  ctx.fill();
  if (front) {
    ctx.strokeStyle = theme.liquid[2];
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(vx0 / 6) * 6; x <= vx1 + 6; x += 6) {
      const y = base + 4 + Math.sin(x * 0.03 + time * 2.2) * 2.5 + Math.sin(x * 0.011 - time * 1.3) * 2;
      x === Math.floor(vx0 / 6) * 6 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f) | 0, g = Math.min(255, ((n >> 8) & 255) * f) | 0, b = Math.min(255, (n & 255) * f) | 0;
  return `rgb(${r},${g},${b})`;
}

function drawRope(x, y, rope) {
  if (!rope) return;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pts = [];
  if (rope.state === 1 || rope.s === 1) pts.push([rope.hx, rope.hy]);
  else {
    const a = rope.anchors ? rope.anchors.flatMap((p) => [p.x, p.y]) : rope.a;
    for (let i = 0; i < a.length; i += 2) pts.push([a[i], a[i + 1]]);
  }
  if (!pts.length) return;
  for (const [w, c] of [[2.6, 'rgba(30,20,10,0.8)'], [1.3, '#e8d7a8']]) {
    ctx.strokeStyle = c; ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  // grappling hook
  const [hx, hy] = pts[0];
  const nx = pts.length > 1 ? pts[1][0] : x, ny = pts.length > 1 ? pts[1][1] : y;
  const ang = Math.atan2(hy - ny, hx - nx);
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  ctx.strokeStyle = '#cfd6de'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-3, 0); ctx.lineTo(1, 0);
  ctx.moveTo(1, 0); ctx.quadraticCurveTo(3, -3, 0, -4);
  ctx.moveTo(1, 0); ctx.quadraticCurveTo(3, 3, 0, 4);
  ctx.stroke();
  ctx.restore();
}
