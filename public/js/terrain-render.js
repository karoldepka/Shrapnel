// Shrapnel client – Terrain rendering: vector chunks cached on canvases, textures, moving platforms and the minimap.
'use strict';

// The terrain is a density field; its 0.5 contour is drawn as cached Path2D shapes per 256 px chunk,
// filled with a pre-generated texture pattern and outlined. Carving only rebuilds the touched chunks.
function px32(r, g, b) { return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; }
const CH = 256, CELL = 4, CPC = CH / CELL;
let texCanvas = null, texPix = null, texPattern = null;
let chunks = [], ncx = 0, ncy = 0;
let mmCanvas = null, mmDirty = true, mmLast = -1;
const SEG = new Float64Array(8);

function buildTerrain(seed, style, carves, opts) {
  theme = THEMES[(STYLES[style] || STYLES[0]).key];
  terrain = new Terrain(seed, style, opts);
  MW = C.MAP_W; MH = C.MAP_H; mmCanvas = null; mmDirty = true; // (the map size comes with the map)
  texCanvas = document.createElement('canvas');
  texCanvas.width = MW; texCanvas.height = MH;
  const tctx = texCanvas.getContext('2d');
  const img = tctx.createImageData(MW, MH);
  texPix = new Uint32Array(img.data.buffer);
  const s = seed % 1000003, th = theme;
  const sol = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) sol[y * MW + x] = terrain.value(x + 0.5, y + 0.5) >= 0.5 ? 1 : 0;
  const nw = terrain.nw, mat = terrain.mat;
  for (let x = 0; x < MW; x++) {
    let run = 0;
    for (let y = 0; y < MH; y++) {
      const i = y * MW + x;
      if (!sol[i]) { run = 0; continue; }
      run++;
      // every map pixel gets its own grain (crisp, pixel-art style texels)
      const n = hash2(x, y, 31), n2 = hash2(x >> 1, y >> 1, 57);
      let r, g, b;
      const m = mat[Math.min(terrain.nh - 1, Math.round(y / CELL)) * nw + Math.min(nw - 1, Math.round(x / CELL))];
      if (m === 2) { // steel: riveted plates with bevelled edges and a diagonal sheen
        const px = x % 16, py = y % 16, sheen = ((x + y) % 64) / 64;
        const base = 128 + sheen * 30 + n * 8;
        r = base * 0.92; g = base * 0.97; b = base * 1.08;
        if (px === 0 || py === 0) { r *= 0.45; g *= 0.45; b *= 0.5; }
        else if (px === 1 || py === 1) { r *= 1.25; g *= 1.25; b *= 1.22; }
        else if (px === 15 || py === 15) { r *= 0.72; g *= 0.72; b *= 0.75; }
        if ((px === 3 || px === 12) && (py === 3 || py === 12)) { r = 210; g = 216; b = 226; }
        else if ((px === 4 || px === 13) && (py === 4 || py === 13)) { r = 60; g = 64; b = 72; }
      } else if (m === 3) { // boulder: speckled granite with soft facets and a lit top
        const fa = valueNoise(x / 7, y / 7, s + 401), fb = valueNoise(x / 19, y / 19, s + 402);
        const v = 92 + fa * 34 + fb * 30 + n * 16 - n2 * 8 + (run <= 2 ? 34 : run <= 4 ? 14 : 0);
        r = v * 1.04; g = v * 0.98; b = v * 0.93;
        const fl = hash2(x, y, s + 403);
        if (fl > 0.93) { r *= 0.45; g *= 0.45; b *= 0.48; } else if (fl < 0.05) { r = r * 0.5 + 115; g = g * 0.5 + 112; b = b * 0.5 + 108; }
        if (Math.abs(valueNoise(x / 15, y / 15, s + 404) - 0.5) < 0.015) { r *= 0.6; g *= 0.6; b *= 0.6; }
      } else if (m === 1) { // stone: uneven bricks with mortar and bevels
        const row = Math.floor(y / 7), bw = 9 + Math.floor(hash2(row, 3, s) * 5);
        const off = Math.floor(hash2(row, 9, s) * bw), cx = Math.floor((x + off) / bw), bx = (x + off) % bw, by = y % 7;
        const tone = hash2(cx, row, s + 5);
        const v = 96 + tone * 46 + n * 14 - n2 * 6;
        r = v * (th.rock[0] / 160 + 0.45); g = v * (th.rock[1] / 160 + 0.45); b = v * (th.rock[2] / 160 + 0.5);
        if (bx === 0 || by === 0) { r *= 0.42; g *= 0.42; b *= 0.45; }
        else if (by === 1 || bx === 1) { r *= 1.18; g *= 1.18; b *= 1.18; }
        else if (by === 6) { r *= 0.8; g *= 0.8; b *= 0.82; }
      } else if (run <= 3) { r = th.top[0][0] + n * 30 - (y & 1) * 6; g = th.top[0][1] + n * 30; b = th.top[0][2] + n * 20; }
      else if (run <= 6) { r = th.top[1][0] + n * 22; g = th.top[1][1] + n * 24 - n2 * 10; b = th.top[1][2] + n * 14; }
      else if (run <= 9) { r = th.under[0] + n * 16; g = th.under[1] + n * 13; b = th.under[2] + n * 10; }
      else {
        const a = valueNoise(x / 70, y / 13, s + 7);
        const dark = Math.min(22, (run - 9) * 0.55); // shading just under surfaces only (no column stripes)
        r = th.rock[0] + a * th.rockVar[0] + n * 20 + n2 * 8 - dark;
        g = th.rock[1] + a * th.rockVar[1] + n * 15 + n2 * 6 - dark;
        b = th.rock[2] + a * th.rockVar[2] + n * 12 + n2 * 5 - dark * 0.8;
        // pebbles: little bevelled stones, one per 8x8 cell where the hash says so
        const pcx = x >> 3, pcy = y >> 3, ph = hash2(pcx, pcy, s + 13);
        if (ph > 0.72) {
          const ox = (pcx << 3) + 2 + Math.floor(hash2(pcx, pcy, s + 14) * 4), oy = (pcy << 3) + 2 + Math.floor(hash2(pcx, pcy, s + 15) * 4);
          const dx = x - ox, dy = y - oy, rr = 1.2 + (ph - 0.72) * 6;
          if (dx * dx + dy * dy <= rr * rr) {
            const lit = dx + dy < -0.5 ? 1.25 : dx + dy > 0.5 ? 0.78 : 1.05;
            r = (r * 0.7 + 50) * lit; g = (g * 0.7 + 46) * lit; b = (b * 0.7 + 42) * lit;
          }
        }
        // hairline cracks
        if (Math.abs(valueNoise(x / 23, y / 23, s + 333) - 0.5) < 0.012) { r *= 0.62; g *= 0.62; b *= 0.62; }
        if (hash2(x >> 2, y >> 2, s + 91) > th.speckRate) {
          const k = th.glowSpeck ? 1 : 0.8 + n * 0.3 - dark / 200;
          r = th.speck[0] * k; g = th.speck[1] * k; b = th.speck[2] * k;
        }
      }
      r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
      texPix[i] = px32(r | 0, g | 0, b | 0);
    }
  }
  // bleed colors one pixel into the air so anti-aliased edges never sample transparent texels
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const i = y * MW + x;
    if (sol[i]) continue;
    const c = (y + 1 < MH && sol[i + MW]) ? texPix[i + MW] : (y > 0 && sol[i - MW]) ? texPix[i - MW]
      : (x + 1 < MW && sol[i + 1]) ? texPix[i + 1] : (x > 0 && sol[i - 1]) ? texPix[i - 1] : 0;
    if (c) texPix[i] = c;
  }
  tctx.putImageData(img, 0, 0);
  texPattern = ctx.createPattern(texCanvas, 'no-repeat');
  const tr = th.top[0];
  theme.edgeTop = `rgba(${Math.min(255, tr[0] + 60)},${Math.min(255, tr[1] + 60)},${Math.min(255, tr[2] + 50)},0.55)`;
  ncx = Math.ceil(MW / CH); ncy = Math.ceil(MH / CH);
  chunks = [];
  for (let k = 0; k < ncx * ncy; k++) chunks.push({ dirty: true, fill: null, edge: null, top: null, under: null });
  for (const c of carves) { if (c[2] < 0) { terrain.fill(c[0], c[1], -c[2]); paintMud(c[0], c[1], -c[2], false); } else terrain.carve(c[0], c[1], c[2]); }
  if (carves.some((c) => c[2] < 0)) texPattern = ctx.createPattern(texCanvas, 'no-repeat');
  mmDirty = true; mmLast = -1;
}

