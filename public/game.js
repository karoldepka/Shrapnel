// Shrapnel – browser client.
// Own player movement + ninja rope are simulated locally for responsiveness;
// the server owns projectiles, explosions, terrain destruction and damage.
(() => {
  'use strict';
  const { C, WEAPONS, STYLES, Terrain, Phys, hash2, fbm, valueNoise } = window.Shared;

  // Look of each map style (generation itself lives in shared.js).
  const THEMES = {
    meadow: {
      sky: ['#15163a', '#3d3470', '#c4677a', '#f0a56b'], stars: 0.8, sun: [255, 231, 176], sunGlow: '255,190,120', sunY: 0.62, sunR: 34,
      mount: ['#4a3a6e', '#2f2850'], top: [[120, 200, 70], [70, 150, 50]], under: [75, 60, 38],
      rock: [128, 86, 62], rockVar: [50, 32, 20], speck: [140, 135, 130], speckRate: 0.965,
      liquid: ['rgba(30,70,140,0.85)', 'rgba(52,110,190,0.55)', 'rgba(190,225,255,0.5)'], splash: '#9fd3ff',
    },
    caverns: {
      sky: ['#04060c', '#0a1220', '#101c2e', '#16283c'], stars: 0.25, sun: null,
      mount: ['#121a28', '#0b111b'], top: [[90, 175, 145], [55, 120, 100]], under: [48, 56, 70],
      rock: [66, 74, 94], rockVar: [36, 38, 48], speck: [150, 128, 220], speckRate: 0.978, glowSpeck: true,
      liquid: ['rgba(10,50,70,0.9)', 'rgba(40,140,160,0.5)', 'rgba(150,240,255,0.5)'], splash: '#8ff0ff',
    },
    canyon: {
      sky: ['#2f78c4', '#6aaee6', '#f0d6a4', '#f6b26e'], stars: 0, sun: [255, 249, 225], sunGlow: '255,240,200', sunY: 0.3, sunR: 30,
      mount: ['#c27a52', '#9c5434'], top: [[236, 198, 124], [214, 164, 96]], under: [196, 118, 66],
      rock: [196, 104, 60], rockVar: [46, 34, 22], speck: [236, 214, 176], speckRate: 0.97,
      liquid: ['rgba(30,100,140,0.88)', 'rgba(60,150,190,0.5)', 'rgba(210,240,255,0.55)'], splash: '#bfe8ff',
    },
    arctic: {
      sky: ['#061224', '#0d2a46', '#2a5f7e', '#86bfd4'], stars: 1, sun: [232, 244, 255], sunGlow: '170,220,255', sunY: 0.25, sunR: 22, aurora: true,
      mount: ['#a8c4d8', '#7d9fb8'], top: [[246, 250, 255], [218, 234, 248]], under: [176, 206, 228],
      rock: [112, 152, 190], rockVar: [44, 44, 40], speck: [232, 246, 255], speckRate: 0.96,
      liquid: ['rgba(20,70,120,0.88)', 'rgba(70,140,190,0.5)', 'rgba(230,250,255,0.6)'], splash: '#e6f6ff',
    },
    volcano: {
      sky: ['#140404', '#320906', '#6e1a0a', '#c8441a'], stars: 0.15, sun: [255, 140, 80], sunGlow: '255,90,30', sunY: 0.55, sunR: 46,
      mount: ['#2b1310', '#1b0a08'], top: [[96, 86, 82], [72, 64, 62]], under: [56, 46, 43],
      rock: [58, 46, 44], rockVar: [26, 20, 18], speck: [255, 120, 40], speckRate: 0.972, glowSpeck: true,
      liquid: ['rgba(190,50,8,0.95)', 'rgba(255,120,30,0.7)', 'rgba(255,220,120,0.75)'], splash: '#ffb050', lava: true,
    },
  };
  let theme = THEMES.meadow;
  let lastDigSfx = 0;
  const DIG_R = 10; // must match DIG_RADIUS in server.js
  let gameMode = 'dm', harvestTarget = 30, winBanner = null;
  const gems = new Map();
  const R = C.PLAYER_R;
  const TAU = Math.PI * 2;
  const STEP = 1 / 120;
  const MW = C.MAP_W, MH = C.MAP_H;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ------------------------------------------------------------------ DOM
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const joinEl = document.getElementById('join');
  const nameEl = document.getElementById('name');
  const playBtn = document.getElementById('play');
  const statusEl = document.getElementById('status');
  const colorsEl = document.getElementById('colors');

  const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ecf0f1'];
  let chosenColor = localStorage.getItem('shrapnel.color') || COLORS[(Math.random() * COLORS.length) | 0];
  nameEl.value = localStorage.getItem('shrapnel.name') || '';
  if (localStorage.getItem('shrapnel.bots') !== null) document.getElementById('bots').value = localStorage.getItem('shrapnel.bots');
  if (localStorage.getItem('shrapnel.diff')) document.getElementById('diff').value = localStorage.getItem('shrapnel.diff');
  if (localStorage.getItem('shrapnel.mode')) document.getElementById('mode').value = localStorage.getItem('shrapnel.mode');
  for (const c of COLORS) {
    const s = document.createElement('div');
    s.className = 'swatch' + (c === chosenColor ? ' sel' : '');
    s.style.background = c;
    s.onclick = () => {
      chosenColor = c;
      for (const el of colorsEl.children) el.classList.remove('sel');
      s.classList.add('sel');
    };
    colorsEl.appendChild(s);
  }

  let W = 0, H = 0, DPR = 1, zoom = 1;
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
    zoom = clamp(H / 460, 1.2, 3);
  }
  window.addEventListener('resize', resize);
  resize();

  // ------------------------------------------------------------------ state
  let ws = null, myId = 0, connected = false;
  let terrain = null;
  let time = 0;

  const me = {
    name: 'Ninja', color: '#e74c3c', x: 0, y: 0, vx: 0, vy: 0, alive: false, hp: 100, kills: 0, deaths: 0,
    facing: 1, aim: 0, weapon: 0, charging: false, charge: 0, cd: WEAPONS.map(() => 0),
    jumpQueued: 0, jumpLock: 0, grounded: false, lasering: false, laserEnergy: 1, drownSent: false, walkPhase: 0, deadAt: 0, hurtFlash: 0,
    rope: { state: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, anchors: [], len: 0 },
  };
  const remotes = new Map();
  const projs = new Map();
  const crates = new Map();
  const particles = [];
  const feed = [];
  const cam = { x: MW / 2 - 400, y: MH / 2 - 300 };
  let shake = 0;
  let showHelp = true;
  let helpTimer = 25;

  const keys = {};
  const mouse = { x: 0, y: 0 };

  // ------------------------------------------------------------------ audio
  let actx = null, noiseBuf = null, master = null, humGain = null, humOsc = null, sizzleGain = null;
  function initAudio() {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      master = actx.createGain();
      master.gain.value = 0.5;
      const comp = actx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 6;
      master.connect(comp).connect(actx.destination);
      noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // continuous laser sound, volume driven every frame: detuned buzz with tremolo + impact sizzle
      const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.6;
      const trem = actx.createGain(); trem.gain.value = 0.75;
      const lfo = actx.createOscillator(); lfo.frequency.value = 31;
      const lfoAmt = actx.createGain(); lfoAmt.gain.value = 0.25;
      lfo.connect(lfoAmt).connect(trem.gain); lfo.start();
      humGain = actx.createGain(); humGain.gain.value = 0;
      bp.connect(trem).connect(humGain).connect(master);
      humOsc = [['sawtooth', 220, 1], ['sawtooth', 222.5, 1], ['square', 440, 0.35], ['sine', 110, 0.8]].map(([type, f, v]) => {
        const o = actx.createOscillator(); o.type = type; o.frequency.value = f;
        const g = actx.createGain(); g.gain.value = v;
        o.connect(g).connect(bp); o.start();
        return { o, f };
      });
      const sz = actx.createBufferSource(); sz.buffer = noiseBuf; sz.loop = true;
      const szf = actx.createBiquadFilter(); szf.type = 'highpass'; szf.frequency.value = 3800;
      sizzleGain = actx.createGain(); sizzleGain.gain.value = 0;
      sz.connect(szf).connect(sizzleGain).connect(master); sz.start();
    } catch (e) { actx = null; }
  }
  function volAt(x, y) {
    const cx = cam.x + W / zoom / 2, cy = cam.y + H / zoom / 2;
    return clamp(1 - Math.hypot(x - cx, y - cy) / 1500, 0.05, 1);
  }
  function noise(vol, dur, type, f0, f1) {
    if (!actx || vol <= 0) return;
    const t = actx.currentTime;
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const flt = actx.createBiquadFilter(); flt.type = type; flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(g).connect(master);
    src.start(t, Math.random() * 0.5); src.stop(t + dur);
  }
  function tone(vol, dur, type, f0, f1) {
    if (!actx || vol <= 0) return;
    const t = actx.currentTime;
    const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = actx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(master);
    o.start(t); o.stop(t + dur);
  }
  const sfx = {
    boom(x, y, big) { const v = volAt(x, y); noise(v * (big ? 1 : 0.35), big ? 0.9 : 0.25, 'lowpass', big ? 1400 : 2500, 60); tone(v * (big ? 0.7 : 0.2), big ? 0.5 : 0.15, 'sine', big ? 140 : 220, 35); },
    shot(x, y) { const v = volAt(x, y); noise(v * 0.6, 0.18, 'highpass', 3000, 500); tone(v * 0.3, 0.1, 'square', 180, 60); },
    launch(x, y) { const v = volAt(x, y); noise(v * 0.5, 0.45, 'bandpass', 600, 2400); },
    throw(x, y) { tone(volAt(x, y) * 0.25, 0.12, 'triangle', 500, 220); },
    rope(x, y) { tone(volAt(x, y) * 0.25, 0.09, 'triangle', 700, 1800); },
    hook(x, y) { noise(volAt(x, y) * 0.5, 0.05, 'highpass', 4000, 2000); tone(volAt(x, y) * 0.2, 0.05, 'square', 1200, 900); },
    splash(x, y) { noise(volAt(x, y) * 0.5, 0.6, 'lowpass', 1800, 200); },
    pickup(x, y) { const v = volAt(x, y) * 0.25; tone(v, 0.1, 'square', 660, 660); setTimeout(() => tone(v, 0.12, 'square', 880, 880), 90); setTimeout(() => tone(v, 0.18, 'square', 1320, 1320), 180); },
    hurt() { tone(0.25, 0.2, 'sawtooth', 300, 90); },

    click() { tone(0.15, 0.04, 'square', 900, 700); },
    // loud kill fanfare: heavy bass hit + crack, then a bright rising power-chord arpeggio and a ringing top note
    kill() {
      if (!actx) return;
      tone(1.0, 0.45, 'sine', 180, 40);
      tone(0.5, 0.25, 'square', 110, 45);
      noise(0.8, 0.25, 'lowpass', 6000, 300);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => setTimeout(() => {
        tone(0.55, 0.28, 'sawtooth', f, f * 1.003);
        tone(0.35, 0.28, 'square', f * 1.5, f * 1.5);
        tone(0.25, 0.2, 'triangle', f * 2, f * 2);
      }, 70 + i * 70));
      setTimeout(() => {
        for (const f of [1046.5, 1318.5, 1568]) tone(0.4, 0.9, 'triangle', f, f);
        tone(0.35, 0.9, 'sine', 2093, 2093);
        noise(0.25, 0.7, 'highpass', 9000, 6000);
      }, 360);
    },
    zap(x, y) { const v = volAt(x, y); tone(v * 0.35, 0.18, 'sawtooth', 2400, 300); noise(v * 0.25, 0.12, 'bandpass', 5000, 1500); },
    death() { tone(0.3, 0.5, 'sawtooth', 220, 55); noise(0.2, 0.4, 'lowpass', 800, 100); },
  };

  // ------------------------------------------------------------------ terrain rendering (vector)
  // The terrain is a density field; its 0.5 contour is drawn as cached Path2D shapes per 256 px chunk,
  // filled with a pre-generated texture pattern and outlined. Carving only rebuilds the touched chunks.
  function px32(r, g, b) { return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; }
  const CH = 256, CELL = 4, CPC = CH / CELL;
  let texCanvas = null, texPix = null, texPattern = null;
  let chunks = [], ncx = 0, ncy = 0;
  let mmCanvas = null, mmDirty = true, mmLast = -1;
  const SEG = new Float64Array(8);

  function buildTerrain(seed, style, carves) {
    theme = THEMES[(STYLES[style] || STYLES[0]).key];
    terrain = new Terrain(seed, style);
    texCanvas = document.createElement('canvas');
    texCanvas.width = MW; texCanvas.height = MH;
    const tctx = texCanvas.getContext('2d');
    const img = tctx.createImageData(MW, MH);
    texPix = new Uint32Array(img.data.buffer);
    const s = seed % 1000003, th = theme;
    const sol = new Uint8Array(MW * MH);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) sol[y * MW + x] = terrain.value(x + 0.5, y + 0.5) >= 0.5 ? 1 : 0;
    for (let x = 0; x < MW; x++) {
      let run = 0;
      for (let y = 0; y < MH; y++) {
        const i = y * MW + x;
        if (!sol[i]) { run = 0; continue; }
        run++;
        const n = hash2(x >> 1, y >> 1, 31);
        let r, g, b;
        if (run <= 3) { r = th.top[0][0] + n * 25; g = th.top[0][1] + n * 25; b = th.top[0][2] + n * 18; }
        else if (run <= 6) { r = th.top[1][0] + n * 18; g = th.top[1][1] + n * 20; b = th.top[1][2] + n * 12; }
        else if (run <= 9) { r = th.under[0] + n * 12; g = th.under[1] + n * 10; b = th.under[2] + n * 8; }
        else {
          const a = valueNoise(x / 70, y / 13, s + 7);
          const dark = Math.min(45, run * 0.07);
          r = th.rock[0] + a * th.rockVar[0] + n * 16 - dark;
          g = th.rock[1] + a * th.rockVar[1] + n * 12 - dark;
          b = th.rock[2] + a * th.rockVar[2] + n * 10 - dark * 0.8;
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
    for (const c of carves) terrain.carve(c[0], c[1], c[2]);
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

  // ------------------------------------------------------------------ local physics (see Shared.Phys)
  function resetRope() { Phys.resetRope(me); }

  function toggleRope() {
    if (!me.alive) return;
    if (me.rope.state !== 0) { resetRope(); return; }
    Phys.fireRope(me, me.aim);
    sfx.rope(me.x, me.y);
  }

  function updateMe(dt) {
    if (!me.alive) return;
    const left = held('left'), right = held('right');
    const input = {
      dir: (right ? 1 : 0) - (left ? 1 : 0),
      up: held('up'),
      down: held('down'),
    };
    const hooked = Phys.stepBody(terrain, me, input, dt);
    if (me.digging) {
      // bite out a hole in front (locally right away, then tell the server) and push into it
      me.digT = (me.digT || 0) + dt;
      if (me.digT >= 0.07) {
        me.digT = 0;
        const x = Math.round(me.x + Math.cos(me.aim) * (R + 3)), y = Math.round(me.y + Math.sin(me.aim) * (R + 3));
        if (terrain.circleHit(x, y, DIG_R)) {
          applyCarve(x, y, DIG_R, true);
          net({ t: 'dg', x, y });
          if (time - lastDigSfx > 0.12) { lastDigSfx = time; noise(0.2, 0.09, 'lowpass', 900, 150); }
        }
      }
      Phys.digMove(terrain, me, me.aim, dt);
    }
    if (hooked) {
      sfx.hook(hooked.x, hooked.y);
      net({ t: 'rope', k: 'hook', x: hooked.x, y: hooked.y });
    }
    if (me.y > C.WATER_Y + 4 && !me.drownSent) {
      me.drownSent = true;
      net({ t: 'drown' });
    }
  }

  // ------------------------------------------------------------------ weapons
  function setDig(on) {
    if (on === !!me.digging) return;
    me.digging = on;
    net({ t: 'dig', on: on ? 1 : 0 });
  }
  function stopLaser() {
    if (me.lasering) { me.lasering = false; net({ t: 'laser', on: 0 }); }
  }
  function selectWeapon(i) {
    i = ((i % WEAPONS.length) + WEAPONS.length) % WEAPONS.length;
    if (i === me.weapon) return;
    stopLaser();
    me.weapon = i;
    me.charging = false; me.charge = 0;
    sfx.click();
  }
  function startFire() {
    if (!me.alive) return;
    const w = WEAPONS[me.weapon];
    if (w.continuous) {
      if (me.laserEnergy > 0.1) { me.lasering = true; net({ t: 'laser', on: 1 }); }
      return;
    }
    if (me.cd[me.weapon] > 0) return;
    if (w.charge) { me.charging = true; me.charge = 0; }
    else fire(1);
  }
  function releaseFire() {
    stopLaser();
    if (me.charging) fire(me.charge);
  }
  function fire(power) {
    me.charging = false; me.charge = 0;
    const w = WEAPONS[me.weapon];
    if (!me.alive || me.cd[me.weapon] > 0) return;
    me.cd[me.weapon] = w.cooldown;
    net({ t: 'fire', w: me.weapon, a: me.aim, p: power, x: me.x, y: me.y });
    if (w.key === 'shotgun') { me.vx -= Math.cos(me.aim) * 70; me.vy -= Math.sin(me.aim) * 70; shake = Math.max(shake, 3); }
  }

  // ------------------------------------------------------------------ networking
  function net(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
  const r1 = (v) => Math.round(v * 10) / 10;

  function sendState() {
    if (!me.alive) return;
    net({ t: 's', x: r1(me.x), y: r1(me.y), vx: r1(me.vx), vy: r1(me.vy), a: Math.round(me.aim * 100) / 100, w: me.weapon, ch: me.charging ? Math.round(me.charge * 100) / 100 : 0, f: me.facing, r: Phys.ropeToNet(me), mx: Math.round(cam.x + mouse.x / zoom), my: Math.round(cam.y + mouse.y / zoom) });
  }

  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);
    statusEl.textContent = 'Connecting…';
    ws.onopen = () => {
      connected = true;
      statusEl.textContent = 'Generating terrain…';
      net({ t: 'join', name: me.name, color: me.color, bots: Number(document.getElementById('bots').value), diff: document.getElementById('diff').value, mode: document.getElementById('mode').value });
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      handle(m);
    };
    ws.onclose = () => {
      connected = false;
      joinEl.classList.remove('hidden');
      playBtn.disabled = false;
      statusEl.textContent = myId ? 'Disconnected from server.' : 'Could not connect to server.';
      myId = 0; me.alive = false; terrain = null;
      remotes.clear(); projs.clear(); crates.clear();
    };
  }

  function nameOf(id) {
    if (id === myId) return { n: me.name, c: me.color };
    const r = remotes.get(id);
    return r ? { n: r.name, c: r.color } : { n: '?', c: '#aaa' };
  }
  function posOf(id) {
    if (id === myId) return me.alive ? { x: me.x, y: me.y } : null;
    const r = remotes.get(id);
    return r ? { x: r.x, y: r.y } : null;
  }

  function handle(m) {
    switch (m.t) {
      case 'welcome':
        myId = m.id;
        buildTerrain(m.seed, m.style | 0, m.carves);
        gameMode = m.mode || 'dm'; harvestTarget = m.target || 30;
        feed.push({ parts: [['Map: ' + (STYLES[m.style | 0] || STYLES[0]).name + (gameMode === 'harvest' ? ` · Harvester (first to ${harvestTarget})` : ' · Deathmatch'), '#ffd59a']], t: 6 });
        joinEl.classList.add('hidden');
        statusEl.textContent = '';
        break;
      case 'spawn':
        me.x = m.x; me.y = m.y; me.vx = 0; me.vy = 0;
        me.alive = true; me.hp = C.MAX_HP; me.drownSent = false;
        me.charging = false; me.charge = 0;
        resetRope();
        cam.x = me.x - W / zoom / 2; cam.y = me.y - H / zoom / 2;
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * TAU;
          particles.push({ type: 'spark', x: me.x, y: me.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.5, max: 0.5, size: 2, grav: 0, color: '#fff6c8' });
        }
        break;
      case 'snap': onSnap(m); break;
      case 'map':
        buildTerrain(m.seed, m.style | 0, []);
        gameMode = m.mode || 'dm'; harvestTarget = m.target || 30;
        projs.clear(); crates.clear(); gems.clear(); particles.length = 0;
        winBanner = null;
        feed.push({ parts: [['New round · ' + (STYLES[m.style | 0] || STYLES[0]).name, '#ffd59a']], t: 6 });
        break;
      case 'win':
        winBanner = { name: m.name, me: m.id === myId, t: 6 };
        sfx.pickup(me.x, me.y);
        break;
      case 'boom': {
        applyCarve(m.x, m.y, m.r, m.k !== 2);
        if (m.k === 3 && time - lastDigSfx > 0.12) { lastDigSfx = time; noise(volAt(m.x, m.y) * 0.18, 0.09, 'lowpass', 900, 150); }
        if (m.k !== 2) explosionFx(m.x, m.y, m.r, m.k === 1);
        if (m.h) for (const [id, d] of m.h) {
          const p = posOf(id);
          if (p) particles.push({ type: 'text', x: p.x, y: p.y - 18, vx: 0, vy: -40, life: 1.4, max: 1.4, text: '-' + d, color: '#ff5b4a', grav: 0 });
        }
        break;
      }
      case 'hit':
        if (!me.alive) break;
        me.vx += m.vx; me.vy += m.vy;
        me.jumpLock = 0.1;
        if (m.d > 0) { me.hurtFlash = 0.5; sfx.hurt(); }
        break;
      case 'kill': {
        const v = nameOf(m.v), k = m.k ? nameOf(m.k) : null;
        let entry;
        if (k) entry = [[k.n, k.c], [' ' + weaponLabel(m.w) + ' ', '#9a92b0'], [v.n, v.c]];
        else if (m.w === 'water') entry = [[v.n, v.c], [' drowned', '#9a92b0']];
        else entry = [[v.n, v.c], [' blew themselves up', '#9a92b0']];
        feed.push({ parts: entry, t: 6 });
        const p = posOf(m.v);
        if (p) deathFx(p.x, p.y, v.c);
        if (m.k === myId && m.v !== myId) {
          sfx.kill();
          const vp = posOf(m.v);
          if (vp) particles.push({ type: 'text', x: vp.x, y: vp.y - 26, vx: 0, vy: -30, life: 1.8, max: 1.8, text: 'KILL!', color: '#ffd24a', grav: 0 });
        }
        if (m.v === myId) sfx.death();
        if (m.v === myId) { me.alive = false; me.deadAt = time; resetRope(); me.charging = false; stopLaser(); }
        break;
      }
      case 'fx': fx(m); break;
      case 'info': feed.push({ parts: [[m.m, '#b8afcf']], t: 4 }); break;
      case 'leave': remotes.delete(m.id); break;
    }
    while (feed.length > 6) feed.shift();
  }

  function weaponLabel(key) {
    if (key === 'water') return '→ water →';
    const w = WEAPONS.find((w) => w.key === key);
    return w ? `[${w.name}]` : '→';
  }

  function onSnap(m) {
    const nowT = performance.now();
    const seen = new Set();
    for (const p of m.p) {
      if (p.id === myId) {
        me.hp = p.hp; me.kills = p.k; me.deaths = p.d;
        me.laserEnergy = p.le ?? 1;
        me.gems = p.gm || 0;
        if (me.lasering && p.le <= 0) stopLaser();
        if (!p.al && me.alive && time - me.deadAt > 0.5) { /* server says dead; kill msg will follow */ }
        continue;
      }
      seen.add(p.id);
      let r = remotes.get(p.id);
      if (!r) { r = { id: p.id, x: p.x, y: p.y, walkPhase: 0 }; remotes.set(p.id, r); }
      const wasDead = !r.alive;
      r.name = p.n; r.color = p.c; r.alive = !!p.al; r.hp = p.hp;
      r.tx = p.x; r.ty = p.y; r.tvx = p.vx; r.tvy = p.vy; r.t = nowT;
      r.aim = p.a; r.weapon = p.w; r.charge = p.ch; r.facing = p.f; r.rope = p.r; r.kills = p.k; r.deaths = p.d; r.beam = p.lz; r.gems = p.gm || 0;
      if (wasDead && r.alive) { r.x = p.x; r.y = p.y; }
    }
    for (const id of remotes.keys()) if (!seen.has(id)) remotes.delete(id);

    const pseen = new Set();
    for (const q of m.pr) {
      const [id, type, x, y, vx, vy, fuse, owner] = q;
      pseen.add(id);
      let p = projs.get(id);
      if (!p) { p = { id, type, x, y }; projs.set(id, p); }
      p.tx = x; p.ty = y; p.tvx = vx; p.tvy = vy; p.t = nowT; p.fuse = fuse; p.owner = owner;
    }
    for (const id of projs.keys()) if (!pseen.has(id)) projs.delete(id);

    const cseen = new Set();
    for (const c of m.cr) {
      cseen.add(c[0]);
      let cr = crates.get(c[0]);
      if (!cr) { cr = { id: c[0], x: c[1], y: c[2] }; crates.set(c[0], cr); }
      cr.tx = c[1]; cr.ty = c[2]; cr.landed = c[3];
    }
    for (const id of crates.keys()) if (!cseen.has(id)) crates.delete(id);

    const gseen = new Set();
    for (const g of m.gm || []) {
      gseen.add(g[0]);
      let gm = gems.get(g[0]);
      if (!gm) { gm = { id: g[0], x: g[1], y: g[2] }; gems.set(g[0], gm); }
      gm.tx = g[1]; gm.ty = g[2]; gm.v = g[3]; gm.embedded = g[4];
    }
    for (const id of gems.keys()) if (!gseen.has(id)) gems.delete(id);
  }

  function fx(m) {
    switch (m.k) {
      case 'shot': {
        sfx.shot(m.x, m.y);
        for (let i = 0; i < 8; i++) {
          const a = m.a + rand(-0.3, 0.3), sp = rand(100, 300);
          particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.15, max: 0.15, size: 2, grav: 0, color: '#ffe08a' });
        }
        particles.push({ type: 'smoke', x: m.x, y: m.y, vx: Math.cos(m.a) * 30, vy: -10, life: 0.6, max: 0.6, size: 5, grav: 0, color: '200,200,200' });
        break;
      }
      case 'launch': sfx.launch(m.x, m.y); break;
      case 'ldmg': {
        const p = posOf(m.id);
        if (p) particles.push({ type: 'text', x: p.x + rand(-6, 6), y: p.y - 16, vx: 0, vy: -50, life: 0.8, max: 0.8, text: '-' + m.d, color: '#7ff3ff', grav: 0 });
        break;
      }
      case 'throw': sfx.throw(m.x, m.y); break;
      case 'rope': sfx.rope(m.x, m.y); break;
      case 'hook': if (m.id !== myId) sfx.hook(m.x, m.y); break;
      case 'splash':
        sfx.splash(m.x, m.y);
        for (let i = 0; i < 25; i++) particles.push({ type: 'drop', x: m.x + rand(-6, 6), y: m.y, vx: rand(-90, 90), vy: rand(-320, -90), life: rand(0.5, 1), max: 1, size: rand(1.5, 3), grav: 1, color: theme.splash });
        break;
      case 'gem': {
        const v = volAt(m.x, m.y) * 0.22;
        tone(v, 0.08, 'triangle', 1200, 1600); setTimeout(() => tone(v, 0.12, 'triangle', 1800, 2400), 70);
        particles.push({ type: 'text', x: m.x, y: m.y - 12, vx: 0, vy: -40, life: 1.1, max: 1.1, text: '+' + m.v + ' ◆', color: '#7ff7ff', grav: 0 });
        for (let i = 0; i < 10; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.4, max: 0.4, size: 1.6, grav: 0, color: '#aef8ff' }); }
        break;
      }
      case 'pickup':
        sfx.pickup(m.x, m.y);
        particles.push({ type: 'text', x: m.x, y: m.y - 14, vx: 0, vy: -35, life: 1.5, max: 1.5, text: '+40', color: '#6bff8a', grav: 0 });
        for (let i = 0; i < 16; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.5, max: 0.5, size: 2, grav: 0, color: '#9cffb0' }); }
        break;
    }
  }

  function explosionFx(x, y, r, small) {
    sfx.boom(x, y, !small);
    const d = Math.hypot(x - (cam.x + W / zoom / 2), y - (cam.y + H / zoom / 2));
    shake = Math.max(shake, (small ? 2 : r * 0.35) * clamp(1 - d / 900, 0, 1));
    particles.push({ type: 'flash', x, y, life: small ? 0.12 : 0.25, max: small ? 0.12 : 0.25, size: r * 1.3, grav: 0, vx: 0, vy: 0 });
    if (small) {
      for (let i = 0; i < 6; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x, y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, life: 0.2, max: 0.2, size: 1.5, grav: 0.3, color: '#ffd27a' }); }
      return;
    }
    particles.push({ type: 'ring', x, y, life: 0.35, max: 0.35, size: r * 1.9, grav: 0, vx: 0, vy: 0 });
    for (let i = 0; i < r; i++) {
      const a = Math.random() * TAU, sp = rand(80, 420);
      particles.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.6), max: 0.6, size: rand(1.5, 2.5), grav: 0.6, color: Math.random() < 0.5 ? '#ffd27a' : '#ff8a3d' });
    }
    for (let i = 0; i < r * 0.5; i++) {
      const a = Math.random() * TAU, sp = rand(10, 70);
      particles.push({ type: 'smoke', x: x + Math.cos(a) * r * 0.4, y: y + Math.sin(a) * r * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, life: rand(0.8, 1.8), max: 1.8, size: rand(6, 13), grav: 0, color: Math.random() < 0.3 ? '90,80,80' : '60,55,60' });
    }
  }

  function deathFx(x, y, color) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU, sp = rand(60, 260);
      particles.push({ type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, life: rand(0.8, 1.6), max: 1.6, size: rand(1.5, 3), grav: 1, color });
    }
  }

  // ------------------------------------------------------------------ updates
  function updateRemotes(dt) {
    const nowT = performance.now();
    for (const r of remotes.values()) {
      const age = Math.min(0.12, (nowT - r.t) / 1000);
      const ex = r.tx + r.tvx * age, ey = r.ty + r.tvy * age;
      if (Math.hypot(ex - r.x, ey - r.y) > 120) { r.x = ex; r.y = ey; }
      const k = Math.min(1, dt * 18);
      r.x += (ex - r.x) * k; r.y += (ey - r.y) * k;
      if (Math.abs(r.tvx) > 20 && Math.abs(r.tvy) < 40) r.walkPhase += dt * 14;
    }
  }

  function updateProjs(dt) {
    const nowT = performance.now();
    for (const p of projs.values()) {
      const age = Math.min(0.1, (nowT - p.t) / 1000);
      const g = p.type === 'missile' ? 0 : p.type === 'pellet' ? C.GRAVITY * 0.15 : C.GRAVITY;
      const ex = p.tx + p.tvx * age, ey = p.ty + p.tvy * age + 0.5 * g * age * age;
      if (Math.hypot(ex - p.x, ey - p.y) > 80) { p.x = ex; p.y = ey; }
      const k = Math.min(1, dt * 30);
      p.x += (ex - p.x) * k; p.y += (ey - p.y) * k;
      if ((p.type === 'rocket' || p.type === 'missile') && Math.random() < 0.9) {
        particles.push({ type: 'smoke', x: p.x, y: p.y, vx: rand(-10, 10), vy: rand(-15, 0), life: rand(0.4, 0.8), max: 0.8, size: rand(2.5, 4.5), grav: 0, color: '210,205,200' });
      }
    }
    for (const g of gems.values()) {
      if (Math.hypot(g.tx - g.x, g.ty - g.y) > 60) { g.x = g.tx; g.y = g.ty; }
      g.x += (g.tx - g.x) * Math.min(1, dt * 18);
      g.y += (g.ty - g.y) * Math.min(1, dt * 18);
    }
    for (const c of crates.values()) {
      c.x += (c.tx - c.x) * Math.min(1, dt * 15);
      c.y += (c.ty - c.y) * Math.min(1, dt * 15);
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += C.GRAVITY * (p.grav || 0) * dt;
      if (p.type === 'smoke') { p.vx *= 1 - 1.5 * dt; p.vy *= 1 - 1.5 * dt; p.size += dt * 6; }
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if ((p.type === 'debris' || p.type === 'drop') && terrain && terrain.solid(nx, ny)) {
        p.vx *= -0.3; p.vy *= -0.3;
        if (p.type === 'drop') p.life = 0;
      } else { p.x = nx; p.y = ny; }
    }
    if (particles.length > 1500) particles.splice(0, particles.length - 1500);
  }

  const LASER = WEAPONS.findIndex((w) => w.key === 'laser');
  let beams = [], lastBeamCount = 0;
  function traceLocalBeam() {
    const w = WEAPONS[LASER], dx = Math.cos(me.aim), dy = Math.sin(me.aim);
    const sx = me.x + dx * (R + 4), sy = me.y + dy * (R + 4);
    for (let t = 0; t <= w.range; t += 2) {
      const x = sx + dx * t, y = sy + dy * t;
      if (terrain.solid(x, y) || y > C.WATER_Y) return { x1: sx, y1: sy, x2: x, y2: y, hit: true, color: me.color };
      for (const r of remotes.values()) if (r.alive && Math.hypot(r.x - x, r.y - y) < R + 1.5) return { x1: sx, y1: sy, x2: x, y2: y, hit: true, color: me.color };
    }
    return { x1: sx, y1: sy, x2: sx + dx * w.range, y2: sy + dy * w.range, hit: false, color: me.color };
  }
  function updateBeams(dt) {
    beams = [];
    if (me.alive && me.lasering && me.laserEnergy > 0) beams.push(traceLocalBeam());
    for (const r of remotes.values()) {
      if (!r.alive || !r.beam) continue;
      const sx = r.x + Math.cos(r.aim) * (R + 4), sy = r.y + Math.sin(r.aim) * (R + 4);
      beams.push({ x1: sx, y1: sy, x2: r.beam[0], y2: r.beam[1], hit: true, color: r.color });
    }
    let hum = 0, sizzle = 0;
    if (beams.length > lastBeamCount) sfx.zap(beams[beams.length - 1].x1, beams[beams.length - 1].y1);
    lastBeamCount = beams.length;
    for (const b of beams) {
      hum = Math.max(hum, volAt(b.x2, b.y2), volAt(b.x1, b.y1));
      if (b.hit) {
        sizzle = Math.max(sizzle, volAt(b.x2, b.y2));
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * TAU, sp = rand(40, 180);
          particles.push({ type: 'spark', x: b.x2, y: b.y2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0.25, max: 0.25, size: 1.4, grav: 0.4, color: Math.random() < 0.5 ? '#ffffff' : '#9ff4ff' });
        }
        if (Math.random() < dt * 12) particles.push({ type: 'smoke', x: b.x2, y: b.y2, vx: rand(-10, 10), vy: -20, life: 0.7, max: 0.7, size: 2.5, grav: 0, color: '120,120,130' });
      }
    }
    if (humGain) {
      const t = actx.currentTime, on = beams.length > 0;
      humGain.gain.setTargetAtTime(on ? 0.26 * hum : 0, t, 0.025);
      sizzleGain.gain.setTargetAtTime(on ? 0.09 * sizzle * (0.7 + Math.random() * 0.6) : 0, t, 0.02);
      const wob = 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 53) * 0.01;
      for (const h of humOsc) h.o.frequency.setTargetAtTime(h.f * (on ? wob : 1), t, 0.02);
    }
  }
  function drawBeams() {
    ctx.lineCap = 'round';
    for (const b of beams) {
      const flick = 0.75 + Math.random() * 0.25;
      ctx.globalAlpha = 0.35 * flick;
      ctx.strokeStyle = b.color; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
      if (b.hit) {
        const g = ctx.createRadialGradient(b.x2, b.y2, 0, b.x2, b.y2, 9 * flick);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(1, 'rgba(160,240,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(b.x2, b.y2, 9 * flick, 0, TAU); ctx.fill();
      }
    }
  }

  function updateCamera(dt) {
    const vw = W / zoom, vh = H / zoom;
    let missile = null;
    for (const p of projs.values()) if (p.type === 'missile' && p.owner === myId) missile = p;
    if (missile) {
      const k = Math.min(1, dt * 5);
      cam.x += (missile.x - vw / 2 - cam.x) * k; cam.y += (missile.y - vh / 2 - cam.y) * k;
    } else if (me.alive) {
      const offX = ((mouse.x - W / 2) / zoom) * 0.3, offY = ((mouse.y - H / 2) / zoom) * 0.3;
      const tx = me.x + offX - vw / 2, ty = me.y + offY - vh / 2;
      const k = Math.min(1, dt * 7);
      cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
    }
    cam.x = vw < MW + 300 ? clamp(cam.x, -150, MW + 150 - vw) : (MW - vw) / 2;
    cam.y = clamp(cam.y, -350, MH + 40 - vh);
    shake = Math.max(0, shake - dt * 30);
  }

  // ------------------------------------------------------------------ input + rebindable keys
  const ACTIONS = [
    ['left', 'Walk / swing left', ['KeyA', 'ArrowLeft']],
    ['right', 'Walk / swing right', ['KeyD', 'ArrowRight']],
    ['up', 'Climb rope up / jump', ['KeyW', 'ArrowUp']],
    ['down', 'Slide down the rope', ['KeyS', 'ArrowDown']],
    ['jump', 'Jump / let go of rope', ['Space']],
    ['dig', 'Dig toward the cursor', ['KeyX', 'KeyF']],
    ['fire', 'Fire (hold to charge)', []],
    ['rope', 'Shoot / release rope', []],
    ['prev', 'Previous weapon', ['KeyQ']],
    ['next', 'Next weapon', ['KeyE']],
    ['w1', 'Bazooka', ['Digit1']], ['w2', 'Grenade', ['Digit2']], ['w3', 'Shotgun', ['Digit3']],
    ['w4', 'Cluster bomb', ['Digit4']], ['w5', 'Guided missile', ['Digit5']], ['w6', 'Laser', ['Digit6']],
    ['botAdd', 'Add a bot', ['KeyB']],
    ['botDel', 'Remove a bot', ['KeyN']],
    ['help', 'Show / hide help', ['KeyH']],
    ['keys', 'Key config (this menu)', ['KeyK']],
  ];
  let binds = {};
  try { binds = JSON.parse(localStorage.getItem('shrapnel.keys') || '{}') || {}; } catch (e) { binds = {}; }
  for (const [id, , def] of ACTIONS) if (!Array.isArray(binds[id])) binds[id] = def.slice(0, 2);
  let codeToAction = {};
  function rebuildBinds() {
    codeToAction = {};
    for (const [id] of ACTIONS) for (const c of binds[id]) if (c) codeToAction[c] = id;
    try { localStorage.setItem('shrapnel.keys', JSON.stringify(binds)); } catch (e) {}
  }
  rebuildBinds();
  const held = (id) => binds[id].some((c) => c && keys[c]);
  function keyName(c) {
    if (!c) return '—';
    if (c.startsWith('Key')) return c.slice(3);
    if (c.startsWith('Digit')) return c.slice(5);
    if (c.startsWith('Arrow')) return { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' }[c];
    if (c.startsWith('Numpad')) return 'Num' + c.slice(6);
    return c.replace('Left', ' L').replace('Right', ' R');
  }
  const keyLabel = (id) => binds[id].filter(Boolean).map(keyName).join('/') || '—';

  function onAction(id) {
    if (id === 'jump') {
      if (me.rope.state !== 0) {
        if (me.rope.state === 2) me.vy -= 60;
        resetRope();
      } else me.jumpQueued = 0.15;
    } else if (id === 'up') { if (me.rope.state === 0) me.jumpQueued = 0.15; }
    else if (id === 'dig') setDig(true);
    else if (id === 'fire') startFire();
    else if (id === 'rope') toggleRope();
    else if (id === 'prev') selectWeapon(me.weapon - 1);
    else if (id === 'next') selectWeapon(me.weapon + 1);
    else if (id[0] === 'w' && id.length === 2) selectWeapon(+id[1] - 1);
    else if (id === 'botAdd') net({ t: 'bots', d: 1 });
    else if (id === 'botDel') net({ t: 'bots', d: -1 });
    else if (id === 'help') { showHelp = !showHelp; helpTimer = 1e9; }
    else if (id === 'keys') openKeyCfg();
  }
  function onActionUp(id) {
    if (id === 'dig' && !held('dig')) setDig(false);
    if (id === 'fire' && !held('fire')) releaseFire();
  }

  // key config panel
  const cfgEl = document.getElementById('keycfg'), cfgRows = document.getElementById('keyrows');
  let capture = null; // [actionId, slot] while waiting for a key
  function renderKeyCfg() {
    cfgRows.innerHTML = '';
    for (const [id, label] of ACTIONS) {
      const row = document.createElement('div'); row.className = 'krow';
      const l = document.createElement('span'); l.textContent = label; row.appendChild(l);
      for (let slot = 0; slot < 2; slot++) {
        const btn = document.createElement('button'); btn.className = 'kbtn';
        const waiting = capture && capture[0] === id && capture[1] === slot;
        btn.textContent = waiting ? 'press a key…' : keyName(binds[id][slot]);
        if (waiting) btn.classList.add('wait');
        btn.onclick = () => { capture = [id, slot]; renderKeyCfg(); };
        row.appendChild(btn);
      }
      cfgRows.appendChild(row);
    }
  }
  function openKeyCfg() {
    for (const k in keys) keys[k] = false;
    releaseFire(); setDig(false);
    capture = null; renderKeyCfg();
    cfgEl.classList.remove('hidden');
  }
  function closeKeyCfg() { capture = null; cfgEl.classList.add('hidden'); }
  const keyCfgOpen = () => !cfgEl.classList.contains('hidden');
  document.getElementById('keyreset').onclick = () => {
    for (const [id, , def] of ACTIONS) binds[id] = def.slice(0, 2);
    rebuildBinds(); capture = null; renderKeyCfg();
  };
  document.getElementById('keyclose').onclick = closeKeyCfg;
  document.getElementById('keyopen').onclick = (e) => { e.preventDefault(); openKeyCfg(); };

  window.addEventListener('keydown', (e) => {
    if (keyCfgOpen()) {
      e.preventDefault();
      if (capture) {
        const [id, slot] = capture;
        if (e.code === 'Escape') { /* cancel */ }
        else if (e.code === 'Backspace' || e.code === 'Delete') binds[id][slot] = null;
        else {
          for (const [o] of ACTIONS) binds[o] = binds[o].map((c) => (c === e.code ? null : c)); // a key does one thing
          binds[id][slot] = e.code;
        }
        capture = null; rebuildBinds(); renderKeyCfg();
      } else if (e.code === 'Escape' || codeToAction[e.code] === 'keys') closeKeyCfg();
      return;
    }
    if (!joinEl.classList.contains('hidden')) {
      if (e.code === 'Enter') playBtn.click();
      return;
    }
    if (e.code === 'Escape') { openKeyCfg(); return; }
    const id = codeToAction[e.code];
    if (id || ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys[e.code] = true;
    initAudio();
    if (id) onAction(id);
  });
  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
    const id = codeToAction[e.code];
    if (id) onActionUp(id);
  });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; releaseFire(); setDig(false); });
  window.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    initAudio();
    if (e.button === 0) startFire();
    else if (e.button === 1) setDig(true);
    else if (e.button === 2) toggleRope();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) releaseFire(); if (e.button === 1) setDig(false); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); selectWeapon(me.weapon + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });

  playBtn.onclick = () => {
    initAudio();
    me.name = (nameEl.value || '').trim().slice(0, 16) || 'Ninja' + ((Math.random() * 100) | 0);
    me.color = chosenColor;
    localStorage.setItem('shrapnel.name', nameEl.value.trim());
    localStorage.setItem('shrapnel.color', chosenColor);
    localStorage.setItem('shrapnel.bots', document.getElementById('bots').value);
    localStorage.setItem('shrapnel.diff', document.getElementById('diff').value);
    localStorage.setItem('shrapnel.mode', document.getElementById('mode').value);
    playBtn.disabled = true;
    connect();
  };

  // ------------------------------------------------------------------ rendering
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

  function drawTag(x, y, name, color, hp) {
    ctx.font = 'bold 7px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(name, x + 0.5, y - 19.5);
    ctx.fillStyle = color;
    ctx.fillText(name, x, y - 20);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 10, y - 16, 20, 3);
    ctx.fillStyle = hp > 50 ? '#5fe07a' : hp > 25 ? '#ffc94a' : '#ff5b4a';
    ctx.fillRect(x - 10, y - 16, (20 * Math.max(0, hp)) / 100, 3);
  }

  function drawProjectile(p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.type === 'rocket') {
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
    if (g.embedded) { // pulsing ring marks crystals still stuck in the rock
      const ph = (time * 0.9 + g.id * 0.37) % 1;
      ctx.strokeStyle = `rgba(${P.rgb},${0.9 * (1 - ph)})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, s * (1.4 + ph * 2.6), 0, TAU); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(0, g.embedded ? 0 : Math.sin(time * 3 + g.id) * 1.2);
    // faceted crystal: four shaded facets around an off-centre apex, with a hard dark outline
    const T = [0, -s], Rr = [s * 0.75, -s * 0.05], B = [0, s], L = [-s * 0.75, -s * 0.05], M = [-s * 0.12, -s * 0.22];
    const facet = (p1, p2, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(M[0], M[1]); ctx.lineTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.closePath(); ctx.fill(); };
    ctx.lineJoin = 'round';
    ctx.strokeStyle = P.line; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(T[0], T[1]); ctx.lineTo(Rr[0], Rr[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(L[0], L[1]); ctx.closePath(); ctx.stroke();
    facet(L, T, P.light);
    facet(T, Rr, P.mid);
    facet(L, B, P.dark);
    facet(B, Rr, P.deep);
    // moving glint sweeping across the gem every couple of seconds
    const sweep = ((time * 0.55 + g.id * 0.13) % 1.6) - 0.3;
    if (sweep >= 0 && sweep <= 1) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(T[0], T[1]); ctx.lineTo(Rr[0], Rr[1]); ctx.lineTo(B[0], B[1]); ctx.lineTo(L[0], L[1]); ctx.closePath(); ctx.clip();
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
          ctx.font = 'bold 9px system-ui, sans-serif'; ctx.textAlign = 'center';
          ctx.globalAlpha = Math.min(1, a * 2);
          ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(p.text, p.x + 0.7, p.y + 0.7);
          ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
          ctx.globalAlpha = 1;
          break;
      }
    }
  }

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

    for (const c of crates.values()) drawCrate(c);
    for (const g of gems.values()) drawGem(g);

    for (const r of remotes.values()) {
      if (!r.alive) continue;
      drawRope(r.x, r.y, r.rope);
    }
    if (me.alive && me.rope.state) drawRope(me.x, me.y, me.rope);

    for (const r of remotes.values()) {
      if (!r.alive) continue;
      drawNinja(r.x, r.y, r.color, r.aim, r.facing, r.weapon, r.charge, r.walkPhase, r.tvx);
      drawTag(r.x, r.y, r.name, r.color, r.hp);
    }
    if (me.alive) {
      drawNinja(me.x, me.y, me.color, me.aim, me.facing, me.weapon, me.charging ? me.charge : 0, me.walkPhase, me.vx);
      // aim guide
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 4; i++) {
        const d = 22 + i * 7;
        ctx.fillRect(me.x + Math.cos(me.aim) * d - 0.6, me.y + Math.sin(me.aim) * d - 0.6, 1.2, 1.2);
      }
    }

    for (const p of projs.values()) drawProjectile(p);
    drawBeams();
    drawParticles();
    drawWater(camX - 10, camX + vw + 10, camY + vh, true);

    // crosshair (world space so it scales with zoom)
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawHud();
  }

  function drawHud() {
    // hurt vignette
    if (me.hurtFlash > 0) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, `rgba(200,0,0,${me.hurtFlash * 0.6})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // crosshair
    const cx = mouse.x, cy = mouse.y;
    ctx.strokeStyle = me.rope.state === 2 ? '#ffd59a' : '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, TAU);
    ctx.moveTo(cx - 13, cy); ctx.lineTo(cx - 4, cy);
    ctx.moveTo(cx + 4, cy); ctx.lineTo(cx + 13, cy);
    ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy - 4);
    ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy + 13);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);

    // rope range hint: dim crosshair if target beyond rope reach
    if (me.alive && me.rope.state === 0) {
      const wx = cam.x + mouse.x / zoom, wy = cam.y + mouse.y / zoom;
      if (Math.hypot(wx - me.x, wy - me.y) > C.ROPE_MAX) {
        ctx.fillStyle = 'rgba(255,120,100,0.8)';
        ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left';
        ctx.fillText('out of rope range', cx + 14, cy + 16);
      }
    }

    // HP + weapons panel (bottom-left)
    const px = 16, py = H - 86;
    ctx.fillStyle = 'rgba(12,10,26,0.7)';
    roundRect(px, py, 170 + WEAPONS.length * 54, 70, 10); ctx.fill();
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = me.color; ctx.fillText(me.name, px + 12, py + 20);
    const hpw = 130, hp = me.alive ? me.hp : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 12, py + 30, hpw, 10);
    ctx.fillStyle = hp > 50 ? '#5fe07a' : hp > 25 ? '#ffc94a' : '#ff5b4a';
    ctx.fillRect(px + 12, py + 30, (hpw * hp) / C.MAX_HP, 10);
    ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`${hp} HP`, px + 12, py + 58);
    ctx.fillStyle = '#b8afcf';
    ctx.fillText(`K ${me.kills}  D ${me.deaths}`, px + 74, py + 58);
    for (let i = 0; i < WEAPONS.length; i++) {
      const bx = px + 160 + i * 54, by = py + 10;
      const sel = i === me.weapon;
      ctx.fillStyle = sel ? 'rgba(255,179,71,0.25)' : 'rgba(255,255,255,0.06)';
      roundRect(bx, by, 48, 50, 6); ctx.fill();
      if (sel) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.5; ctx.stroke(); }
      ctx.save();
      ctx.translate(bx + 22, by + 22);
      ctx.scale(1.6, 1.6);
      drawWeapon(i, 0, 1);
      ctx.restore();
      ctx.fillStyle = sel ? '#ffd59a' : '#9a92b0';
      ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText({ cluster: 'Cluster', missile: 'Missile' }[WEAPONS[i].key] || WEAPONS[i].name, bx + 24, by + 44);
      ctx.textAlign = 'left'; ctx.fillText(String(i + 1), bx + 4, by + 11);
      if (WEAPONS[i].continuous) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx + 4, by + 46, 40, 3);
        ctx.fillStyle = me.laserEnergy < 0.1 ? '#ff5b4a' : '#5ff0ff'; ctx.fillRect(bx + 4, by + 46, 40 * me.laserEnergy, 3);
      }
      const cdf = WEAPONS[i].cooldown ? me.cd[i] / WEAPONS[i].cooldown : 0;
      if (cdf > 0) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx, by + 50 * (1 - cdf), 48, 50 * cdf); }
    }

    // scoreboard (top-right)
    const harvest = gameMode === 'harvest';
    const all = [{ name: me.name, color: me.color, k: me.kills, d: me.deaths, g: me.gems || 0, self: true }];
    for (const r of remotes.values()) all.push({ name: r.name, color: r.color, k: r.kills, d: r.deaths, g: r.gems || 0 });
    all.sort(harvest ? (a, b) => b.g - a.g || b.k - a.k : (a, b) => b.k - a.k || a.d - b.d);
    const sw = harvest ? 230 : 190, sx = W - sw - 16;
    let sy = 16;
    ctx.fillStyle = 'rgba(12,10,26,0.65)';
    roundRect(sx, sy, sw, 26 + all.length * 18, 8); ctx.fill();
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = '#9a92b0'; ctx.textAlign = 'left';
    ctx.fillText('PLAYER', sx + 10, sy + 17);
    ctx.textAlign = 'right';
    if (harvest) { ctx.fillStyle = '#7ff7ff'; ctx.fillText(`◆/${harvestTarget}`, sx + sw - 62, sy + 17); ctx.fillStyle = '#9a92b0'; }
    ctx.fillText('K / D', sx + sw - 10, sy + 17);
    for (let i = 0; i < all.length; i++) {
      const e = all[i], y = sy + 36 + i * 18;
      ctx.textAlign = 'left'; ctx.fillStyle = e.color;
      ctx.font = (e.self ? 'bold ' : '') + '12px system-ui, sans-serif';
      ctx.fillText((e.self ? '▸ ' : '') + e.name, sx + 10, y);
      ctx.textAlign = 'right';
      if (harvest) { ctx.fillStyle = '#7ff7ff'; ctx.fillText(String(e.g), sx + sw - 62, y); }
      ctx.fillStyle = '#eee';
      ctx.fillText(`${e.k} / ${e.d}`, sx + sw - 10, y);
    }
    sy += 36 + all.length * 18;

    // kill feed
    ctx.font = '12px system-ui, sans-serif';
    for (let i = 0; i < feed.length; i++) {
      const f = feed[i];
      const total = f.parts.reduce((s, p) => s + ctx.measureText(p[0]).width, 0);
      let x = W - 16 - total - 10;
      const y = sy + i * 22;
      ctx.globalAlpha = Math.min(1, f.t);
      ctx.fillStyle = 'rgba(12,10,26,0.6)';
      roundRect(x - 8, y, total + 16, 18, 5); ctx.fill();
      ctx.textAlign = 'left';
      for (const [text, color] of f.parts) { ctx.fillStyle = color; ctx.fillText(text, x, y + 13); x += ctx.measureText(text).width; }
      ctx.globalAlpha = 1;
    }

    // minimap (top-left)
    const mmW = 220, mmH = (mmW * MH) / MW, mx = 16, my = 16;
    ctx.fillStyle = 'rgba(12,10,26,0.6)';
    roundRect(mx - 4, my - 4, mmW + 8, mmH + 8, 6); ctx.fill();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(minimapCanvas(), mx, my, mmW, mmH);
    const k = mmW / MW;
    ctx.fillStyle = theme.liquid[0];
    ctx.fillRect(mx, my + C.WATER_Y * k, mmW, mmH - C.WATER_Y * k);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(mx + cam.x * k, my + cam.y * k, (W / zoom) * k, (H / zoom) * k);
    for (const r of remotes.values()) if (r.alive) { ctx.fillStyle = r.color; ctx.fillRect(mx + r.x * k - 2, my + r.y * k - 2, 4, 4); }
    if (me.alive) { ctx.fillStyle = '#fff'; ctx.fillRect(mx + me.x * k - 3, my + me.y * k - 3, 6, 6); ctx.fillStyle = me.color; ctx.fillRect(mx + me.x * k - 2, my + me.y * k - 2, 4, 4); }
    ctx.fillStyle = '#ff6b6b';
    for (const c of crates.values()) ctx.fillRect(mx + c.x * k - 1.5, my + c.y * k - 1.5, 3, 3);
    for (const g of gems.values()) { ctx.fillStyle = g.v >= 3 ? '#ff8cf7' : '#6ff4ff'; ctx.fillRect(mx + g.x * k - 1, my + g.y * k - 1, 2, 2); }

    if (winBanner) {
      winBanner.t -= 1 / 60;
      ctx.textAlign = 'center';
      ctx.font = 'bold 38px system-ui, sans-serif';
      const txt = winBanner.me ? 'YOU WIN THE HARVEST!' : `${winBanner.name} wins the harvest!`;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(txt, W / 2 + 2, H * 0.3 + 2);
      ctx.fillStyle = '#7ff7ff'; ctx.fillText(txt, W / 2, H * 0.3);
      ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#eee';
      ctx.fillText('New map starting…', W / 2, H * 0.3 + 28);
    }
    if (gameMode === 'harvest' && me.alive) {
      ctx.textAlign = 'left'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.fillStyle = '#7ff7ff';
      ctx.fillText(`◆ ${me.gems || 0} / ${harvestTarget}`, 16 + 12, H - 96);
    }
    // respawn notice
    if (!me.alive && myId) {
      const left = Math.max(0, C.RESPAWN_MS / 1000 - (time - me.deadAt));
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText('SPLAT!', W / 2 + 2, H / 2 - 18);
      ctx.fillStyle = '#ffb347'; ctx.fillText('SPLAT!', W / 2, H / 2 - 20);
      ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#eee';
      ctx.fillText(`Respawning in ${left.toFixed(1)}s`, W / 2, H / 2 + 8);
    }

    // help
    if (showHelp) {
      const k = keyLabel;
      const lines = ['Mouse: aim', 'LMB: fire (hold = power)', 'RMB: shoot / release rope', `${k('left')} ${k('right')}: walk · swing`, `${k('up')} ${k('down')}: climb rope · jump`, `${k('jump')}: jump / let go`, `${k('dig')} / middle mouse: dig`, `${k('prev')} ${k('next')}, wheel: weapon`, `${k('botAdd')} ${k('botDel')}: add / remove bot`, `${k('keys')} / Esc: key config`, `${k('help')}: hide help`];
      const hw = 215, hh = lines.length * 16 + 14, hx = W - hw - 16, hy = H - hh - 16;
      ctx.globalAlpha = clamp(helpTimer, 0, 1);
      ctx.fillStyle = 'rgba(12,10,26,0.6)';
      roundRect(hx, hy, hw, hh, 8); ctx.fill();
      ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#c9c0dd';
      lines.forEach((l, i) => ctx.fillText(l, hx + 10, hy + 20 + i * 16));
      ctx.globalAlpha = 1;
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // ------------------------------------------------------------------ main loop
  let last = performance.now(), acc = 0, sendAcc = 0;
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    time += dt;
    if (terrain) {
      if (me.alive) {
        const wx = cam.x + mouse.x / zoom, wy = cam.y + mouse.y / zoom;
        me.aim = Math.atan2(wy - me.y, wx - me.x);
        me.facing = Math.cos(me.aim) >= 0 ? 1 : -1;
      }
      acc += dt;
      while (acc >= STEP) { updateMe(STEP); acc -= STEP; }
      if (me.charging) {
        me.charge = Math.min(1, me.charge + dt / 1.1);
        if (me.charge >= 1) fire(1);
      }
      for (let i = 0; i < me.cd.length; i++) me.cd[i] = Math.max(0, me.cd[i] - dt);
      me.hurtFlash = Math.max(0, me.hurtFlash - dt);
      for (const f of feed) f.t -= dt;
      while (feed.length && feed[0].t <= 0) feed.shift();
      if (showHelp && helpTimer < 1e8) { helpTimer -= dt; if (helpTimer <= 0) showHelp = false; }
      updateRemotes(dt);
      updateProjs(dt);
      updateBeams(dt);
      updateParticles(dt);
      updateCamera(dt);
      sendAcc += dt;
      if (sendAcc >= 1 / 30) { sendAcc %= 1 / 30; sendState(); }
    }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // handy for debugging from the devtools console
  window.shrapnel = { me, remotes, keys, get terrain() { return terrain; }, updateMe, toggleRope };
})();