function markDirty(x0, y0, x1, y1) {
  const cx0 = clamp(Math.floor((x0 - CELL) / CH), 0, ncx - 1), cx1 = clamp(Math.floor((x1 + CELL) / CH), 0, ncx - 1);
  const cy0 = clamp(Math.floor((y0 - CELL) / CH), 0, ncy - 1), cy1 = clamp(Math.floor((y1 + CELL) / CH), 0, ncy - 1);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) chunks[cy * ncx + cx].dirty = true;
  mmDirty = true;
}

function buildChunk(c, cx, cy) {
  const T = terrain, nw = T.nw, f = T.f;
  const fill = new Path2D(), edge = new Path2D(), top = new Path2D(), under = new Path2D();
  // fill covers one extra cell on each side so neighbouring chunks overlap (no anti-aliasing seams)
  const ci0 = Math.max(0, cx * CPC - 1), ci1 = Math.min(nw - 1, (cx + 1) * CPC + 1);
  const cj0 = Math.max(0, cy * CPC - 1), cj1 = Math.min(T.nh - 1, (cy + 1) * CPC + 1);
  const ei0 = cx * CPC, ei1 = (cx + 1) * CPC, ej0 = cy * CPC, ej1 = (cy + 1) * CPC;
  for (let j = cj0; j < cj1; j++) {
    let run = -1;
    for (let i = ci0; i <= ci1; i++) {
      let full = false, empty = true;
      if (i < ci1) {
        const k = j * nw + i;
        const a = f[k], b = f[k + 1], d = f[k + nw], e = f[k + nw + 1];
        full = a >= 0.5 && b >= 0.5 && d >= 0.5 && e >= 0.5;
        empty = a < 0.5 && b < 0.5 && d < 0.5 && e < 0.5;
      }
      if (full) { if (run < 0) run = i; continue; }
      if (run >= 0) { fill.rect(run * CELL, j * CELL, (i - run) * CELL, CELL); run = -1; }
      if (i === ci1 || empty) continue;
      for (const poly of T.cellPolys(i, j)) {
        fill.moveTo(poly[0][0], poly[0][1]);
        for (let q = 1; q < poly.length; q++) fill.lineTo(poly[q][0], poly[q][1]);
        fill.closePath();
      }
      if (i < ei0 || i >= ei1 || j < ej0 || j >= ej1) continue;
      const n = T.cellSegs(i, j, SEG);
      for (let q = 0; q < n; q++) {
        const x1 = SEG[q * 4], y1 = SEG[q * 4 + 1], x2 = SEG[q * 4 + 2], y2 = SEG[q * 4 + 3];
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
        edge.moveTo(x1, y1); edge.lineTo(x2, y2);
        // solid is on the right of the segment, so the outward normal is (dy, -dx)
        if (dx > 0.35 * len) { top.moveTo(x1, y1); top.lineTo(x2, y2); }
        else if (dx < -0.35 * len) { under.moveTo(x1, y1); under.lineTo(x2, y2); }
      }
    }
  }
  c.fill = fill; c.edge = edge; c.top = top; c.under = under; c.dirty = false;
}

function drawTerrain(x0, y0, x1, y1) {
  const cx0 = clamp(Math.floor(x0 / CH), 0, ncx - 1), cx1 = clamp(Math.floor(x1 / CH), 0, ncx - 1);
  const cy0 = clamp(Math.floor(y0 / CH), 0, ncy - 1), cy1 = clamp(Math.floor(y1 / CH), 0, ncy - 1);
  const vis = [];
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const c = chunks[cy * ncx + cx];
    if (c.dirty) buildChunk(c, cx, cy);
    vis.push(c);
  }
  ctx.fillStyle = texPattern;
  for (const c of vis) ctx.fill(c.fill);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2.6;
  for (const c of vis) ctx.stroke(c.under);
  ctx.strokeStyle = 'rgba(10,6,4,0.55)'; ctx.lineWidth = 1.3;
  for (const c of vis) ctx.stroke(c.edge);
  ctx.strokeStyle = theme.edgeTop; ctx.lineWidth = 0.9;
  for (const c of vis) ctx.stroke(c.top);
}

// moving platforms: stepped locally (same collision rules as the server), nudged to the server's phase on each snapshot
function updateMapClock(dt) {
  if (terrain && terrain.movers.length) terrain.stepMovers(dt);
}
function drawMovers() {
  for (const m of terrain.movers) {
    ctx.lineCap = 'round';
    if (m.type === 'swing') {
      for (const sx of [-1, 1]) {
        const ex = m.x + sx * (m.w - 3), ey = m.y - m.h;
        ctx.strokeStyle = 'rgba(30,20,10,0.85)'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(m.px, m.py); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#d9c79a'; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(m.px, m.py); ctx.lineTo(ex, ey); ctx.stroke();
      }
      ctx.fillStyle = '#5a626e'; ctx.beginPath(); ctx.arc(m.px, m.py, 3.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#c4ccd8'; ctx.beginPath(); ctx.arc(m.px - 0.8, m.py - 0.8, 1.3, 0, TAU); ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.moveTo(m.x0, m.y0); ctx.lineTo(m.x1, m.y1); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (m.bunker) { // dark cabin behind the walls, so the bunker reads as a room you can get into
      ctx.fillStyle = 'rgba(18,22,30,0.7)'; ctx.fillRect(m.x - 41, m.y - 16, 82, 30);
      ctx.fillStyle = 'rgba(255,200,80,0.25)'; ctx.fillRect(m.x - 2, m.y - 15, 4, 3); // cabin lamp
    }
    for (const p of m.parts) {
      const x = m.x + p[0] - p[2], y = m.y + p[1] - p[3], w = p[2] * 2, h = p[3] * 2;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x + 1.5, y + 2, w, h);
      ctx.fillStyle = '#8e98a6'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#d3dbe6'; ctx.fillRect(x, y, w, 1.5);
      ctx.fillStyle = '#4b535f'; ctx.fillRect(x, y + h - 1.5, w, 1.5);
      if (w > 20) {
        ctx.fillStyle = '#f0c040';
        for (let k = 4; k < w - 4; k += 8) ctx.fillRect(x + k, y + h * 0.45, 4, 1.2); // hazard stripes
        ctx.fillStyle = '#2d333b';
        ctx.fillRect(x + 2, y + 3, 1.4, 1.4); ctx.fillRect(x + w - 3.4, y + 3, 1.4, 1.4);
      }
    }
  }
}

function minimapCanvas() {
  if (!mmCanvas) { mmCanvas = document.createElement('canvas'); mmCanvas.width = Math.ceil(MW / 8); mmCanvas.height = Math.ceil(MH / 8); }
  if (mmDirty && time - mmLast > 0.4) {
    mmDirty = false; mmLast = time;
    const w = mmCanvas.width, h = mmCanvas.height, mctx = mmCanvas.getContext('2d');
    const img = mctx.createImageData(w, h), u = new Uint32Array(img.data.buffer);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const wx = x * 8 + 4, wy = y * 8 + 4;
      if (wx < MW && wy < MH && terrain.solid(wx, wy)) u[y * w + x] = texPix[wy * MW + wx] | 0xff000000;
    }
    mctx.putImageData(img, 0, 0);
  }
  return mmCanvas;
}

// Mud bomb: add soil, and give the new solid pixels a texture (the map texture only covered the original land)
function paintMud(x, y, r, refresh = true) {
  const x0 = Math.max(0, Math.floor(x - r - 4)), x1 = Math.min(MW - 1, Math.ceil(x + r + 4));
  const y0 = Math.max(0, Math.floor(y - r - 4)), y1 = Math.min(MH - 1, Math.ceil(y + r + 4));
  const th = theme;
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const i = py * MW + px;
    if (texPix[i] >>> 24 === 255 || Math.hypot(px - x, py - y) > r + 3) continue; // keep any texture that's already there
    const n = hash2(px, py, 77), n2 = hash2(px >> 2, py >> 2, 78);
    const rr = th.under[0] * 0.35 + 72 + n * 22 - n2 * 10, gg = th.under[1] * 0.35 + 50 + n * 16 - n2 * 8, bb = th.under[2] * 0.35 + 30 + n * 10 - n2 * 6; // wet brown, tinted by the map
    texPix[i] = px32(Math.max(0, Math.min(255, rr)) | 0, Math.max(0, Math.min(255, gg)) | 0, Math.max(0, Math.min(255, bb)) | 0);
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, img = new ImageData(w, h), out = new Uint32Array(img.data.buffer);
  for (let py = 0; py < h; py++) out.set(texPix.subarray((y0 + py) * MW + x0, (y0 + py) * MW + x0 + w), py * w);
  texCanvas.getContext('2d').putImageData(img, x0, y0);
  if (refresh) texPattern = ctx.createPattern(texCanvas, 'no-repeat');
}
function applyFill(x, y, r) {
  const rc = terrain.fill(x, y, r);
  paintMud(x, y, r);
  markDirty(rc[0], rc[1], rc[2], rc[3]);
}
function applyCarve(x, y, r, fx) {
  if (fx) {
    const n = Math.min(45, r * 1.3);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, d = Math.random() * r;
      const px = Math.round(x + Math.cos(a) * d), py = Math.round(y + Math.sin(a) * d);
      if (!terrain.solid(px, py) || py >= MH) continue;
      const c = texPix[py * MW + px];
      const sp = rand(60, 120 + r * 7);
      particles.push({ type: 'debris', x: px, y: py, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, life: rand(0.8, 1.8), max: 1.8, size: rand(1.2, 2.8), grav: 1, color: `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})` });
    }
  }
  const rc = terrain.carve(x, y, r);
  markDirty(rc[0], rc[1], rc[2], rc[3]);
}
