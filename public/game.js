// Shrapnel – browser client.
// Own player movement + ninja rope are simulated locally for responsiveness;
// the server owns projectiles, explosions, terrain destruction and damage.
(() => {
  'use strict';
  const { C, WEAPONS, STYLES, SETTINGS, cleanSettings, weaponsOff, Terrain, Phys, hash2, fbm, valueNoise } = window.Shared;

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
    jungle: {
      sky: ['#0d2a22', '#1f5a3e', '#6fa86a', '#d8e29a'], stars: 0.1, sun: [255, 246, 190], sunGlow: '240,255,170', sunY: 0.2, sunR: 26,
      mount: ['#2c5a3a', '#1a3d27'], top: [[96, 190, 60], [58, 140, 44]], under: [70, 82, 40],
      rock: [92, 70, 44], rockVar: [40, 30, 18], speck: [150, 210, 90], speckRate: 0.968,
      liquid: ['rgba(30,80,60,0.88)', 'rgba(70,140,100,0.5)', 'rgba(200,250,210,0.5)'], splash: '#bff5cf',
    },
    dunes: {
      sky: ['#3a86d6', '#7cc0ee', '#f6e4b4', '#ffd08a'], stars: 0, sun: [255, 252, 232], sunGlow: '255,245,210', sunY: 0.18, sunR: 34,
      mount: ['#e2b878', '#c99856'], top: [[246, 216, 150], [232, 196, 126]], under: [220, 178, 108],
      rock: [210, 160, 96], rockVar: [36, 28, 18], speck: [255, 240, 200], speckRate: 0.975,
      liquid: ['rgba(30,110,150,0.88)', 'rgba(70,170,200,0.5)', 'rgba(220,250,255,0.55)'], splash: '#c8f0ff',
    },
    sky: {
      sky: ['#5aa0e8', '#8cc4f2', '#cfe6fa', '#f4f9ff'], stars: 0, sun: [255, 255, 240], sunGlow: '255,255,230', sunY: 0.15, sunR: 30, clouds: true,
      mount: ['#b8d4ee', '#9cc0e4'], top: [[130, 214, 96], [92, 176, 74]], under: [150, 120, 92],
      rock: [150, 126, 104], rockVar: [40, 34, 26], speck: [240, 236, 220], speckRate: 0.97,
      liquid: ['rgba(60,120,190,0.8)', 'rgba(120,180,230,0.5)', 'rgba(240,250,255,0.6)'], splash: '#e6f4ff',
    },
  };
  let theme = THEMES.meadow;
  let lastDigSfx = 0, lastRemoteDigSfx = 0, lastRicSfx = 0;
  const DIG_R = 10; // must match DIG_RADIUS in server.js
  let gameMode = 'dm', harvestTarget = 30, winBanner = null, curCfg = cleanSettings({});
  let wOff = weaponsOff(curCfg); // per weapon index: switched off in the match settings
  let timeLimit = 0, roundEndAt = 0, deathLoss = 50; // round end in local Date.now() ms, 0 = no limit
  const gems = new Map();
  const armors = new Map();
  const powerups = new Map(), barrels = new Map(), sentries = new Map(), rollers = new Map();
  let leaderId = 0; // wears the crown
  let windNow = 0, slowMo = 0;
  const POWER_INFO = {
    od: { name: 'OVERDRIVE', col: '#ff4a4a', rgb: '255,74,74', desc: 'Your weapons do double damage' },
    ha: { name: 'HASTE', col: '#ffd24a', rgb: '255,210,74', desc: 'Run, jetpack and climb 1.5× faster' },
    gh: { name: 'GHOST', col: '#bfe8ff', rgb: '191,232,255', desc: 'Nearly invisible: no name tag, bots only see you up close' },
  };
  // one-line explanations: the selected weapon (HUD) and things in the world (shown when you're close)
  const WEAPON_TIPS = {
    bazooka: 'Rocket that explodes on contact. Hold to charge.', grenade: 'Bounces, goes off after 2.6 s. Hold to charge.',
    shotgun: '6 pellets, short range. Hold to keep firing.', cluster: 'Bursts into 6 bomblets when its fuse runs out.',
    missile: 'Steers toward your mouse cursor.', laser: 'Beam while held. Burns through rock. Energy bar.',
    mg: 'Fast bullets. Overheats if you hold it too long.', flame: 'Stream of fire that sets people burning.',
    sniper: 'Fast heavy slug. Headshots do more damage.', rockets: 'Salvo of little rockets. Overheats.',
    molotov: 'Bottle that bursts into burning puddles.', mine: 'Lands, arms, and goes off when an enemy comes near.',
    sticky: 'Sticks to ground or people, then blows up.', rail: 'Instant slug through rock and everyone in line.',
    airstrike: 'Bombs drop from the sky onto your cursor.', drill: 'Tunnels through the ground, then explodes.',
    boomerang: 'Curves back to you, hitting each enemy once.', vortex: 'Opens a vortex that pulls people in, then implodes.',
    tesla: 'Lightning to the nearest enemy, jumping on to more.', teleport: 'Jump to the cursor (free space nearby).',
    dynamite: 'Long fuse, huge blast. Run!', mudball: 'Splats a ball of dirt: walls, bridges, burying people.',
    ricochet: 'Bolt that bounces off walls up to 5 times.', hopper: 'Hops along the ground, popping at every bounce.',
    caltrops: 'Spikes that hurt whoever steps on them.', bubble: '4 s bubble: swallows shots, cuts other damage 80%.',
    deflector: 'Hold: shield toward the mouse sends shots back.',
    scutum: 'Hold: a Roman shield toward the mouse sends shots back.',
    berserk: '10 s rage: +5 HP/s, +5% damage a second; damage kept till next kill.',
    lance: 'Lower the lance and charge: 60 damage to everyone in your way.',
  };
  // random events (the server starts them; see server.js)
  const EVENT_INFO = {
    meteor: { name: 'METEOR SHOWER', col: '#ff8a3c', desc: 'Rocks rain from the sky: take cover!' },
    lowgrav: { name: 'LOW GRAVITY', col: '#9fd6ff', desc: 'Everything floats: you, jumps and shots' },
    dark: { name: 'BLACKOUT', col: '#b9a8ff', desc: 'Lights out: your torch points where you aim' },
    frenzy: { name: 'FRENZY', col: '#ff4a6b', desc: 'All damage ×1.5, weapons reload twice as fast' },
    rush: { name: 'CRYSTAL RUSH', col: '#7ff7ff', desc: 'Crystals are pouring from the sky!' },
  };
  const BASE_G = C.GRAVITY;
  let curEvent = null; // { k, until (game time) }
  let paused = null, pausedLeft = 0; // name of who paused the game (everything stops for everyone); round time left then
  const flashes = []; // recent explosions, as light sources in a blackout
  function setEvent(k, left) {
    if (k && EVENT_INFO[k]) {
      if (!curEvent || curEvent.k !== k) curEvent = { k, until: time + left };
      else curEvent.until = time + left;
    } else curEvent = null;
    C.GRAVITY = curEvent && curEvent.k === 'lowgrav' ? BASE_G * 0.45 : BASE_G;
  }
  const THING_TIPS = {
    armor: ['ARMOR', '+50 armor: soaks 60% of damage', '#7fb0ff'], crate: ['HEALTH', '+40 HP', '#7dff8a'],
    barrel: ['EXPLOSIVE BARREL', 'Blows up when shot or burned', '#ff7a5a'], sentry: ['SENTRY', 'Shoots anyone in sight. Shoot it down!', '#ff8a7a'],
    pad: ['JUMP PAD', 'Step on it to fly up', '#7dffb0'], portal: ['PORTAL', 'Takes you to the ring of the same colour', '#d9b8ff'],
    roller: ['BOULDER', 'Rolls downhill and crushes. Shove or blast it', '#d8c3a5'],
  };
  const flags = [];
  const teamScore = [0, 0];
  const TEAM_COLORS = ['#e8453c', '#3d8bfd'], TEAM_NAMES = ['Red', 'Blue'];
  let hitMark = 0, hitKill = false, announce = null; // crosshair hit marker, big centre-screen announcements
  const R = C.PLAYER_R;
  const TAU = Math.PI * 2;
  const STEP = 1 / 120;
  const MW = C.MAP_W, MH = C.MAP_H;

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ------------------------------------------------------------------ DOM
  const canvas = document.getElementById('game');
  let ctx = canvas.getContext('2d'); // swapped briefly to draw character previews
  const joinEl = document.getElementById('join');
  const nameEl = document.getElementById('name');
  const playBtn = document.getElementById('play');
  const statusEl = document.getElementById('status');
  const colorsEl = document.getElementById('colors');

  const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ecf0f1'];
  let chosenColor = localStorage.getItem('shrapnel.color') || COLORS[(Math.random() * COLORS.length) | 0];
  nameEl.value = localStorage.getItem('shrapnel.name') || '';
  // bot count: presets or any number up to 50
  const botsSel = document.getElementById('bots');
  const botsIn = choiceInput([0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 50].map((n) => [n, String(n)]), { num: [0, 50] });
  botsSel.replaceWith(botsIn.el);
  const botsEl = { get value() { return String(Math.max(0, Math.min(50, Math.round(Number(botsIn.get()) || 0)))); }, set value(v) { botsIn.set(String(v)); } };
  botsEl.value = localStorage.getItem('shrapnel.bots') || '3';
  if (localStorage.getItem('shrapnel.diff')) document.getElementById('diff').value = localStorage.getItem('shrapnel.diff');

  // ---- match/map settings forms, built from Shared.SETTINGS (join panel + in-game menu)
  let savedCfg = {};
  try { savedCfg = JSON.parse(localStorage.getItem('shrapnel.cfg') || '{}') || {}; } catch (e) { savedCfg = {}; }
  for (const k of ['mode', 'time', 'target', 'loss']) if (savedCfg[k] === undefined && localStorage.getItem('shrapnel.' + k)) savedCfg[k] = localStorage.getItem('shrapnel.' + k); // older saves
  // A dropdown of the preset values plus "Custom…", which shows a free-form number field.
  // fmt/parse convert between the stored number and what the user types (crystal loss: "5" = 5 crystals, "25%" = a quarter).
  function choiceInput(choices, opts) {
    opts = opts || {};
    const wrap = document.createElement('div');
    const s = document.createElement('select');
    for (const [v, t] of choices) { const o = document.createElement('option'); o.value = String(v); o.textContent = t; s.appendChild(o); }
    let inp = null, lastPreset = choices.length ? String(choices[0][0]) : '';
    const fmt = opts.fmt || String, parse = opts.parse || ((t) => t.trim());
    if (opts.num) {
      const o = document.createElement('option'); o.value = '__custom'; o.textContent = 'Custom…'; s.appendChild(o);
      inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = 'decimal';
      inp.placeholder = opts.hint || `${opts.num[0]} – ${opts.num[1]}`;
      inp.style.cssText = 'display:none;margin-top:4px;padding:5px 7px;font-size:13px';
      s.onchange = () => {
        const custom = s.value === '__custom';
        inp.style.display = custom ? '' : 'none';
        if (custom) { inp.value = fmt(lastPreset); inp.focus(); inp.select(); } // start from the value that was picked
        else lastPreset = s.value;
        if (opts.onchange) opts.onchange();
      };
    } else if (opts.onchange) s.onchange = opts.onchange;
    wrap.appendChild(s); if (inp) wrap.appendChild(inp);
    return {
      el: wrap,
      get: () => (s.value === '__custom' ? parse(inp.value) : s.value),
      set: (v) => {
        if (choices.some((c) => String(c[0]) === String(v)) || !inp) { s.value = String(v); lastPreset = String(v); if (inp) inp.style.display = 'none'; }
        else { s.value = '__custom'; inp.value = fmt(v); inp.style.display = ''; }
      },
      get value() { return s.value === '__custom' ? parse(inp.value) : s.value; },
    };
  }
  const lossFmt = (v) => (Number(v) < 0 ? String(-v) : v + '%');
  const lossParse = (t) => { t = t.trim(); if (!t) return ''; return t.endsWith('%') ? String(parseFloat(t)) : String(-Math.abs(parseFloat(t))); };
  function buildCfgForm(el, values) {
    el.innerHTML = '';
    const inputs = {};
    let sync = () => {};
    let lastGrp = 'Match';
    for (const st of SETTINGS) {
      const grp = st.grp || (st.map && st.key !== 'mode' ? 'Map' : 'Match');
      if (grp !== lastGrp) {
        const h = document.createElement('div'); h.className = 'cfghead'; h.textContent = grp;
        el.appendChild(h); lastGrp = grp;
      }
      const d = document.createElement('div');
      if (st.only) d.dataset.only = st.only;
      const l = document.createElement('label'); l.textContent = st.label; d.appendChild(l);
      if (st.list) { // weapon on/off: a checkbox per weapon (checked = allowed)
        d.className = 'wlist';
        l.textContent = 'Weapons allowed (untick to disable)';
        const box = document.createElement('div'); box.className = 'wchecks';
        const cbs = WEAPONS.map((w) => {
          const lab = document.createElement('label'); lab.className = 'wchk';
          const cb = document.createElement('input'); cb.type = 'checkbox';
          lab.appendChild(cb); lab.appendChild(document.createTextNode(w.name)); box.appendChild(lab);
          return cb;
        });
        d.appendChild(box); el.appendChild(d);
        inputs[st.key] = {
          get: () => WEAPONS.filter((_, i) => !cbs[i].checked).map((w) => w.key).join(','),
          set: (v) => { const off = String(v || '').split(','); WEAPONS.forEach((w, i) => { cbs[i].checked = !off.includes(w.key); }); },
        };
        continue;
      }
      // named presets also show their number, e.g. "Some (40%)"
      const show = (v) => (st.key === 'loss' ? lossFmt(v) : String(v) + (st.unit || ''));
      const ch = st.num ? st.ch.map(([v, t]) => [v, t.includes(show(v)) || t.startsWith('Auto') ? t : `${t} (${show(v)})`]) : st.ch;
      const ci = choiceInput(ch, { num: st.num, onchange: st.key === 'mode' ? () => sync() : null, fmt: st.key === 'loss' ? lossFmt : null, parse: st.key === 'loss' ? lossParse : null, hint: st.key === 'loss' ? 'e.g. 5 or 25%' : null });
      d.appendChild(ci.el); el.appendChild(d); inputs[st.key] = ci;
    }
    sync = () => { for (const d of el.children) if (!d.classList.contains('cfghead')) d.style.display = d.dataset.only && d.dataset.only !== inputs.mode.get() ? 'none' : ''; };
    const set = (v) => { v = cleanSettings(v); for (const k in inputs) inputs[k].set(v[k]); sync(); };
    set(values);
    return { get: () => cleanSettings(Object.fromEntries(Object.entries(inputs).map(([k, s]) => [k, s.get()]))), set };
  }
  const joinForm = buildCfgForm(document.getElementById('j_cfg'), savedCfg);
  // export / import: match + map settings, bots and key bindings as one JSON file
  function exportSettings(cfg) {
    const data = { shrapnel: 1, cfg, bots: Number(botsEl.value), diff: document.getElementById('diff').value, keys: binds };
    const txt = JSON.stringify(data, null, 2);
    try { navigator.clipboard.writeText(txt); } catch (e) {}
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' }));
    a.download = 'shrapnel-settings.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  let importTarget = null;
  const importEl = document.getElementById('importfile');
  importEl.onchange = async () => {
    const f = importEl.files[0];
    importEl.value = '';
    if (!f) return;
    let data;
    try { data = JSON.parse(await f.text()); } catch (e) { alert('That file is not a Shrapnel settings file.'); return; }
    if (data.cfg) importTarget.set(data.cfg);
    if (data.bots !== undefined) botsEl.value = String(data.bots);
    if (data.diff) document.getElementById('diff').value = data.diff;
    if (data.keys && typeof data.keys === 'object') {
      for (const [id] of ACTIONS) if (Array.isArray(data.keys[id])) binds[id] = data.keys[id].slice(0, 2);
      rebuildBinds(); if (keyCfgOpen()) renderKeyCfg();
    }
  };
  const importInto = (form) => { importTarget = form; importEl.click(); };
  document.getElementById('j_export').onclick = () => exportSettings(joinForm.get());
  document.getElementById('j_import').onclick = () => importInto(joinForm);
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

  // character picker: animated previews in the chosen colour
  const SKINS = ['Ninja', 'Winged Hussar', 'Centurion', 'Viking'];
  let chosenSkin = Math.min(SKINS.length - 1, Math.max(0, Number(localStorage.getItem('shrapnel.skin')) || 0));
  const skinsEl = document.getElementById('skins'), skinCards = [];
  SKINS.forEach((label, i) => {
    const card = document.createElement('div');
    card.className = 'skin' + (i === chosenSkin ? ' sel' : '');
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 112;
    const cap = document.createElement('span'); cap.textContent = label;
    card.append(cv, cap);
    card.onclick = () => { chosenSkin = i; skinCards.forEach((c, k) => c.el.classList.toggle('sel', k === i)); };
    skinsEl.appendChild(card);
    skinCards.push({ el: card, cx: cv.getContext('2d') });
  });
  const PREVIEW_W = Math.max(0, WEAPONS.findIndex((w) => w.key === 'shotgun')); // small gun, keeps the face visible
  function drawSkinPreviews() {
    if (!joinEl.classList.contains('hidden')) {
      const main = ctx;
      for (let i = 0; i < skinCards.length; i++) {
        ctx = skinCards[i].cx;
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 128, 112);
        ctx.setTransform(4, 0, 0, 4, 0, 0);
        const run = Math.sin(time * 0.8) * 160; // sway back and forth to show the wings move
        drawNinja(16, 17, chosenColor, -0.3, 1, PREVIEW_W, 0, time * 10, run, i);
      }
      ctx = main;
    }
    requestAnimationFrame(drawSkinPreviews);
  }
  requestAnimationFrame(drawSkinPreviews);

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
  let weaponToast = 0, bolts = [], strikeMarks = []; // weapon name over your head after switching; rail/tesla flashes
  let fires = []; // molotov puddles from the server: [x, y, remaining 0..1]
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
  // All synthesized, but from physical-sounding parts rather than plain oscillator beeps: filtered noise
  // bursts, pitch-dropping thumps (like a drum), inharmonic bell/metal partials, and a generated room reverb.
  let actx = null, noiseBuf = null, master = null, humGain = null, humBands = null, sizzleGain = null, flameGain = null, jetGain = null;
  const BELL = [[1, 1], [2.76, 0.45], [5.4, 0.22], [8.93, 0.1]];
  const METAL = [[1, 1], [1.47, 0.6], [2.09, 0.45], [2.56, 0.3], [3.9, 0.15]];
  const GLASS = [[1, 1], [2.01, 0.3], [3.02, 0.12], [4.16, 0.06]];
  function makeImpulse(sec, decay) {
    const n = Math.floor(actx.sampleRate * sec), buf = actx.createBuffer(2, n, actx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return buf;
  }
  function initAudio() {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = actx.createDynamicsCompressor();
      comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
      comp.connect(actx.destination);
      master = actx.createGain(); master.gain.value = 0.55;
      master.connect(comp);
      const verb = actx.createConvolver(); verb.buffer = makeImpulse(1.6, 3.2);
      const send = actx.createGain(); send.gain.value = 0.28;
      master.connect(send).connect(verb).connect(comp);
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // laser: resonant bands of hiss (an electric arc) over a low mains-like drone, plus a hot sizzle at the impact
      humGain = actx.createGain(); humGain.gain.value = 0;
      humGain.connect(master);
      const src = actx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
      humBands = [[1600, 7, 1], [3300, 10, 0.6], [700, 5, 0.7]].map(([f, q, v]) => {
        const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        const g = actx.createGain(); g.gain.value = v * 2.2;
        src.connect(bp).connect(g).connect(humGain);
        return { bp, f };
      });
      src.start();
      // low crackling body instead of a pure-tone drone
      const lo = actx.createBiquadFilter(); lo.type = 'lowpass'; lo.frequency.value = 160; lo.Q.value = 3;
      const log = actx.createGain(); log.gain.value = 1.6;
      src.connect(lo).connect(log).connect(humGain);
      // flamethrower roar: low rumbling noise with a breathy top
      const fr = actx.createBufferSource(); fr.buffer = noiseBuf; fr.loop = true;
      const frl = actx.createBiquadFilter(); frl.type = 'lowpass'; frl.frequency.value = 700; frl.Q.value = 0.8;
      const frb = actx.createBiquadFilter(); frb.type = 'bandpass'; frb.frequency.value = 2200; frb.Q.value = 0.7;
      const frbg = actx.createGain(); frbg.gain.value = 0.25;
      flameGain = actx.createGain(); flameGain.gain.value = 0;
      fr.connect(frl).connect(flameGain); fr.connect(frb).connect(frbg).connect(flameGain);
      flameGain.connect(master); fr.start();
      // jetpack: hissing thrust over a low rumble
      const jt = actx.createBufferSource(); jt.buffer = noiseBuf; jt.loop = true;
      const jtb = actx.createBiquadFilter(); jtb.type = 'bandpass'; jtb.frequency.value = 1400; jtb.Q.value = 0.9;
      const jtl = actx.createBiquadFilter(); jtl.type = 'lowpass'; jtl.frequency.value = 220; jtl.Q.value = 1.5;
      const jtlg = actx.createGain(); jtlg.gain.value = 1.4;
      jetGain = actx.createGain(); jetGain.gain.value = 0;
      jt.connect(jtb).connect(jetGain); jt.connect(jtl).connect(jtlg).connect(jetGain);
      jetGain.connect(master); jt.start();
      const sz = actx.createBufferSource(); sz.buffer = noiseBuf; sz.loop = true;
      const szf = actx.createBiquadFilter(); szf.type = 'highpass'; szf.frequency.value = 4500;
      sizzleGain = actx.createGain(); sizzleGain.gain.value = 0;
      sz.connect(szf).connect(sizzleGain).connect(master); sz.start();
    } catch (e) { actx = null; }
  }
  function volAt(x, y) {
    const cx = cam.x + W / zoom / 2, cy = cam.y + H / zoom / 2;
    return clamp(1 - Math.hypot(x - cx, y - cy) / 1500, 0.05, 1);
  }
  // filtered noise burst with a sweeping filter
  function noise(vol, dur, type, f0, f1, q = 1, delay = 0) {
    if (!actx || vol <= 0) return;
    const t = actx.currentTime + delay;
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const flt = actx.createBiquadFilter(); flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = actx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(flt).connect(g).connect(master);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.02);
  }
  // drum-like body hit: noise through a resonant lowpass whose cutoff drops fast (no pure oscillators,
  // so every hit is slightly different and sounds physical rather than synthesized)
  function thump(vol, f0, f1, dur, delay = 0) {
    if (!actx || vol <= 0) return;
    const t = actx.currentTime + delay;
    const src = actx.createBufferSource(); src.buffer = noiseBuf;
    const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 5;
    lp.frequency.setValueAtTime(f0 * 1.6, t); lp.frequency.exponentialRampToValueAtTime(f1 * 1.6, t + dur * 0.6);
    const g = actx.createGain(), k = vol * 5;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.003); g.gain.exponentialRampToValueAtTime(0.005 * k, t + dur);
    src.connect(lp).connect(g).connect(master);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.02);
  }
  // struck object: each partial is a narrow band of noise (a resonance), higher ones dying faster,
  // plus a short strike click; the narrowband noise gives the natural shimmer of a real ringing body
  function bell(vol, f, dur, delay = 0, partials = BELL) {
    if (!actx || vol <= 0) return;
    const t = actx.currentTime + delay, half = actx.sampleRate * 0.5;
    partials.forEach(([r, a], i) => {
      const fr = f * r;
      if (fr >= half * 0.9) return;
      const bw = 10 + fr * 0.004, d = dur / (1 + i * 0.7);
      const src = actx.createBufferSource(); src.buffer = noiseBuf;
      const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = fr / bw;
      const g = actx.createGain(), k = vol * a * Math.sqrt(half / bw) * 1.1;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0005 * k, t + d);
      src.connect(bp).connect(g).connect(master);
      src.start(t, Math.random() * 1.5); src.stop(t + d + 0.02);
    });
    noise(vol * 0.35, 0.02, 'highpass', Math.min(9000, f * 3), Math.min(6000, f * 2), 1, delay);
  }
  const sfx = {
    boom(x, y, big) {
      const v = volAt(x, y);
      noise(v * (big ? 1.1 : 0.45), big ? 1.1 : 0.35, 'lowpass', big ? 1800 : 3200, 50);
      thump(v * (big ? 0.9 : 0.35), big ? 110 : 170, 32, big ? 0.6 : 0.22);
      if (big) { noise(v * 0.4, 1.8, 'lowpass', 500, 35, 1, 0.05); noise(v * 0.14, 0.6, 'bandpass', 2600, 700, 0.8, 0.15); }
    },
    shot(x, y) {
      const v = volAt(x, y);
      noise(v * 0.9, 0.2, 'highpass', 2600, 400);
      thump(v * 0.5, 160, 45, 0.18);
      noise(v * 0.25, 0.55, 'lowpass', 1300, 90, 1, 0.03);
      bell(v * 0.05, 2600, 0.12, 0.38, METAL); // shell
    },
    ignite(x, y, v) { noise(v * 0.5, 0.3, 'bandpass', 250, 1600, 0.8); thump(v * 0.35, 90, 40, 0.25); },
    mg(x, y) { // short sharp crack with a little body
      const v = volAt(x, y);
      noise(v * 0.45, 0.07, 'highpass', 3200, 900);
      thump(v * 0.25, 180, 60, 0.07);
      noise(v * 0.1, 0.18, 'lowpass', 1400, 200, 1, 0.01);
    },
    ric(x, y, flesh) { // bullet impact: a thud on players, a tick or whine on rock
      const v = volAt(x, y);
      if (flesh) { thump(v * 0.3, 140, 70, 0.06); noise(v * 0.18, 0.05, 'bandpass', 900, 500, 2); }
      else if (Math.random() < 0.15) noise(v * 0.12, 0.18, 'bandpass', rand(2500, 4500), rand(1200, 2000), 12);
      else noise(v * 0.12, 0.03, 'highpass', 2500, 1800);
    },
    launch(x, y) { const v = volAt(x, y); noise(v * 0.5, 0.6, 'bandpass', 500, 2600, 1.2); thump(v * 0.3, 90, 40, 0.2); },
    rail(x, y) { const v = volAt(x, y); noise(v * 0.6, 0.5, 'bandpass', 4000, 300, 2); thump(v * 0.6, 200, 40, 0.3); bell(v * 0.06, 880, 0.6, 0, METAL); },
    zap(x, y, chain) { const v = volAt(x, y); for (let i = 0; i < (chain ? 4 : 2); i++) noise(v * 0.35, 0.05, 'highpass', 5000 - i * 600, 2000, 1, i * 0.035); noise(v * 0.2, 0.2, 'bandpass', 180, 120, 6); },
    tp(x, y) { const v = volAt(x, y); noise(v * 0.3, 0.35, 'bandpass', 400, 3600, 6); bell(v * 0.05, 1320, 0.3); },
    whistle(x, y) { const v = Math.max(0.25, volAt(x, y)); noise(v * 0.18, 0.9, 'bandpass', 2600, 700, 25); },
    siren(x, y) { const v = volAt(x, y); for (let i = 0; i < 3; i++) noise(v * 0.25, 0.45, 'bandpass', 600, 1100, 18, i * 0.5); },
    vortex(x, y) { const v = volAt(x, y); noise(v * 0.5, 2.2, 'bandpass', 900, 70, 4); thump(v * 0.4, 70, 30, 1.5); },
    shatter(x, y) { const v = volAt(x, y); noise(v * 0.4, 0.09, 'highpass', 6000, 3500); bell(v * 0.05, 2600, 0.12, 0, METAL); bell(v * 0.04, 3700, 0.1, 0.02, METAL); noise(v * 0.5, 0.5, 'lowpass', 300, 1800, 0.8, 0.03); },
    throw(x, y) { noise(volAt(x, y) * 0.3, 0.18, 'bandpass', 900, 380, 1.5); },
    rope(x, y) { noise(volAt(x, y) * 0.28, 0.14, 'bandpass', 1400, 4200, 2); },
    snap(x, y) { const v = volAt(x, y); noise(v * 0.35, 0.05, 'highpass', 4000, 2500); noise(v * 0.2, 0.25, 'bandpass', 2200, 600, 3, 0.01); },
    hook(x, y) { const v = volAt(x, y); noise(v * 0.4, 0.04, 'highpass', 5000, 3000); bell(v * 0.09, 1900, 0.25, 0, METAL); },
    splash(x, y) { const v = volAt(x, y); noise(v * 0.6, 0.7, 'lowpass', 2500, 200); noise(v * 0.25, 0.9, 'bandpass', 900, 300, 2, 0.08); },
    pickup(x, y) { const v = volAt(x, y); bell(v * 0.22, 880, 0.9, 0, GLASS); bell(v * 0.18, 1320, 0.9, 0.1, GLASS); },
    gem(x, y, mine) {
      if (mine) { bell(0.3, 1568, 0.9, 0, GLASS); bell(0.24, 2349, 0.9, 0.07, GLASS); bell(0.18, 3136, 0.8, 0.14, GLASS); }
      else { const v = volAt(x, y) * 0.35; bell(v * 0.2, 1568, 0.6, 0, GLASS); }
    },
    dig(x, y, own) { // soft chomp: a low bite thud, a quick closing 'mouth' formant sweep and a little crunch
      // other people's digging is only heard close by, and quieter
      const d = Math.hypot(x - (cam.x + W / zoom / 2), y - (cam.y + H / zoom / 2));
      const v = own ? 0.8 : 0.35 * clamp(1 - d / 500, 0, 1), p = rand(0.85, 1.2);
      if (v < 0.03) return;
      thump(v * 0.1, 170 * p, 75 * p, 0.06);
      noise(v * 0.08, 0.07, 'bandpass', 1100 * p, 300 * p, 4);
      noise(v * 0.02, 0.025, 'highpass', 3500, 2500, 1, 0.01);
    },
    hurt() { thump(0.5, 120, 50, 0.15); noise(0.3, 0.12, 'bandpass', 900, 300, 1.5); },
    click() { noise(0.16, 0.025, 'highpass', 3000, 2000); noise(0.1, 0.03, 'bandpass', 1500, 1200, 4, 0.05); },
    // kill: heavy hit, a crack and a ringing bell/gong strike with a shimmer tail
    kill() {
      if (!actx) return;
      thump(1.0, 140, 38, 0.5);
      noise(0.9, 0.3, 'lowpass', 5000, 200);
      bell(0.5, 392, 2.4, 0.02);
      bell(0.38, 587.3, 2.1, 0.1);
      bell(0.3, 784, 1.8, 0.18);
      noise(0.18, 1.3, 'highpass', 7000, 5000, 1, 0.05);
    },
    zap(x, y) { const v = volAt(x, y); noise(v * 0.5, 0.15, 'bandpass', 6000, 1200, 3); noise(v * 0.3, 0.03, 'highpass', 3000, 2500); },
    death() { thump(0.6, 90, 30, 0.6); noise(0.4, 0.9, 'lowpass', 1200, 80); },
    // sniper: a hard supersonic crack, a heavy body and a long rolling echo
    snipe(x, y) {
      const v = Math.max(0.25, volAt(x, y));
      noise(v * 1.1, 0.06, 'highpass', 5000, 2000);
      thump(v * 0.7, 120, 40, 0.3);
      noise(v * 0.35, 1.4, 'lowpass', 1600, 120, 1, 0.04);
      noise(v * 0.12, 0.9, 'bandpass', 900, 300, 1.5, 0.25); // echo off the hills
      bell(v * 0.04, 2200, 0.15, 0.6, METAL); // bolt action
      noise(v * 0.08, 0.05, 'bandpass', 3000, 2500, 4, 0.75);
    },
    pod(x, y) { const v = volAt(x, y); noise(v * 0.35, 0.22, 'bandpass', 700, 2400, 1.3); noise(v * 0.18, 0.04, 'highpass', 3000, 2000); },
    miniboom(x, y) { const v = volAt(x, y); noise(v * 0.5, 0.25, 'lowpass', 3500, 120); thump(v * 0.3, 160, 50, 0.15); },
    head(x, y, mine) { const v = mine ? 0.9 : volAt(x, y); thump(v * 0.4, 220, 90, 0.08); noise(v * 0.3, 0.08, 'bandpass', 1800, 700, 3); if (mine) bell(0.25, 1046, 0.6, 0.05, GLASS); },
    clank(x, y) { const v = volAt(x, y); bell(v * 0.12, 210, 0.4, 0, METAL); noise(v * 0.4, 0.12, 'lowpass', 1400, 200, 1.2); },
    shieldUp(x, y) { const v = volAt(x, y); noise(v * 0.18, 0.25, 'bandpass', 900, 2600, 3); bell(v * 0.06, 440, 0.3, 0, GLASS); },
    bubble(x, y) { const v = volAt(x, y); noise(v * 0.25, 0.5, 'bandpass', 500, 1800, 2); bell(v * 0.1, 523, 1.1, 0, GLASS); bell(v * 0.08, 784, 1.1, 0.05, GLASS); },
    shieldHit(x, y, bub) { const v = volAt(x, y); bell(v * 0.1, bub ? 988 : 1318, 0.25, 0, bub ? GLASS : METAL); noise(v * 0.2, 0.06, 'highpass', 3000, 1500); },
    // a short bugle call over drumming hooves
    charge(x, y) { const v = volAt(x, y); [392, 523, 659, 784].forEach((f, i) => bell(v * 0.09, f, i === 3 ? 0.5 : 0.16, i * 0.09, METAL)); for (let i = 0; i < 5; i++) thump(v * 0.25, 120, 60, 0.08, i * 0.11); },
    lanceHit(x, y) { const v = volAt(x, y); thump(v * 0.7, 180, 45, 0.22); bell(v * 0.12, 330, 0.35, 0, METAL); noise(v * 0.4, 0.12, 'bandpass', 1800, 600, 1.5); },
    // a deep growl rising into a shout
    roar(x, y) { const v = volAt(x, y); thump(v * 0.6, 90, 55, 0.5); noise(v * 0.5, 0.7, 'bandpass', 180, 520, 3); noise(v * 0.25, 0.5, 'bandpass', 600, 1400, 4, 0.15); },
    armor(x, y) { const v = volAt(x, y); bell(v * 0.15, 660, 0.5, 0, METAL); noise(v * 0.25, 0.15, 'bandpass', 1200, 2400, 2); },
    // hit marker: a short dry tick, brighter for big hits, a deeper knock on a kill
    hitmark(d, kill) {
      if (kill) { thump(0.35, 180, 70, 0.1); bell(0.12, 1760, 0.2, 0, GLASS); return; }
      noise(Math.min(0.3, 0.12 + d * 0.004), 0.025, 'bandpass', 2500 + Math.min(2500, d * 40), 2000, 5);
    },
    beat() { thump(0.25, 70, 40, 0.12); thump(0.18, 60, 35, 0.12, 0.17); },
    fanfare(n) { // rising bell arpeggio for multi kills / sprees
      const notes = [523.3, 659.3, 784, 1046.5, 1318.5];
      for (let i = 0; i < Math.min(5, n + 1); i++) bell(0.22, notes[i], 0.9, i * 0.08, GLASS);
      thump(0.4, 120, 40, 0.3);
    },
    flag(kind) {
      if (kind === 'cap') { [523.3, 659.3, 784, 1046.5].forEach((f, i) => bell(0.3, f, 1.2, i * 0.11)); thump(0.6, 110, 35, 0.5); }
      else if (kind === 'lose') { [392, 349.2, 293.7].forEach((f, i) => bell(0.25, f, 1.1, i * 0.16)); }
      else if (kind === 'alarm') { for (let i = 0; i < 3; i++) noise(0.25, 0.14, 'bandpass', 1400, 900, 6, i * 0.2); }
      else if (kind === 'return') bell(0.22, 784, 0.8, 0, BELL);
      else { bell(0.25, 880, 0.6, 0, GLASS); bell(0.2, 1318.5, 0.6, 0.08, GLASS); }
    },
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

  function buildTerrain(seed, style, carves, opts) {
    theme = THEMES[(STYLES[style] || STYLES[0]).key];
    terrain = new Terrain(seed, style, opts);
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

  // ------------------------------------------------------------------ local physics (see Shared.Phys)
  function resetRope() { Phys.resetRope(me); }

  function toggleRope() {
    if (!me.alive || paused) return;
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
      jet: held('jet'),
      haste: me.pw === 'ha',
    };
    const px0 = me.x, py0 = me.y;
    const hooked = Phys.stepBody(terrain, me, input, dt);
    if (me.padHit) { me.padHit = false; padFx(me.x, me.y + R); }
    if (me.portaled) {
      const pt = me.portaled; me.portaled = null;
      portalFx(pt[0], pt[1], pt[2], pt[3]);
      cam.x += me.x - px0; cam.y += me.y - py0; // keep the view on you
    }
    if (me.digging) {
      // bite out a hole in front (locally right away, then tell the server) and push into it
      me.digT = (me.digT || 0) + dt;
      if (me.digT >= 0.07) {
        me.digT = 0;
        const { x, y } = Phys.digPoint(me, me.aim);
        if (terrain.circleHit(x, y, DIG_R)) {
          applyCarve(x, y, DIG_R, true);
          net({ t: 'dg', x, y });
          if (time - lastDigSfx > 0.22) { lastDigSfx = time; sfx.dig(me.x, me.y, true); }
        }
      }
      Phys.digMove(terrain, me, me.aim, dt);
    }
    if (me.ropeSnapped) { me.ropeSnapped = false; sfx.snap(me.x, me.y); }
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
    if (me.shielding) { me.shielding = false; net({ t: 'shield', on: 0 }); }
  }
  function selectWeapon(i, dir) {
    const n = WEAPONS.length;
    dir = dir || (i < me.weapon ? -1 : 1);
    for (let k = 0; k < n && wOff[((i % n) + n) % n]; k++) i += dir; // skip switched-off weapons
    i = ((i % n) + n) % n;
    if (i === me.weapon || wOff[i]) return;
    stopLaser(); stopFlame();
    me.weapon = i;
    me.charging = false; me.charge = 0;
    weaponToast = 1.4;
    sfx.click();
  }
  function startFire() {
    if (!me.alive || paused) return;
    const w = WEAPONS[me.weapon];
    if (w.continuous) {
      if (me.laserEnergy > 0.1) { me.lasering = true; net({ t: 'laser', on: 1 }); }
      return;
    }
    if (w.hold) { // deflector: up while the button is held
      if ((me.defEnergy ?? 1) > 0.1) { me.shielding = true; net({ t: 'shield', on: 1, w: me.weapon }); sfx.shieldUp(me.x, me.y); }
      return;
    }
    if (w.stream) { if ((me.fuel ?? 1) > 0.05) { me.flaming = true; net({ t: 'flame', on: 1 }); } return; }
    if (w.auto) { me.autoFiring = true; return; } // the main loop fires while held
    if (me.cd[me.weapon] > 0) return;
    if (w.charge) { me.charging = true; me.charge = 0; }
    else fire(1);
  }
  function stopFlame() {
    if (me.flaming) { me.flaming = false; net({ t: 'flame', on: 0 }); }
  }
  function releaseFire() {
    me.autoFiring = false;
    stopFlame();
    stopLaser();
    if (me.charging) fire(me.charge);
  }
  const heatOf = (wi) => (me.heat && me.heat[wi]) || [0, 0];
  function fire(power) {
    me.charging = false; me.charge = 0;
    const w = WEAPONS[me.weapon];
    if (!me.alive || me.cd[me.weapon] > 0) return;
    me.cd[me.weapon] = w.cooldown * (curEvent && curEvent.k === 'frenzy' ? 0.5 : 1);
    net({ t: 'fire', w: me.weapon, a: me.aim, p: power, x: me.x, y: me.y, mx: Math.round(cam.x + mouse.x / zoom), my: Math.round(cam.y + mouse.y / zoom) });
    if (w.key === 'shotgun') { me.vx -= Math.cos(me.aim) * 70; me.vy -= Math.sin(me.aim) * 70; shake = Math.max(shake, 3); }
    if (w.key === 'mg') { me.vx -= Math.cos(me.aim) * 5; shake = Math.max(shake, 1.2); }
    if (w.key === 'sniper') { me.vx -= Math.cos(me.aim) * 90; me.vy -= Math.sin(me.aim) * 60; shake = Math.max(shake, 5); }
    if (w.key === 'rockets') { me.vx -= Math.cos(me.aim) * 12; shake = Math.max(shake, 1.6); }
    if (w.key === 'lance') { me.lanceT = w.dur; me.lanceDir = me.facing; me.lanceSpeed = w.speed; me.jumpLock = 0; shake = Math.max(shake, 2.5); }
  }

  // ------------------------------------------------------------------ networking
  function net(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
  const r1 = (v) => Math.round(v * 10) / 10;

  function sendState() {
    if (!me.alive) return;
    net({ t: 's', x: r1(me.x), y: r1(me.y), vx: r1(me.vx), vy: r1(me.vy), a: Math.round(me.aim * 100) / 100, w: me.weapon, ch: me.charging ? Math.round(me.charge * 100) / 100 : 0, f: me.facing, r: Phys.ropeToNet(me), j: me.jetting ? 1 : 0, mx: Math.round(cam.x + mouse.x / zoom), my: Math.round(cam.y + mouse.y / zoom) });
  }

  // A token for this tab: if the connection drops and comes back, the server gives you your score back
  // (and keeps the map and bots for a while when you were the only player).
  let sessionTok = sessionStorage.getItem('shrapnel.tok');
  if (!sessionTok) { sessionTok = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem('shrapnel.tok', sessionTok); }
  let reconnectTries = 0, reconnectTimer = 0;
  function connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    ws = new WebSocket(`${proto}://${location.host}`);
    statusEl.textContent = reconnectTries ? `Connection lost, reconnecting… (${reconnectTries})` : 'Connecting…';
    ws.onopen = () => {
      connected = true;
      statusEl.textContent = 'Generating terrain…';
      net({ t: 'join', name: me.name, color: me.color, skin: me.skin, bots: Number(botsEl.value), diff: document.getElementById('diff').value, cfg: joinForm.get(), tok: sessionTok });
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      handle(m);
    };
    ws.onclose = () => {
      connected = false;
      const wasPlaying = !!myId;
      myId = 0; me.alive = false; terrain = null;
      remotes.clear(); projs.clear(); crates.clear();
      // dropped mid-game (or still trying): reconnect on our own for a while, then give up
      if ((wasPlaying || reconnectTries) && reconnectTries < 40) {
        reconnectTries++;
        statusEl.textContent = `Connection lost, reconnecting… (${reconnectTries})`;
        joinEl.classList.remove('hidden');
        playBtn.disabled = true;
        clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(connect, Math.min(5000, 600 * reconnectTries));
        return;
      }
      reconnectTries = 0;
      joinEl.classList.remove('hidden');
      playBtn.disabled = false;
      statusEl.textContent = wasPlaying ? 'Disconnected from server.' : 'Could not connect to server.';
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
        reconnectTries = 0;
        myId = m.id;
        buildTerrain(m.seed, m.style | 0, m.carves, m.opts);
        applyMatchInfo(m);
        feed.push({ parts: [['Map: ' + (STYLES[m.style | 0] || STYLES[0]).name + (gameMode === 'harvest' ? ` · Harvester (first to ${harvestTarget})` : ' · Deathmatch'), '#ffd59a']], t: 6 });
        joinEl.classList.add('hidden');
        statusEl.textContent = '';
        break;
      case 'spawn':
        me.x = m.x; me.y = m.y; me.vx = 0; me.vy = 0;
        me.alive = true; me.hp = C.MAX_HP; me.drownSent = false; me.jetFuel = 1; me.jetting = false;
        me.charging = false; me.charge = 0; me.lanceT = 0; me.bz = 0; me.bd = 0;
        resetRope();
        cam.x = me.x - W / zoom / 2; cam.y = me.y - H / zoom / 2;
        for (let i = 0; i < 24; i++) {
          const a = Math.random() * TAU;
          particles.push({ type: 'spark', x: me.x, y: me.y, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120, life: 0.5, max: 0.5, size: 2, grav: 0, color: '#fff6c8' });
        }
        break;
      case 'snap': onSnap(m); break;
      case 'map':
        buildTerrain(m.seed, m.style | 0, [], m.opts);
        applyMatchInfo(m);
        projs.clear(); crates.clear(); gems.clear(); particles.length = 0; fires = [];
        winBanner = null;
        feed.push({ parts: [['New round · ' + (STYLES[m.style | 0] || STYLES[0]).name, '#ffd59a']], t: 6 });
        break;
      case 'pause':
        if (m.on) { paused = m.by || '?'; pausedLeft = roundEndAt ? Math.max(0, roundEndAt - Date.now()) : 0; releaseFire(); setDig(false); }
        else { paused = null; if (m.endsIn) roundEndAt = Date.now() + m.endsIn; feed.push({ parts: [[`${m.by} resumed the game`, '#b8afcf']], t: 4 }); }
        sfx.click();
        break;
      case 'near': { // someone is close to winning the round
        let txt, col = '#ffcf3a';
        if (m.time) txt = '30 seconds left!';
        else if (m.team >= 0) { txt = m.team === me.team ? 'One more capture to win!' : `${TEAM_NAMES[m.team]} team needs one more capture!`; col = TEAM_COLORS[m.team]; }
        else if (m.id === myId) txt = `${m.left} crystal${m.left === 1 ? '' : 's'} to win!`;
        else { const w = nameOf(m.id); txt = `${w.n} is ${m.left} crystal${m.left === 1 ? '' : 's'} from winning!`; col = w.c; }
        showAnnounce(txt, col, 2.4);
        feed.push({ parts: [[txt, col]], t: 6 });
        bell(0.2, 880, 0.5, 0, METAL); bell(0.2, 880, 0.5, 0.25, METAL);
        break;
      }
      case 'event':
        if (m.k && EVENT_INFO[m.k]) {
          const E = EVENT_INFO[m.k];
          setEvent(m.k, m.d);
          showAnnounce(E.name, E.col, 3, E.desc);
          [392, 523.3, 392, 523.3].forEach((f, i) => bell(0.16, f, 0.35, i * 0.16, METAL)); thump(0.35, 80, 40, 0.5);
        } else { setEvent(null); feed.push({ parts: [['The event is over', '#b8afcf']], t: 3 }); }
        break;
      case 'win':
        slowMo = 2.2;
        winBanner = { name: m.name, me: m.id === myId, none: !m.id && !(m.team >= 0), team: m.team ?? -1, t: 6, mode: m.mode || gameMode, reason: m.reason };
        roundEndAt = 0;
        sfx.pickup(me.x, me.y);
        break;
      case 'settings':
        applyMatchInfo(m);
        if (menuOpen()) fillMatchForm();
        break;
      case 'boom': {
        if (m.r > 0) applyCarve(m.x, m.y, m.r, m.k !== 2);
        if (curEvent && curEvent.k === 'dark' && m.r > 0 && m.k !== 2 && m.k !== 3) { flashes.push({ x: m.x, y: m.y, r: m.r * 4, t: 0.6 }); if (flashes.length > 30) flashes.shift(); }
        if (m.k === 4) { // bullet impact: a few sparks and a tick
          for (let i = 0; i < 4; i++) { const a = Math.random() * TAU, sp = rand(60, 160); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, life: 0.15, max: 0.15, size: 1.3, grav: 0.5, color: m.h && m.h.length ? '#ff6b5a' : '#ffd27a' }); }
          if (time - lastRicSfx > 0.05) { lastRicSfx = time; sfx.ric(m.x, m.y, !!(m.h && m.h.length)); }
        }
        // other diggers (our own bites already chomped locally)
        if (m.k === 3 && time - lastRemoteDigSfx > 0.3 && !(me.digging && Math.hypot(m.x - me.x, m.y - me.y) < 30)) { lastRemoteDigSfx = time; sfx.dig(m.x, m.y, false); }
        if (m.k !== 2 && m.k !== 3 && m.k !== 4 && m.k !== 5) explosionFx(m.x, m.y, m.r, m.k === 1, m.k === 6); // digging (k 3), laser (k 2), flame scorch (5) aren't explosions
        if (m.h) for (const [id, d] of m.h) {
          const p = posOf(id);
          if (p) particles.push({ type: 'text', x: p.x, y: p.y - 18, vx: 0, vy: -40, life: 1.4, max: 1.4, text: '-' + d, color: '#ff5b4a', grav: 0 });
        }
        break;
      }
      case 'hm': // our shot hurt someone
        hitMark = 1; hitKill = !!m.k;
        sfx.hitmark(m.d, !!m.k);
        break;
      case 'tp': // teleported (or there was no room at the target)
        if (m.fail) { me.cd[TELEPORT] = 0; noise(0.25, 0.1, 'bandpass', 400, 200, 3); break; }
        me.x = m.x; me.y = m.y; me.vx = 0; me.vy = 0; resetRope();
        break;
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
        else if (m.w === 'meteor') entry = [[v.n, v.c], [' was hit by a meteor', '#9a92b0']];
        else if (m.w === 'sentry') entry = [[v.n, v.c], [' was gunned down by a sentry', '#9a92b0']];
        else if (m.w === 'boulder') entry = [[v.n, v.c], [' was flattened by a boulder', '#9a92b0']];
        else entry = [[v.n, v.c], [' blew themselves up', '#9a92b0']];
        feed.push({ parts: entry, t: 6 });
        const p = posOf(m.v);
        if (p) deathFx(p.x, p.y, v.c);
        if (m.k === myId && m.v !== myId) {
          sfx.kill();
          const vp = posOf(m.v);
          if (vp) particles.push({ type: 'text', x: vp.x, y: vp.y - 26, vx: 0, vy: -30, life: 1.8, max: 1.8, text: 'KILL!', color: '#ffd24a', grav: 0 });
          const MULTI = ['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'RAMPAGE'];
          const STREAK = { 3: 'KILLING SPREE', 5: 'UNSTOPPABLE', 8: 'GODLIKE', 12: 'LEGENDARY' };
          if (m.ks) { showAnnounce('KINGSLAYER!', '#ffcf3a', 2.4, `You took down the leader, ${v.n}`); sfx.fanfare(4); }
          else if (m.rv) { showAnnounce('REVENGE!', '#ff6a4a', 2.2, `Payback on ${v.n}`); sfx.fanfare(2); }
          else if (m.m >= 2) { showAnnounce(MULTI[Math.min(5, m.m)], '#ffd24a', 2); sfx.fanfare(m.m); }
          else if (m.fb) { showAnnounce('FIRST BLOOD', '#ff4a4a', 2); sfx.fanfare(2); }
          else if (STREAK[m.s]) { showAnnounce(STREAK[m.s], '#ff9a3c', 2.2); sfx.fanfare(3); }
        } else if (m.k && m.k !== myId && (m.s === 5 || m.s === 8 || m.s === 12)) {
          const k2 = nameOf(m.k);
          feed.push({ parts: [[k2.n, k2.c], [m.s >= 12 ? ' is LEGENDARY' : m.s >= 8 ? ' is GODLIKE' : ' is UNSTOPPABLE', '#ff9a3c']], t: 5 });
        }
        if (m.k && (m.fb || m.rv || m.ks)) { // everyone hears about these
          const k3 = nameOf(m.k);
          if (m.ks) feed.push({ parts: [[k3.n, k3.c], [' dethroned ', '#ffcf3a'], [v.n, v.c]], t: 5 });
          else if (m.rv) feed.push({ parts: [[k3.n, k3.c], [' took revenge on ', '#ff8a6a'], [v.n, v.c]], t: 5 });
          if (m.fb) feed.push({ parts: [[k3.n, k3.c], [' drew first blood', '#ff6a6a']], t: 5 });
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

  function showAnnounce(text, color, t, sub) { announce = { text, color, t, max: t, sub }; }
  function flagFx(m) {
    const who = m.id ? nameOf(m.id) : null, fc = TEAM_COLORS[m.team], fname = TEAM_NAMES[m.team] + ' flag';
    const mineTeam = me.team === m.team;
    if (m.e === 'take') {
      feed.push({ parts: [[who ? who.n : '?', who ? who.c : '#aaa'], [' took the ', '#9a92b0'], [fname, fc]], t: 6 });
      sfx.flag(mineTeam ? 'alarm' : 'take');
      if (m.id === myId) showAnnounce('YOU HAVE THE FLAG!', fc, 2); else if (mineTeam) showAnnounce('OUR FLAG WAS TAKEN', fc, 2);
    } else if (m.e === 'drop') {
      feed.push({ parts: [[who ? who.n : '?', who ? who.c : '#aaa'], [' dropped the ', '#9a92b0'], [fname, fc]], t: 5 });
    } else if (m.e === 'return') {
      feed.push({ parts: [[fname, fc], [' returned', '#9a92b0']].concat(who ? [[' by ' + who.n, who.c]] : []), t: 5 });
      sfx.flag('return');
    } else if (m.e === 'cap') {
      const team = 1 - m.team;
      feed.push({ parts: [[who ? who.n : '?', who ? who.c : '#aaa'], [' captured the ', '#9a92b0'], [fname, fc], ['!', '#fff']], t: 7 });
      showAnnounce(`${TEAM_NAMES[team].toUpperCase()} SCORES!`, TEAM_COLORS[team], 2.5);
      sfx.flag(me.team === team ? 'cap' : 'lose');
      for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, sp = rand(80, 300); particles.push({ type: 'spark', x: m.x, y: m.y - 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, life: rand(0.6, 1.2), max: 1.2, size: 2.2, grav: 0.5, color: i % 2 ? TEAM_COLORS[team] : '#ffffff' }); }
    }
  }

  function weaponLabel(key) {
    if (key === 'water') return '→ water →';
    if (key === 'barrel') return '[Barrel]';
    if (key === 'sentry') return '[Sentry]';
    if (key === 'meteor') return '[Meteor]';
    if (key === 'boulder') return '[Boulder]';
    const w = WEAPONS.find((w) => w.key === key);
    return w ? `[${w.name}]` : '→';
  }

  function onSnap(m) {
    const nowT = performance.now();
    if (m.mv && terrain) terrain.syncMovers(m.mv);
    fires = m.fi || [];
    const seen = new Set();
    for (const p of m.p) {
      if (p.id === myId) {
        me.hp = p.hp; me.kills = p.k; me.deaths = p.d;
        me.laserEnergy = p.le ?? 1;
        me.heat = p.ht || {};
        me.armor = p.am || 0; me.team = p.tm ?? -1; me.streak = p.st || 0;
        if (p.pw && me.pw !== p.pw) announcePower(p.pw);
        me.pw = p.pw || 0; me.pt = p.pt || 0;
        if (p.c) me.color = p.c;
        me.fuel = p.fu ?? 1; me.burning = !!p.bn;
        if (me.flaming && me.fuel <= 0) stopFlame();
        me.gems = p.gm || 0;
        if (me.lasering && p.le <= 0) stopLaser();
        me.defEnergy = p.se ?? 1;
        if (me.shielding && p.se <= 0) stopLaser();
        me.bubble = p.sb || 0;
        me.bz = p.bz || 0; me.bd = p.bd || 0;
        if (!p.al && me.alive && time - me.deadAt > 0.5) { /* server says dead; kill msg will follow */ }
        continue;
      }
      seen.add(p.id);
      let r = remotes.get(p.id);
      if (!r) { r = { id: p.id, x: p.x, y: p.y, walkPhase: 0 }; remotes.set(p.id, r); }
      const wasDead = !r.alive;
      r.name = p.n; r.color = p.c; r.skin = p.sk || 0; r.alive = !!p.al; r.hp = p.hp;
      r.tx = p.x; r.ty = p.y; r.tvx = p.vx; r.tvy = p.vy; r.t = nowT;
      r.aim = p.a; r.weapon = p.w; r.charge = p.ch; r.facing = p.f; r.rope = p.r; r.kills = p.k; r.deaths = p.d; r.beam = p.lz; r.gems = p.gm || 0; r.flaming = !!p.fl; r.jet = !!p.jt; r.burning = !!p.bn;
      r.team = p.tm ?? -1; r.armor = p.am || 0; r.bot = !!p.b; r.pw = p.pw || 0; r.bubble = p.sb || 0; r.def = !!p.sd; r.lance = p.ln || 0; r.bz = p.bz || 0; r.bd = p.bd || 0;
      if (wasDead && r.alive) { r.x = p.x; r.y = p.y; }
    }
    for (const id of remotes.keys()) if (!seen.has(id)) remotes.delete(id);

    const pseen = new Set();
    for (const q of m.pr) {
      const [id, type, x, y, vx, vy, fuse, owner, flag] = q;
      pseen.add(id);
      let p = projs.get(id);
      if (!p) { p = { id, type, x, y }; projs.set(id, p); }
      p.tx = x; p.ty = y; p.tvx = vx; p.tvy = vy; p.t = nowT; p.fuse = fuse; p.owner = owner; p.flag = flag || 0;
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
      gm.tx = g[1]; gm.ty = g[2]; gm.v = g[3]; gm.embedded = g[4]; gm.spill = g[5];
      if (gm.chute && !g[6] && gm.ty < gm.y + 40) particles.push({ type: 'debris', x: gm.x, y: gm.y - 16, vx: rand(-30, 30), vy: -40, life: 0.8, max: 0.8, size: 2.5, grav: 0.6, color: '#e8e0d0' }); // chute gone
      gm.chute = !!g[6];
    }
    for (const id of gems.keys()) if (!gseen.has(id)) gems.delete(id);
    flags.length = 0;
    for (const f of m.fg || []) flags.push({ team: f[0], x: f[1], y: f[2], carrier: f[3], home: !!f[4], hx: f[5], hy: f[6] });
    if (m.ts) { teamScore[0] = m.ts[0]; teamScore[1] = m.ts[1]; }
    const aseen = new Set();
    for (const a of m.ar || []) {
      aseen.add(a[0]);
      let am = armors.get(a[0]);
      if (!am) { am = { id: a[0], x: a[1], y: a[2] }; armors.set(a[0], am); }
      am.x = a[1]; am.y = a[2];
    }
    for (const id of armors.keys()) if (!aseen.has(id)) armors.delete(id);
    const syncMap = (map, list, upd) => { const seen = new Set(); for (const a of list || []) { seen.add(a[0]); let o = map.get(a[0]); if (!o) { o = { id: a[0] }; map.set(a[0], o); } upd(o, a); } for (const id of map.keys()) if (!seen.has(id)) map.delete(id); };
    syncMap(powerups, m.pu, (o, a) => { o.x = a[1]; o.y = a[2]; o.kind = a[3]; });
    syncMap(barrels, m.br, (o, a) => { o.x = a[1]; o.y = a[2]; o.lit = a[3]; });
    syncMap(rollers, m.rb, (o, a) => { o.tx = a[1]; o.ty = a[2]; o.r = a[3]; o.trot = a[4]; if (o.x === undefined) { o.x = o.tx; o.y = o.ty; o.rot = o.trot; } });
    syncMap(sentries, m.sn, (o, a) => { o.x = a[1]; o.y = a[2]; o.taim = a[3]; if (o.aim === undefined) o.aim = a[3]; o.hp = a[4]; o.locking = a[5]; o.target = a[6]; });
    // the crown: most kills (Deathmatch) or crystals (Harvester), if someone is ahead alone
    let best = 0, bestId = 0, tie = false;
    const score = (k, g) => (gameMode === 'harvest' ? g : gameMode === 'dm' ? k : 0);
    for (const p of m.p) { const s = score(p.k, p.gm || 0); if (s > best) { best = s; bestId = p.id; tie = false; } else if (s === best && s > 0) tie = true; }
    leaderId = tie ? 0 : bestId;
    if (m.wd !== undefined) windNow = m.wd;
    if (m.ev) setEvent(m.ev[0], m.ev[1]); else if (curEvent) setEvent(null);
    if (m.pz && !paused) { paused = m.pz; pausedLeft = roundEndAt ? Math.max(0, roundEndAt - Date.now()) : 0; } // joined while paused
    else if (!m.pz && paused) paused = null;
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
      case 'snipe': {
        sfx.snipe(m.x, m.y);
        for (let i = 0; i < 10; i++) { const a = m.a + rand(-0.15, 0.15), sp = rand(150, 420); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.12, max: 0.12, size: 2, grav: 0, color: '#fff3c0' }); }
        particles.push({ type: 'smoke', x: m.x, y: m.y, vx: Math.cos(m.a) * 40, vy: -8, life: 0.9, max: 0.9, size: 4, grav: 0, color: '220,220,220' });
        break;
      }
      case 'rail': {
        sfx.rail(m.x, m.y);
        bolts.push({ pts: [[m.x, m.y], [m.ex, m.ey]], life: 0.35, max: 0.35, color: '#6fb8ff', w: 3 });
        for (const [x, y] of m.holes || []) applyCarve(x, y, m.r, false);
        for (let i = 0; i < 14; i++) { const t = Math.random(); particles.push({ type: 'spark', x: m.x + (m.ex - m.x) * t, y: m.y + (m.ey - m.y) * t, vx: rand(-30, 30), vy: rand(-30, 30), life: 0.5, max: 0.5, size: 1.4, grav: 0, color: '#9fd0ff' }); }
        if (m.id === myId) shake = Math.max(shake, 4);
        break;
      }
      case 'tesla': {
        sfx.zap(m.pts[0][0], m.pts[0][1], m.pts.length > 2);
        const pts = [];
        for (let i = 0; i + 1 < m.pts.length; i++) { // jagged bolt between each pair
          const [ax, ay] = m.pts[i], [bx, by] = m.pts[i + 1], n = 7;
          for (let k = 0; k <= n; k++) { const t = k / n, j = k === 0 || k === n ? 0 : rand(-9, 9); pts.push([ax + (bx - ax) * t - ((by - ay) / (Math.hypot(bx - ax, by - ay) || 1)) * j, ay + (by - ay) * t + ((bx - ax) / (Math.hypot(bx - ax, by - ay) || 1)) * j]); }
        }
        bolts.push({ pts, life: 0.22, max: 0.22, color: '#9fe8ff', w: 2, jitter: true });
        break;
      }
      case 'tp':
        sfx.tp(m.x, m.y); sfx.tp(m.ex, m.ey);
        for (const [x, y, inw] of [[m.x, m.y, 0], [m.ex, m.ey, 1]]) for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, sp = rand(40, 140); particles.push({ type: 'spark', x: x + (inw ? Math.cos(a) * 20 : 0), y: y + (inw ? Math.sin(a) * 20 : 0), vx: Math.cos(a) * sp * (inw ? -0.5 : 1), vy: Math.sin(a) * sp * (inw ? -0.5 : 1), life: 0.45, max: 0.45, size: 1.6, grav: 0, color: `hsl(${rand(180, 320)},90%,70%)` }); }
        break;
      case 'airstrike':
        sfx.siren(m.x, cam.y + H / zoom / 2);
        strikeMarks.push({ x: m.x, life: 3 });
        break;
      case 'vortex': sfx.vortex(m.x, m.y); break;
      case 'stick': noise(volAt(m.x, m.y) * 0.3, 0.08, 'lowpass', 900, 300, 2); break;
      case 'beep': bell(volAt(m.x, m.y) * 0.08, 1800, 0.08); break;
      case 'catch': if (m.id === myId) noise(0.2, 0.05, 'bandpass', 1200, 800, 3); break;
      case 'bounce': if (Math.random() < 0.7) bell(volAt(m.x, m.y) * 0.05, rand(2400, 3200), 0.06, 0, METAL); break;
      case 'ricochet': noise(volAt(m.x, m.y) * 0.35, 0.12, 'bandpass', 3200, 900, 2); break;
      case 'mud': {
        applyFill(m.x, m.y, m.r);
        thump(volAt(m.x, m.y) * 0.4, 140, 50, 0.25); noise(volAt(m.x, m.y) * 0.3, 0.2, 'lowpass', 700, 150);
        for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, sp = rand(60, 200); particles.push({ type: 'debris', x: m.x + Math.cos(a) * m.r, y: m.y + Math.sin(a) * m.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: rand(0.5, 1.2), max: 1.2, size: rand(1.5, 2.8), grav: 1, color: '#6b4a2a' }); }
        break;
      }
      case 'molotov':
        sfx.shatter(m.x, m.y);
        for (let i = 0; i < 10; i++) particles.push({ type: 'spark', x: m.x, y: m.y, vx: rand(-140, 140), vy: rand(-180, 20), life: 0.45, max: 0.45, size: 1.4, grav: 0.8, color: '#bfe6a8' });
        for (let i = 0; i < 14; i++) { const life = rand(0.3, 0.6); particles.push({ type: 'flame', x: m.x + rand(-6, 6), y: m.y + rand(-4, 2), vx: rand(-90, 90), vy: rand(-120, -20), life, max: life, size: 2, grav: 0 }); }
        break;
      case 'spill':
        particles.push({ type: 'text', x: m.x, y: m.y - 30, vx: 0, vy: -25, life: 2, max: 2, text: `◆ ${m.n} up for grabs!`, color: '#ffe08a', grav: 0 });
        bell(volAt(m.x, m.y) * 0.08, 1568, 0.5); bell(volAt(m.x, m.y) * 0.06, 2093, 0.5, 0.08);
        break;
      case 'power': {
        const P = POWER_INFO[m.kind];
        bell(volAt(m.x, m.y) * 0.1, 1046, 0.6); bell(volAt(m.x, m.y) * 0.08, 1568, 0.6, 0.07); bell(volAt(m.x, m.y) * 0.07, 2093, 0.7, 0.14);
        for (let i = 0; i < 20; i++) { const a = Math.random() * TAU, sp = rand(60, 180); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, max: 0.5, size: 1.8, grav: 0, color: P ? P.col : '#fff' }); }
        if (m.id !== myId && P) { const who = nameOf(m.id); feed.push({ parts: [[who.n, who.c], [' got ', '#9a92b0'], [P.name, P.col]], t: 5 }); }
        break;
      }
      case 'fuse': noise(volAt(m.x, m.y) * 0.3, 0.25, 'highpass', 5000, 2500); break;
      case 'portal': if (m.id !== myId) portalFx(m.x, m.y, m.ex, m.ey); break;
      case 'pad': if (m.id !== myId) padFx(m.x, m.y); break;
      case 'crush': {
        const v = volAt(m.x, m.y);
        thump(v * 0.6, 70, 30, 0.35); noise(v * 0.4, 0.3, 'lowpass', 600, 100);
        particles.push({ type: 'text', x: m.x, y: m.y - 22, vx: 0, vy: -40, life: 1, max: 1, text: 'CRUSH!', color: '#d8c3a5', grav: 0 });
        break;
      }
      case 'thud': {
        const v = volAt(m.x, m.y) * Math.min(1, m.v / 600);
        thump(v * 0.5, 60, 30, 0.25); noise(v * 0.25, 0.25, 'lowpass', 500, 90);
        for (let i = 0; i < 8; i++) particles.push({ type: 'smoke', x: m.x + rand(-10, 10), y: m.y, vx: rand(-60, 60), vy: rand(-30, -5), life: rand(0.4, 0.8), max: 0.8, size: rand(2.5, 4.5), grav: 0, color: '170,150,120' });
        break;
      }
      case 'lockon': {
        const v = m.id === myId ? 0.5 : volAt(m.x, m.y) * 0.5;
        bell(v * 0.18, 1760, 0.08, 0, METAL); bell(v * 0.18, 1760, 0.08, 0.12, METAL);
        break;
      }
      case 'sentrydown':
        for (let i = 0; i < 14; i++) particles.push({ type: 'debris', x: m.x + rand(-6, 6), y: m.y - 8, vx: rand(-160, 160), vy: rand(-260, -60), life: rand(0.6, 1.2), max: 1.2, size: rand(1.5, 3), grav: 1, color: '#59626e' });
        if (m.id === myId) particles.push({ type: 'text', x: m.x, y: m.y - 30, vx: 0, vy: -35, life: 1.6, max: 1.6, text: 'SENTRY DOWN', color: '#ffd59a', grav: 0, big: true });
        break;
      case 'ragespent': // our kill used up the kept Berserker bonus
        particles.push({ type: 'text', x: m.x, y: m.y - 30, vx: 0, vy: -35, life: 1.4, max: 1.4, text: 'RAGE SPENT', color: '#ff8a7a', grav: 0, big: true });
        break;
      case 'berserk': {
        sfx.roar(m.x, m.y);
        for (let i = 0; i < 24; i++) { const a = Math.random() * TAU, sp = rand(60, 200); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: rand(0.3, 0.6), max: 0.6, size: rand(1.4, 2.4), grav: 0.3, color: i % 3 ? '#ff3b30' : '#ffb0a0' }); }
        particles.push({ type: 'text', x: m.x, y: m.y - 26, vx: 0, vy: -40, life: 1.3, max: 1.3, text: 'BERSERK!', color: '#ff3b30', grav: 0, big: m.id === myId });
        if (m.id === myId) shake = Math.max(shake, 4);
        break;
      }
      case 'bubble': {
        sfx.bubble(m.x, m.y);
        for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; particles.push({ type: 'spark', x: m.x + Math.cos(a) * 8, y: m.y + Math.sin(a) * 8, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.3, max: 0.3, size: 1.5, grav: 0, color: '#9fe4ff' }); }
        break;
      }
      case 'lance': {
        sfx.charge(m.x, m.y);
        for (let i = 0; i < 10; i++) particles.push({ type: 'smoke', x: m.x - m.f * 4 + rand(-4, 4), y: m.y + R, vx: -m.f * rand(40, 140), vy: rand(-60, -10), life: rand(0.4, 0.8), max: 0.8, size: rand(2.5, 4), grav: 0, color: '190,170,140' });
        if (m.id === myId) particles.push({ type: 'text', x: m.x, y: m.y - 26, vx: 0, vy: -40, life: 1, max: 1, text: 'CHARGE!', color: '#ffd24a', grav: 0, big: true });
        break;
      }
      case 'lancehit': {
        sfx.lanceHit(m.x, m.y);
        if (m.id === myId) shake = Math.max(shake, 5);
        for (let i = 0; i < 14; i++) { const a = (m.f > 0 ? 0 : Math.PI) + rand(-0.9, 0.9), sp = rand(80, 260); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: rand(0.2, 0.45), max: 0.45, size: rand(1.2, 2.2), grav: 0.5, color: i % 3 ? '#ffe08a' : '#ffffff' }); }
        particles.push({ type: 'text', x: m.x, y: m.y - 18, vx: 0, vy: -45, life: 1, max: 1, text: 'SKEWERED!', color: '#ff6b4a', grav: 0, big: m.id === myId });
        break;
      }
      case 'shieldhit':
        sfx.shieldHit(m.x, m.y, m.b);
        for (let i = 0; i < 5; i++) particles.push({ type: 'spark', x: m.x, y: m.y, vx: rand(-110, 110), vy: rand(-110, 110), life: 0.22, max: 0.22, size: 1.4, grav: 0, color: m.b ? '#9fe4ff' : '#ffe38a' });
        break;
      case 'deflect':
        particles.push({ type: 'text', x: m.x, y: m.y - 10, vx: 0, vy: -50, life: 0.7, max: 0.7, text: 'DEFLECT', color: '#ffd66b', grav: 0 });
        break;
      case 'clank':
        sfx.clank(m.x, m.y);
        for (let i = 0; i < 6; i++) particles.push({ type: 'spark', x: m.x + rand(-26, 26), y: m.y + rand(-4, 4), vx: rand(-90, 90), vy: rand(-110, 10), life: 0.3, max: 0.3, size: 1.5, grav: 0.6, color: '#ffe2a0' });
        break;
      case 'pod': sfx.pod(m.x, m.y); particles.push({ type: 'smoke', x: m.x, y: m.y, vx: -Math.cos(m.a) * 50, vy: -Math.sin(m.a) * 50 - 10, life: 0.5, max: 0.5, size: 3, grav: 0, color: '230,225,220' }); break;
      case 'head': {
        const mine = m.by === myId, vic = m.id === myId;
        sfx.head(m.x, m.y, mine);
        particles.push({ type: 'text', x: m.x, y: m.y - 22, vx: 0, vy: -40, life: 1.4, max: 1.4, text: 'HEADSHOT!', color: '#ff4a6b', grav: 0, big: true });
        for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, sp = rand(60, 200); particles.push({ type: 'debris', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: rand(0.5, 1), max: 1, size: rand(1.2, 2.2), grav: 1, color: '#c0182f' }); }
        if (mine) showAnnounce('HEADSHOT', '#ff4a6b', 1.2);
        if (vic) me.hurtFlash = 1;
        break;
      }
      case 'armor':
        sfx.armor(m.x, m.y);
        particles.push({ type: 'text', x: m.x, y: m.y - 14, vx: 0, vy: -35, life: 1.4, max: 1.4, text: '+50 armor', color: '#9cc8ff', grav: 0 });
        for (let i = 0; i < 12; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0.45, max: 0.45, size: 2, grav: 0, color: '#bcd8ff' }); }
        break;
      case 'flag': flagFx(m); break;
      case 'mg': {
        sfx.mg(m.x, m.y);
        for (let i = 0; i < 3; i++) {
          const a = m.a + rand(-0.25, 0.25), sp = rand(120, 260);
          particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.08, max: 0.08, size: 1.8, grav: 0, color: '#ffe08a' });
        }
        break;
      }
      case 'fdmg': {
        const p = posOf(m.id);
        if (p) particles.push({ type: 'text', x: p.x + rand(-6, 6), y: p.y - 16, vx: 0, vy: -50, life: 0.8, max: 0.8, text: '-' + m.d, color: '#ff9a3c', grav: 0 });
        break;
      }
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
        // make it obvious who got it: yours is big and bright, others show their name
        const mine = m.id === myId, who = mine ? null : remotes.get(m.id);
        sfx.gem(m.x, m.y, mine);
        if (mine) { me.gemFlash = 1; particles.push({ type: 'text', x: m.x, y: m.y - 14, vx: 0, vy: -45, life: 1.4, max: 1.4, text: '+' + m.v + ' ◆' + (m.air ? ' mid-air!' : ''), color: '#7ff7ff', grav: 0, big: true }); }
        else particles.push({ type: 'text', x: m.x, y: m.y - 12, vx: 0, vy: -35, life: 1.1, max: 1.1, text: (who ? who.name : '?') + ' +' + m.v, color: who ? who.color : '#bbb', grav: 0 });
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

  function explosionFx(x, y, r, small, mini) {
    if (mini) { // rocket pod: a sharp little blast
      sfx.miniboom(x, y);
      shake = Math.max(shake, 2.5 * clamp(1 - Math.hypot(x - (cam.x + W / zoom / 2), y - (cam.y + H / zoom / 2)) / 700, 0, 1));
      particles.push({ type: 'flash', x, y, life: 0.15, max: 0.15, size: r * 1.6, grav: 0, vx: 0, vy: 0 });
      for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, sp = rand(60, 260); particles.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.4), max: 0.4, size: 1.6, grav: 0.5, color: Math.random() < 0.5 ? '#ffd27a' : '#ff8a3d' }); }
      for (let i = 0; i < 3; i++) particles.push({ type: 'smoke', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: rand(-20, 20), vy: rand(-30, -5), life: rand(0.6, 1.1), max: 1.1, size: rand(4, 7), grav: 0, color: '70,64,66' });
      return;
    }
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
      const g = p.flag || p.type === 'missile' || p.type === 'ricochet' || p.type === 'boomerang' ? 0 : p.type === 'pellet' ? C.GRAVITY * 0.15 : p.type === 'bullet' ? C.GRAVITY * 0.05 : p.type === 'slug' ? C.GRAVITY * 0.02 : p.type === 'mini' ? C.GRAVITY * 0.25 : p.type === 'drill' ? C.GRAVITY * 0.12 : C.GRAVITY;
      const ex = p.tx + p.tvx * age, ey = p.ty + p.tvy * age + 0.5 * g * age * age;
      if (Math.hypot(ex - p.x, ey - p.y) > 80) { p.x = ex; p.y = ey; }
      const k = Math.min(1, dt * 30);
      p.x += (ex - p.x) * k; p.y += (ey - p.y) * k;
      if ((p.type === 'bomb' || p.type === 'meteor') && !p.whistled && p.y > cam.y - 200) { p.whistled = true; sfx.whistle(p.x, p.y); }
      if (p.type === 'meteor') {
        if (Math.random() < 0.9) { const life = rand(0.2, 0.4); particles.push({ type: 'flame', x: p.x + rand(-3, 3), y: p.y + rand(-3, 3), vx: -p.tvx * 0.2 + rand(-20, 20), vy: -p.tvy * 0.2 + rand(-20, 20), life, max: life, size: 2.5, grav: 0 }); }
        if (Math.random() < 0.5) particles.push({ type: 'smoke', x: p.x, y: p.y, vx: rand(-10, 10), vy: rand(-10, 0), life: rand(0.5, 0.9), max: 0.9, size: rand(3, 5), grav: 0, color: '90,80,75' });
      }
      if (p.type === 'drill' && Math.random() < 0.5) particles.push({ type: 'smoke', x: p.x, y: p.y, vx: rand(-8, 8), vy: rand(-10, 0), life: 0.4, max: 0.4, size: 2, grav: 0, color: terrain && terrain.solid(p.x, p.y) ? '140,110,80' : '220,215,210' });
      if (p.type === 'ricochet' && Math.random() < 0.8) particles.push({ type: 'spark', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.18, max: 0.18, size: 1.6, grav: 0, color: '#b6ff6a' });
      if (p.type === 'dynamite' && Math.random() < 0.6) particles.push({ type: 'spark', x: p.x + rand(-2, 2), y: p.y - 6, vx: rand(-40, 40), vy: rand(-80, -20), life: 0.2, max: 0.2, size: 1.2, grav: 0.4, color: '#ffd27a' });
      if (p.type === 'vortex' && p.flag) for (let k = 0; k < 3; k++) { const a = Math.random() * TAU, r = rand(60, WEAPONS[VORTEX].reach); particles.push({ type: 'spark', x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r, vx: -Math.cos(a) * r * 2.2 - Math.sin(a) * 120, vy: -Math.sin(a) * r * 2.2 + Math.cos(a) * 120, life: 0.4, max: 0.4, size: 1.5, grav: 0, color: '#c79bff' }); }
      if (p.type === 'mini' && Math.random() < 0.7) particles.push({ type: 'smoke', x: p.x, y: p.y, vx: rand(-8, 8), vy: rand(-10, 0), life: rand(0.25, 0.5), max: 0.5, size: rand(1.5, 2.8), grav: 0, color: '225,220,215' });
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
      if (p.type === 'flame') { // same motion as the server's flame puffs: slows down, rises, stops on rock
        if (p.stuck) continue;
        p.vx *= 1 - 2 * dt; p.vy = p.vy * (1 - 2 * dt) - 140 * dt;
        const fx = p.x + p.vx * dt, fy = p.y + p.vy * dt;
        if (terrain && terrain.solid(fx, fy)) p.stuck = true; else { p.x = fx; p.y = fy; }
        continue;
      }
      const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
      if ((p.type === 'debris' || p.type === 'drop') && terrain && terrain.solid(nx, ny)) {
        p.vx *= -0.3; p.vy *= -0.3;
        if (p.type === 'drop') p.life = 0;
      } else { p.x = nx; p.y = ny; }
    }
    if (particles.length > 1500) particles.splice(0, particles.length - 1500);
  }

  // flamethrower visuals: local particles that follow each flamer's aim (the damage happens on the server)
  const FLAME = WEAPONS.findIndex((w) => w.key === 'flame');
  let lastFlamers = 0;
  function updateFlameFx(dt) {
    const FW = WEAPONS[FLAME];
    let flamers = 0, loud = 0;
    const emit = (x, y, aim, vx, vy) => {
      flamers++; loud = Math.max(loud, volAt(x, y));
      const n = Math.floor(dt * 50 + Math.random());
      for (let i = 0; i < n; i++) {
        const a = aim + (Math.random() - 0.5) * 2 * FW.spread, sp = FW.speed * rand(0.85, 1.1), life = FW.life * rand(0.8, 1.1);
        particles.push({ type: 'flame', x: x + Math.cos(aim) * (R + 8), y: y + Math.sin(aim) * (R + 8), vx: Math.cos(a) * sp + vx * 0.5, vy: Math.sin(a) * sp + vy * 0.5, life, max: life, size: 2, grav: 0 });
      }
    };
    const burn = (x, y) => {
      if (Math.random() < dt * 16) particles.push({ type: 'flame', small: true, x: x + rand(-5, 5), y: y + rand(-4, 6), vx: rand(-15, 15), vy: -50, life: 0.35, max: 0.35, size: 1.5, grav: 0 });
    };
    if (me.alive && me.flaming && me.weapon === FLAME && (me.fuel ?? 1) > 0) emit(me.x, me.y, me.aim, me.vx, me.vy);
    if (me.alive && me.burning) burn(me.x, me.y);
    for (const r of remotes.values()) {
      if (!r.alive) continue;
      if (r.flaming) emit(r.x, r.y, r.aim, r.vx || 0, r.vy || 0);
      if (r.burning) burn(r.x, r.y);
    }
    // molotov puddles: licking flames + the same roar, by the nearest one
    for (const f of fires) {
      const v = volAt(f[0], f[1]);
      if (v > 0.06) { flamers++; loud = Math.max(loud, v * 0.7); }
      const k = 0.4 + f[2] * 0.6;
      if (Math.random() < dt * 22 * k) { const life = rand(0.25, 0.5) * k; particles.push({ type: 'flame', small: Math.random() < 0.5, x: f[0] + rand(-4, 4), y: f[1] - 1, vx: rand(-12, 12), vy: rand(-70, -30), life, max: life, size: 2, grav: 0 }); }
      if (Math.random() < dt * 2.5) particles.push({ type: 'smoke', x: f[0], y: f[1] - 10, vx: rand(-10, 10), vy: -30, life: 1, max: 1, size: 3, grav: 0, color: '70,62,58' });
    }
    if (flamers > lastFlamers) sfx.ignite(me.x, me.y, loud);
    lastFlamers = flamers;
    if (flameGain) flameGain.gain.setTargetAtTime(flamers ? 0.5 * loud : 0, actx.currentTime, 0.05);
    if (me.alive && me.burning && Math.random() < dt * 10) noise(0.05, 0.03, 'highpass', 3000, 2000); // crackle
  }

  // jetpack exhaust: flame + smoke puffs from the pack, and the thrust loop
  let lastJetters = 0;
  function updateJetFx(dt) {
    let jetters = 0, loud = 0;
    const emit = (x, y, facing, vx, vy) => {
      jetters++; loud = Math.max(loud, volAt(x, y));
      const nx = x - facing * 6, ny = y + 4;
      const n = Math.floor(dt * 70 + Math.random());
      for (let i = 0; i < n; i++) {
        const life = rand(0.12, 0.22);
        particles.push({ type: 'flame', small: true, x: nx + rand(-1.5, 1.5), y: ny, vx: vx * 0.3 + rand(-25, 25), vy: vy * 0.3 + rand(260, 360), life, max: life, size: 1.5, grav: 0 });
      }
      if (Math.random() < dt * 22) particles.push({ type: 'smoke', x: nx, y: ny + 8, vx: rand(-20, 20), vy: rand(60, 110), life: 0.6, max: 0.6, size: 3, grav: 0, color: '190,185,180' });
    };
    if (me.alive && me.jetting) emit(me.x, me.y, me.facing, me.vx, me.vy);
    for (const r of remotes.values()) if (r.alive && r.jet) emit(r.x, r.y, r.facing, r.tvx || 0, 0);
    if (jetters > lastJetters) noise(0.25 * loud, 0.12, 'lowpass', 900, 300); // ignition whump
    lastJetters = jetters;
    if (jetGain) jetGain.gain.setTargetAtTime(jetters ? 0.45 * loud : 0, actx.currentTime, 0.04);
  }

  const LASER = WEAPONS.findIndex((w) => w.key === 'laser');
  const BUBBLE_W = WEAPONS.findIndex((w) => w.key === 'bubble');
  const DEFLECT_W = WEAPONS.findIndex((w) => w.key === 'deflector');
  // does remote r's shield stop something coming from (fx, fy) at (x, y)?
  const remoteShield = (r, x, y, fx, fy) => {
    if (r.bubble) return Math.hypot(r.x - x, r.y - y) < WEAPONS[BUBBLE_W].radius;
    if (!r.def || Math.hypot(r.x - x, r.y - y) > WEAPONS[DEFLECT_W].radius) return false;
    let da = Math.atan2(fy - r.y, fx - r.x) - r.aim; da = Math.atan2(Math.sin(da), Math.cos(da));
    return Math.abs(da) < WEAPONS[DEFLECT_W].arc;
  };
  const TELEPORT = WEAPONS.findIndex((w) => w.key === 'teleport');
  const VORTEX = WEAPONS.findIndex((w) => w.key === 'vortex');
  const SNIPER = WEAPONS.findIndex((w) => w.key === 'sniper');
  let beams = [], lastBeamCount = 0;
  function traceLocalBeam() {
    const w = WEAPONS[LASER], dx = Math.cos(me.aim), dy = Math.sin(me.aim);
    const sx = me.x + dx * (R + 4), sy = me.y + dy * (R + 4);
    for (let t = 0; t <= w.range; t += 2) {
      const x = sx + dx * t, y = sy + dy * t;
      if (terrain.solid(x, y) || y > C.WATER_Y) return { x1: sx, y1: sy, x2: x, y2: y, hit: true, color: me.color };
      for (const r of remotes.values()) if (r.alive && (Math.hypot(r.x - x, r.y - y) < R + 1.5 || remoteShield(r, x, y, me.x, me.y))) return { x1: sx, y1: sy, x2: x, y2: y, hit: true, color: me.color };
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
      const wob = 1 + Math.sin(time * 7) * 0.08 + (Math.random() - 0.5) * 0.12;
      for (const h of humBands) h.bp.frequency.setTargetAtTime(h.f * (on ? wob : 1), t, 0.03);
      if (on && Math.random() < dt * 28) noise(0.12 * Math.max(hum, sizzle), rand(0.01, 0.03), 'highpass', rand(2000, 6000), 1500); // arc crackle
    }
  }
  function drawBolts() {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const b of bolts) {
      const a = b.life / b.max;
      for (const [w, al, col] of [[b.w * 3, 0.25, b.color], [b.w, 0.9, b.color], [b.w * 0.4, 1, '#ffffff']]) {
        ctx.globalAlpha = al * a; ctx.strokeStyle = col; ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(b.pts[0][0], b.pts[0][1]);
        for (let i = 1; i < b.pts.length; i++) ctx.lineTo(b.pts[i][0] + (b.jitter ? rand(-1.5, 1.5) : 0), b.pts[i][1] + (b.jitter ? rand(-1.5, 1.5) : 0));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    for (const s of strikeMarks) { // airstrike incoming: dashed line from the sky and a blinking target where it'll land
      const a = Math.min(1, s.life), blink = Math.sin(time * 18) > 0 ? 1 : 0.45;
      if (s.gy === undefined) { s.gy = C.MAP_H; for (let y = 0; y < C.MAP_H; y += 4) if (terrain.solid(s.x, y)) { s.gy = y; break; } }
      ctx.strokeStyle = `rgba(255,70,50,${0.45 * a * blink})`; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(s.x, Math.min(cam.y, s.gy)); ctx.lineTo(s.x, s.gy); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,70,50,${0.9 * a * blink})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(s.x, s.gy - 2, 70, 14, 0, 0, TAU); ctx.stroke();
      ctx.fillStyle = `rgba(255,70,50,${0.9 * a * blink})`; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⚠ AIRSTRIKE', s.x, s.gy - 22);
    }
  }
  function updateBolts(dt) {
    for (const b of bolts) b.life -= dt;
    bolts = bolts.filter((b) => b.life > 0);
    for (const s of strikeMarks) s.life -= dt;
    strikeMarks = strikeMarks.filter((s) => s.life > 0);
    if (weaponToast > 0) weaponToast -= dt;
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
      const look = me.weapon === SNIPER ? 0.6 : 0.3; // the sniper looks further ahead
      const offX = ((mouse.x - W / 2) / zoom) * look, offY = ((mouse.y - H / 2) / zoom) * look;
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
    ['jet', 'Jetpack (hold)', ['ShiftLeft', 'KeyJ']],
    ['dig', 'Dig toward the cursor', ['KeyX', 'KeyF']],
    ['fire', 'Fire (hold to charge)', []],
    ['rope', 'Shoot / release rope', []],
    ['prev', 'Previous weapon', ['KeyQ']],
    ['next', 'Next weapon', ['KeyE']],
    // weapon keys: each one cycles through its column of the weapon grid (1: Bazooka → Molotov → Dynamite …)
    ...Array.from({ length: 10 }, (_, k) => ['w' + (k + 1), WEAPONS.filter((_, i) => i % 10 === k).map((w) => w.name).join(' / '), ['Digit' + ((k + 1) % 10)]]),
    ['botAdd', 'Add a bot', ['KeyB']],
    ['botDel', 'Remove a bot', ['KeyN']],
    ['help', 'Show / hide help', ['KeyH']],
    ['pause', 'Pause / resume (for everyone)', ['KeyP']],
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
    if (id === 'pause') { net({ t: 'pause' }); return; }
    if (paused && id !== 'help' && id !== 'keys') return; // frozen
    if (id === 'jump') {
      if (me.rope.state !== 0) {
        if (me.rope.state === 2) me.vy -= 60;
        resetRope();
      } else me.jumpQueued = 0.15;
    } else if (id === 'up') { if (me.rope.state === 0) me.jumpQueued = 0.15; }
    else if (id === 'dig') setDig(true);
    else if (id === 'fire') startFire();
    else if (id === 'rope') toggleRope();
    else if (id === 'prev') selectWeapon(me.weapon - 1, -1);
    else if (id === 'next') selectWeapon(me.weapon + 1, 1);
    else if (/^w\d+$/.test(id)) {
      const k = +id.slice(1) - 1, col = WEAPONS.map((_, i) => i).filter((i) => i % 10 === k && (!wOff[i] || i === me.weapon));
      if (col.length) selectWeapon(col[(col.indexOf(me.weapon) + 1) % col.length]);
    }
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
  function applyMatchInfo(m) {
    curCfg = cleanSettings(m.cfg || { mode: m.mode, target: m.target, time: m.timeLimit, loss: m.loss });
    gameMode = curCfg.mode;
    harvestTarget = curCfg.target;
    timeLimit = curCfg.time;
    deathLoss = curCfg.loss;
    wOff = weaponsOff(curCfg);
    if (wOff[me.weapon]) selectWeapon(me.weapon + 1, 1);
    roundEndAt = m.endsIn ? Date.now() + m.endsIn : 0;
  }
  const matchForm = buildCfgForm(document.getElementById('m_cfg'), {});
  function fillMatchForm() { matchForm.set(curCfg); }
  document.getElementById('m_apply').onclick = () => {
    const next = matchForm.get();
    if (SETTINGS.some((st) => st.map && next[st.key] !== curCfg[st.key]) && !confirm('This starts a new round on a new map. Continue?')) return;
    net({ t: 'settings', cfg: next });
    closeKeyCfg();
  };
  document.getElementById('m_export').onclick = () => exportSettings(matchForm.get());
  document.getElementById('m_import').onclick = () => importInto(matchForm);
  // movement key presets (everything else keeps its keys unless a preset key takes it)
  const PRESETS = {
    wasd: { left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], jump: ['Space'], jet: ['ShiftLeft', 'KeyJ'], dig: ['KeyX', 'KeyF'], prev: ['KeyQ'], next: ['KeyE'] },
    esdf: { left: ['KeyS', 'ArrowLeft'], right: ['KeyF', 'ArrowRight'], up: ['KeyE', 'ArrowUp'], down: ['KeyD', 'ArrowDown'], jump: ['Space'], jet: ['ShiftLeft', 'KeyJ'], dig: ['KeyA', 'KeyG'], prev: ['KeyW'], next: ['KeyR'] },
    arrows: { left: ['ArrowLeft', null], right: ['ArrowRight', null], up: ['ArrowUp', null], down: ['ArrowDown', null], jump: ['Space', 'ShiftRight'], jet: ['Enter', 'Quote'], dig: ['Slash', 'ControlRight'], prev: ['Comma', null], next: ['Period', null] },
  };
  function applyPreset(name) {
    const P = PRESETS[name], used = new Set(Object.values(P).flat().filter(Boolean));
    for (const [id] of ACTIONS) if (!P[id]) binds[id] = binds[id].map((c) => (used.has(c) ? null : c));
    for (const id in P) binds[id] = [P[id][0] || null, P[id][1] || null];
    rebuildBinds(); capture = null; renderKeyCfg();
  }
  for (const n of Object.keys(PRESETS)) document.getElementById('preset_' + n).onclick = () => applyPreset(n);
  const menuOpen = () => !cfgEl.classList.contains('hidden');
  function openKeyCfg() {
    document.getElementById('m_match').style.display = connected && myId ? '' : 'none';
    if (connected && myId) fillMatchForm();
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
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); selectWeapon(me.weapon + (e.deltaY > 0 ? 1 : -1), e.deltaY > 0 ? 1 : -1); }, { passive: false });

  playBtn.onclick = () => {
    initAudio();
    me.name = (nameEl.value || '').trim().slice(0, 16) || 'Ninja' + ((Math.random() * 100) | 0);
    me.color = chosenColor;
    me.skin = chosenSkin;
    localStorage.setItem('shrapnel.name', nameEl.value.trim());
    localStorage.setItem('shrapnel.color', chosenColor);
    localStorage.setItem('shrapnel.skin', String(chosenSkin));
    localStorage.setItem('shrapnel.bots', botsEl.value);
    localStorage.setItem('shrapnel.diff', document.getElementById('diff').value);
    localStorage.setItem('shrapnel.cfg', JSON.stringify(joinForm.get()));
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
  function drawTag(x, y, name, color, hp, armor, gemsN) {
    ctx.font = 'bold 7px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const showGems = gameMode === 'harvest';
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
    ctx.fillStyle = hp > 50 ? '#5fe07a' : hp > 25 ? '#ffc94a' : '#ff5b4a';
    ctx.fillRect(x - 10, y - 16, (20 * Math.max(0, hp)) / 100, 3);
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
  // the leader's crown
  function drawCrown(x, y) {
    const top = gameMode === 'harvest' ? y - 40 : y - 32, bob = Math.sin(time * 3) * 1;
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
      if (r.pw !== 'gh') drawTag(r.x, r.y, r.name, r.color, r.hp, r.armor, r.gems);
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
  function drawHud() {
    // hurt vignette
    if (me.hurtFlash > 0) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,0,0)');
      g.addColorStop(1, `rgba(200,0,0,${me.hurtFlash * 0.6})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (me.alive && me.hp <= 30) { // low health: pulsing red edges
      const p = (0.5 + 0.5 * Math.sin(time * (4 + (30 - me.hp) / 6))) * (1 - me.hp / 40);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, `rgba(150,0,0,${0.25 + p * 0.35})`);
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
    if (hitMark > 0) { // hit marker
      const a = hitMark, k = 5 + (1 - a) * 4;
      ctx.strokeStyle = hitKill ? `rgba(255,70,70,${a})` : `rgba(255,255,255,${a})`; ctx.lineWidth = hitKill ? 2.5 : 2;
      ctx.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.moveTo(cx + sx * k, cy + sy * k); ctx.lineTo(cx + sx * (k + 6), cy + sy * (k + 6)); }
      ctx.stroke();
    }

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
    // weapon grid: one column per number key (pressing it again goes down the column)
    const rows = Math.ceil(WEAPONS.length / 10), SW = 44, SH = 30, panelH = Math.max(70, rows * (SH + 3) + 14);
    const px = 16, py = H - panelH - 16;
    ctx.fillStyle = 'rgba(12,10,26,0.7)';
    roundRect(px, py, 170 + 10 * (SW + 3) + 6, panelH, 10); ctx.fill();
    ctx.fillStyle = '#ffd59a'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left';
    if (panelH > 80) {
      ctx.fillText(WEAPONS[me.weapon].name, px + 12, py + 78);
      const tip = WEAPON_TIPS[WEAPONS[me.weapon].key];
      if (tip) { // wrapped into the space left of the grid
        ctx.save(); ctx.font = '9px system-ui, sans-serif'; ctx.fillStyle = '#9a92b0';
        let line = '', ly = py + 91;
        for (const word of tip.split(' ')) {
          if (line && ctx.measureText(line + ' ' + word).width > 150) { ctx.fillText(line, px + 12, ly); ly += 11; line = word; } else line = line ? line + ' ' + word : word;
        }
        if (line) ctx.fillText(line, px + 12, ly);
        ctx.restore();
      }
    }
    ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillStyle = me.color; ctx.fillText(me.name, px + 12, py + 20);
    const hpw = 130, hp = me.alive ? me.hp : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 12, py + 30, hpw, 10);
    ctx.fillStyle = hp > 50 ? '#5fe07a' : hp > 25 ? '#ffc94a' : '#ff5b4a';
    ctx.fillRect(px + 12, py + 30, (hpw * hp) / C.MAX_HP, 10);
    if (me.armor > 0) { ctx.fillStyle = '#8fc0ff'; ctx.fillRect(px + 12, py + 42, (hpw * me.armor) / 100, 4); }
    ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`${Math.round(hp)} HP` + (me.armor > 0 ? ` · ${Math.round(me.armor)} armor` : ''), px + 12, py + 58);
    // jetpack fuel (vertical gauge)
    const jf = me.alive ? me.jetFuel ?? 1 : 0;
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 148, py + 28, 6, 32);
    ctx.fillStyle = jf > 0.25 ? '#7fd6ff' : '#ff8a4a';
    ctx.fillRect(px + 148, py + 28 + 32 * (1 - jf), 6, 32 * jf);
    ctx.fillStyle = '#b8afcf'; ctx.textAlign = 'right';
    ctx.fillText(`K ${me.kills}  D ${me.deaths}`, px + 152, py + 20); ctx.textAlign = 'left';
    for (let i = 0; i < WEAPONS.length; i++) {
      const bx = px + 166 + (i % 10) * (SW + 3), by = py + 7 + Math.floor(i / 10) * (SH + 3);
      const sel = i === me.weapon;
      if (wOff[i]) { // switched off in the match settings: a dim, crossed-out slot
        ctx.fillStyle = 'rgba(255,255,255,0.025)'; roundRect(bx, by, SW, SH, 5); ctx.fill();
        ctx.globalAlpha = 0.25; ctx.save(); ctx.translate(bx + 14, by + 13); ctx.scale(1.15, 1.15); drawWeapon(i, 0, 1); ctx.restore(); ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(255,90,74,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx + 4, by + SH - 4); ctx.lineTo(bx + SW - 4, by + 4); ctx.stroke();
        ctx.fillStyle = '#5d5670'; ctx.font = '8px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(WEAPONS[i].short || WEAPONS[i].name, bx + SW / 2, by + SH - 3); ctx.textAlign = 'left';
        continue;
      }
      ctx.fillStyle = sel ? 'rgba(255,179,71,0.25)' : 'rgba(255,255,255,0.06)';
      roundRect(bx, by, SW, SH, 5); ctx.fill();
      if (sel) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.5; ctx.stroke(); }
      ctx.save();
      ctx.translate(bx + 14, by + 13);
      ctx.scale(1.15, 1.15);
      drawWeapon(i, 0, 1);
      ctx.restore();
      ctx.fillStyle = sel ? '#ffd59a' : '#9a92b0';
      ctx.font = '8px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(WEAPONS[i].short || WEAPONS[i].name, bx + SW / 2, by + SH - 3);
      if (i < 10) { ctx.textAlign = 'left'; ctx.fillText(String((i + 1) % 10), bx + 3, by + 8); }
      const bar = (f, col) => { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx + 3, by + SH - 2, SW - 6, 2); ctx.fillStyle = col; ctx.fillRect(bx + 3, by + SH - 2, (SW - 6) * f, 2); };
      if (WEAPONS[i].stream) bar(me.fuel ?? 1, (me.fuel ?? 1) < 0.1 ? '#ff5b4a' : '#ff9a3c');
      if (WEAPONS[i].mag) { const [h, lock] = heatOf(i); bar(h, lock ? (Math.floor(time * 8) % 2 ? '#ff5b4a' : '#7a1a12') : `rgb(255,${Math.round(210 - 150 * h)},${Math.round(90 - 60 * h)})`); }
      if (WEAPONS[i].continuous) bar(me.laserEnergy, me.laserEnergy < 0.1 ? '#ff5b4a' : '#5ff0ff');
      if (WEAPONS[i].hold) bar(me.defEnergy ?? 1, (me.defEnergy ?? 1) < 0.1 ? '#ff5b4a' : '#ffd66b');
      if (WEAPONS[i].key === 'bubble' && me.bubble) bar(me.bubble / WEAPONS[i].dur, '#9fe4ff');
      if (WEAPONS[i].key === 'berserk' && me.bz) bar(me.bz / WEAPONS[i].dur, '#ff3b30');
      const cdf = WEAPONS[i].cooldown ? me.cd[i] / WEAPONS[i].cooldown : 0;
      if (cdf > 0) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx, by + SH * (1 - cdf), SW, SH * cdf); }
    }

    // wind: streaks drifting across the screen and an arrow at the top
    if (Math.abs(windNow) > 6) {
      const n = Math.min(40, Math.abs(windNow) / 3), sp = windNow * 6;
      ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1;
      for (let i = 0; i < n; i++) {
        const x = (((i * 977 + time * sp * (0.7 + (i % 5) * 0.12)) % (W + 120)) + W + 120) % (W + 120) - 60, y = (i * 211) % H + Math.sin(time * 2 + i) * 6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.sign(windNow) * (10 + Math.abs(windNow) * 0.15), y); ctx.stroke();
      }
    }
    if (windNow) {
      const cxw = 12 + 114, wy = 136, s = Math.min(1, Math.abs(windNow) / 200), len = 14 + s * 60, d = Math.sign(windNow); // under the minimap
      ctx.fillStyle = 'rgba(12,10,26,0.55)'; roundRect(12, wy, 228, 22, 8); ctx.fill();
      ctx.strokeStyle = s > 0.6 ? '#ff9a6a' : '#bfe8ff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cxw - (d * len) / 2, wy + 11); ctx.lineTo(cxw + (d * len) / 2, wy + 11); ctx.lineTo(cxw + (d * len) / 2 - d * 6, wy + 6); ctx.moveTo(cxw + (d * len) / 2, wy + 11); ctx.lineTo(cxw + (d * len) / 2 - d * 6, wy + 16); ctx.stroke();
      ctx.fillStyle = '#9a92b0'; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('wind', 20, wy + 14);
    }
    // bonus stats: everything currently boosting you (Berserker, Overdrive)
    if (me.alive && (me.bz > 0 || me.bd > 0 || me.pw === 'od')) {
      const py0 = (windNow ? 162 : 136) + (me.pw && POWER_INFO[me.pw] ? 40 : 0);
      const dmg = Math.round(((1 + (me.bd || 0) / 100) * (me.pw === 'od' ? 2 : 1) - 1) * 100);
      const parts = [];
      if (me.bz > 0) parts.push(`+${WEAPONS[BERSERK_W].regen} HP/s`);
      parts.push(`+${dmg}% damage`);
      ctx.fillStyle = 'rgba(12,10,26,0.7)'; roundRect(12, py0, 228, 34, 8); ctx.fill();
      if (me.bz <= 0 && me.bd > 0) parts.push('until your next kill');
      ctx.fillStyle = '#ff4a3a'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(me.bz > 0 ? `BONUS STATS · Berserk ${Math.ceil(me.bz)}s` : me.bd > 0 ? 'BONUS STATS · Rage kept' : 'BONUS STATS', 126, py0 + 14);
      ctx.fillStyle = '#ffd0c8'; ctx.font = '10px system-ui, sans-serif';
      ctx.fillText(parts.join('   '), 126, py0 + 27);
    }
    if (me.alive && me.pw && POWER_INFO[me.pw]) { // active power-up with its timer
      const P = POWER_INFO[me.pw], py0 = windNow ? 162 : 136;
      ctx.fillStyle = 'rgba(12,10,26,0.7)'; roundRect(12, py0, 228, 34, 8); ctx.fill();
      ctx.fillStyle = P.col; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${P.name}  ${Math.ceil(me.pt || 0)}s`, 126, py0 + 14);
      ctx.fillStyle = '#c9c0dd'; ctx.font = '9px system-ui, sans-serif';
      ctx.fillText(P.desc, 126, py0 + 27);
    }

    // scoreboard (top-right)
    const harvest = gameMode === 'harvest';
    let all = [{ name: me.name, color: me.color, k: me.kills, d: me.deaths, g: me.gems || 0, self: true, team: me.team }];
    for (const r of remotes.values()) all.push({ name: r.name, color: r.color, k: r.kills, d: r.deaths, g: r.gems || 0, team: r.team });
    all.sort(harvest ? (a, b) => b.g - a.g || b.k - a.k : gameMode === 'ctf' ? (a, b) => a.team - b.team || b.k - a.k : (a, b) => b.k - a.k || a.d - b.d);
    if (all.length > 12) { // lots of bots: top 11 + you
      const mine = all.findIndex((e) => e.self), more = all.length - 11;
      all = all.slice(0, 11).concat(mine >= 11 ? [all[mine]] : [all[11]]).concat([{ name: `… ${more - 1} more`, color: '#7d7495', k: '', d: '', g: '', more: true }]);
    }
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
      if (e.more) continue;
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
    if (!(curEvent && curEvent.k === 'dark')) for (const r of remotes.values()) if (r.alive && r.pw !== 'gh') { ctx.fillStyle = r.color; ctx.fillRect(mx + r.x * k - 2, my + r.y * k - 2, 4, 4); } // not in a blackout, nor Ghosts
    if (me.alive) { ctx.fillStyle = '#fff'; ctx.fillRect(mx + me.x * k - 3, my + me.y * k - 3, 6, 6); ctx.fillStyle = me.color; ctx.fillRect(mx + me.x * k - 2, my + me.y * k - 2, 4, 4); }
    ctx.fillStyle = '#ff6b6b';
    for (const c of crates.values()) ctx.fillRect(mx + c.x * k - 1.5, my + c.y * k - 1.5, 3, 3);
    ctx.fillStyle = '#9aa4b2';
    for (const m of terrain.movers) ctx.fillRect(mx + (m.x - m.w) * k, my + m.y * k - 1, m.w * 2 * k, 2);
    ctx.fillStyle = '#8fc0ff';
    for (const a of armors.values()) ctx.fillRect(mx + a.x * k - 1.5, my + a.y * k - 1.5, 3, 3);
    for (const a of powerups.values()) { ctx.fillStyle = (POWER_INFO[a.kind] || POWER_INFO.od).col; ctx.fillRect(mx + a.x * k - 2, my + a.y * k - 2, 4, 4); }
    for (const f of flags) {
      const p = f.carrier ? posOf(f.carrier) || f : f, fx = mx + p.x * k, fy = my + p.y * k;
      ctx.fillStyle = '#000'; ctx.fillRect(fx - 1, fy - 8, 7, 9);
      ctx.fillStyle = '#fff'; ctx.fillRect(fx, fy - 7, 1, 8);
      ctx.fillStyle = TEAM_COLORS[f.team]; ctx.fillRect(fx + 1, fy - 7, 4, 4);
    }
    // crystals: bright core with a black outline so they stand out on any terrain
    for (const g of gems.values()) {
      const gx = Math.round(mx + g.x * k), gy = Math.round(my + g.y * k);
      if (g.v >= 3) { // big: a plus sign, so it differs by shape, not only colour
        ctx.fillStyle = '#000'; ctx.fillRect(gx - 4, gy - 2, 8, 4); ctx.fillRect(gx - 2, gy - 4, 4, 8);
        ctx.fillStyle = '#ff8cf7'; ctx.fillRect(gx - 3, gy - 1, 6, 2); ctx.fillRect(gx - 1, gy - 3, 2, 6);
      } else {
        ctx.fillStyle = '#000'; ctx.fillRect(gx - 2.5, gy - 2.5, 5, 5);
        ctx.fillStyle = '#6ff4ff'; ctx.fillRect(gx - 1.5, gy - 1.5, 3, 3);
      }
    }

    if (winBanner) {
      winBanner.t -= 1 / 60;
      ctx.textAlign = 'center';
      ctx.font = 'bold 38px system-ui, sans-serif';
      const hv = winBanner.mode === 'harvest', tw = winBanner.team >= 0;
      const txt = tw ? (winBanner.team === me.team ? `YOUR TEAM WINS! (${TEAM_NAMES[winBanner.team]})` : `${TEAM_NAMES[winBanner.team]} team wins!`)
        : winBanner.none ? "Time's up: nobody scored" : winBanner.me ? (hv ? 'YOU WIN THE HARVEST!' : 'YOU WIN!') : `${winBanner.name} wins${hv ? ' the harvest' : ''}!`;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(txt, W / 2 + 2, H * 0.3 + 2);
      ctx.fillStyle = tw ? TEAM_COLORS[winBanner.team] : hv ? '#7ff7ff' : '#ffd24a'; ctx.fillText(txt, W / 2, H * 0.3);
      const sub = (winBanner.reason === 'time' && !winBanner.none ? "Time's up · " : '') + 'New map starting…';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(sub, W / 2 + 1.5, H * 0.3 + 29.5);
      ctx.fillStyle = '#eee'; ctx.fillText(sub, W / 2, H * 0.3 + 28);
    }
    // random event: name, what it does, time left (top centre, under the timer / CTF score)
    if (curEvent) {
      const E = EVENT_INFO[curEvent.k], left = Math.max(0, curEvent.until - time);
      const y0 = (roundEndAt ? 48 : 10) + (gameMode === 'ctf' ? 40 : 0);
      ctx.fillStyle = 'rgba(12,10,26,0.7)'; roundRect(W / 2 - 150, y0, 300, 36, 8); ctx.fill();
      ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillStyle = E.col;
      ctx.fillText(`${E.name}  ${Math.ceil(left)}s`, W / 2, y0 + 15);
      ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = '#c9c0dd'; ctx.fillText(E.desc, W / 2, y0 + 29);
      ctx.fillStyle = E.col; ctx.fillRect(W / 2 - 140, y0 + 33, 280 * Math.min(1, left / 22), 1.5);
    }
    // round timer (top centre)
    if (roundEndAt) {
      const left = Math.max(0, roundEndAt - Date.now()) / 1000;
      const txt = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
      ctx.textAlign = 'center'; ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(12,10,26,0.6)'; roundRect(W / 2 - 42, 10, 84, 32, 8); ctx.fill();
      ctx.fillStyle = left < 30 && Math.floor(left * 2) % 2 === 0 ? '#ff6b6b' : left < 30 ? '#ffb3b3' : '#f4ecdf';
      ctx.fillText(txt, W / 2, 34);
    }
    if (gameMode === 'harvest' && me.alive) {
      const fl = me.gemFlash || 0; me.gemFlash = Math.max(0, fl - 1 / 40);
      ctx.textAlign = 'left'; ctx.font = `bold ${16 + Math.round(fl * 8)}px system-ui, sans-serif`;
      ctx.fillStyle = fl > 0 ? `rgb(${Math.round(127 + 128 * fl)},247,255)` : '#7ff7ff';
      ctx.fillText(`◆ ${me.gems || 0} / ${harvestTarget}`, 16 + 12, H - Math.max(70, Math.ceil(WEAPONS.length / 10) * 33 + 14) - 26);
    }
    if (gameMode === 'ctf') {
      const y0 = roundEndAt ? 48 : 10;
      ctx.fillStyle = 'rgba(12,10,26,0.65)'; roundRect(W / 2 - 110, y0, 220, 34, 8); ctx.fill();
      ctx.textAlign = 'center'; ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillStyle = TEAM_COLORS[0]; ctx.fillText(String(teamScore[0]), W / 2 - 30, y0 + 25);
      ctx.fillStyle = '#aaa'; ctx.fillText(':', W / 2, y0 + 24);
      ctx.fillStyle = TEAM_COLORS[1]; ctx.fillText(String(teamScore[1]), W / 2 + 30, y0 + 25);
      ctx.font = 'bold 10px system-ui, sans-serif';
      for (const f of flags) { // flag status under each score
        const sx2 = W / 2 + (f.team ? 76 : -76);
        ctx.fillStyle = TEAM_COLORS[f.team];
        ctx.fillText(f.home ? 'HOME' : f.carrier ? 'TAKEN' : 'DROPPED', sx2, y0 + 15);
        ctx.fillStyle = '#9a92b0'; ctx.fillText(`to ${curCfg.caps}`, sx2, y0 + 28);
      }
      if (me.team >= 0) ctx.fillText('', 0, 0);
      // arrows at the screen edge pointing at off-screen flags
      for (const f of flags) {
        const p = f.carrier ? posOf(f.carrier) || f : f;
        if (f.carrier === myId) continue;
        const sxp = (p.x - cam.x) * zoom, syp = (p.y - cam.y) * zoom;
        if (sxp > 0 && sxp < W && syp > 0 && syp < H) continue;
        const ang = Math.atan2(syp - H / 2, sxp - W / 2);
        const ex = clamp(W / 2 + Math.cos(ang) * W, 30, W - 30), ey = clamp(H / 2 + Math.sin(ang) * H, 30, H - 30);
        ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
        ctx.fillStyle = TEAM_COLORS[f.team]; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -9); ctx.lineTo(-2, 0); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      if (flags.some((f) => f.carrier === myId)) {
        ctx.font = 'bold 14px system-ui, sans-serif'; ctx.fillStyle = '#ffd24a';
        ctx.fillText('You have the flag: bring it to your base!', W / 2, y0 + 52);
      }
    }
    if (announce) {
      const a = announce, k = a.t / a.max, sc = 1 + Math.max(0, k - 0.85) * 3;
      ctx.save(); ctx.translate(W / 2, H * 0.22); ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, a.t * 2);
      ctx.textAlign = 'center'; ctx.font = '900 34px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(a.text, 2, 2);
      ctx.fillStyle = a.color; ctx.fillText(a.text, 0, 0);
      if (a.sub) {
        ctx.font = '600 15px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(a.sub, 1, 25);
        ctx.fillStyle = '#f4ecdf'; ctx.fillText(a.sub, 0, 24);
      }
      ctx.restore(); ctx.globalAlpha = 1;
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

    if (paused) {
      ctx.fillStyle = 'rgba(8,6,20,0.55)'; ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.font = '900 46px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText('PAUSED', W / 2 + 2, H * 0.42 + 2);
      ctx.fillStyle = '#ffb347'; ctx.fillText('PAUSED', W / 2, H * 0.42);
      ctx.font = '600 15px system-ui, sans-serif';
      const sub = `by ${paused} · press ${keyLabel('pause')} to resume (anyone can)`;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(sub, W / 2 + 1.5, H * 0.42 + 31.5);
      ctx.fillStyle = '#f4ecdf'; ctx.fillText(sub, W / 2, H * 0.42 + 30);
    }
    // help
    if (showHelp) {
      const k = keyLabel;
      const lines = ['Mouse: aim', 'LMB: fire (hold = power)', 'RMB: shoot / release rope', `${k('left')} ${k('right')}: walk · swing`, `${k('up')} ${k('down')}: climb rope · jump`, `${k('jump')}: jump / let go`, `${k('jet')} (hold): jetpack`, `${k('dig')} / middle mouse: dig`, `${k('prev')} ${k('next')}, wheel: weapon`, '1…0 (press again): next row of weapons', `${k('botAdd')} ${k('botDel')}: add / remove bot`, `${k('keys')} / Esc: key config`, `${k('pause')}: pause (everyone)`, `${k('help')}: hide help`];
      const hw = 215, hh = lines.length * 16 + 14, hx = W - hw - 16, hy = H - hh - 16;
      ctx.globalAlpha = clamp(helpTimer, 0, 1);
      ctx.fillStyle = 'rgba(12,10,26,0.6)';
      roundRect(hx, hy, hw, hh, 8); ctx.fill();
      ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#c9c0dd';
      lines.forEach((l, i) => ctx.fillText(l, hx + 10, hy + 20 + i * 16));
      // pickups legend in a second box to the left (walk close to things in game for the details)
      const legend = [['Pickups & things', '#ffb347'], ['2× Overdrive: double damage', POWER_INFO.od.col], ['» Haste: move 1.5× faster', POWER_INFO.ha.col], ['◌ Ghost: nearly invisible', POWER_INFO.gh.col],
        ['Armor: +50 armor', THING_TIPS.armor[2]], ['Crate: +40 HP', THING_TIPS.crate[2]], ['Jump pad · portal rings', THING_TIPS.portal[2]], ['Barrel: explodes · sentry: shoots', THING_TIPS.barrel[2]], ['Walk close to anything for info', '#9a92b0']];
      const lw = 190, lh = legend.length * 16 + 14, lx = hx - lw - 8, ly = H - lh - 16;
      if (lx > 16 + 170 + 10 * 47 + 14) { // only if it doesn't run into the weapon panel
        ctx.fillStyle = 'rgba(12,10,26,0.6)'; roundRect(lx, ly, lw, lh, 8); ctx.fill();
        legend.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.font = i === 0 ? 'bold 11px system-ui, sans-serif' : '11px system-ui, sans-serif'; ctx.fillText(t, lx + 10, ly + 20 + i * 16); });
      }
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
    if (terrain && paused) { // frozen: just keep drawing (and let messages fade)
      if (roundEndAt) roundEndAt = Date.now() + pausedLeft;
      if (announce) { announce.t -= dt; if (announce.t <= 0) announce = null; }
      for (const f of feed) f.t -= dt;
      while (feed.length && feed[0].t <= 0) feed.shift();
      updateCamera(dt);
      render();
      requestAnimationFrame(frame);
      return;
    }
    updateMapClock(dt);
    if (terrain) {
      if (me.alive) {
        const wx = cam.x + mouse.x / zoom, wy = cam.y + mouse.y / zoom;
        me.aim = Math.atan2(wy - me.y, wx - me.x);
        me.facing = me.lanceT > 0 ? me.lanceDir : Math.cos(me.aim) >= 0 ? 1 : -1; // no turning around mid-charge
      }
      acc += dt;
      while (acc >= STEP) { updateMe(STEP); acc -= STEP; }
      if (me.charging) {
        me.charge = Math.min(1, me.charge + dt / 1.1);
        if (me.charge >= 1) fire(1);
      }
      if (me.autoFiring && WEAPONS[me.weapon].auto && !(WEAPONS[me.weapon].mag && heatOf(me.weapon)[1]) && me.cd[me.weapon] <= 0) fire(1);
      hitMark = Math.max(0, hitMark - dt * 3);
      if (announce) { announce.t -= dt; if (announce.t <= 0) announce = null; }
      for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].t -= dt) <= 0) flashes.splice(i, 1);
      // low health: heartbeat
      if (me.alive && me.hp > 0 && me.hp <= 30) { me.beatT = (me.beatT || 0) - dt; if (me.beatT <= 0) { me.beatT = 0.45 + me.hp / 60; sfx.beat(); } }
      for (let i = 0; i < me.cd.length; i++) me.cd[i] = Math.max(0, me.cd[i] - dt);
      me.hurtFlash = Math.max(0, me.hurtFlash - dt);
      for (const f of feed) f.t -= dt;
      while (feed.length && feed[0].t <= 0) feed.shift();
      if (showHelp && helpTimer < 1e8) { helpTimer -= dt; if (helpTimer <= 0) showHelp = false; }
      updateRemotes(dt);
      updateProjs(dt);
      updateBeams(dt);
      updateFlameFx(dt);
      updateJetFx(dt);
      updateBolts(dt);
      if (slowMo > 0) slowMo -= dt;
      updateParticles(slowMo > 0 ? dt * 0.25 : dt); // round won: the last blasts hang in the air
      updateCamera(dt);
      sendAcc += dt;
      if (sendAcc >= 1 / 30) { sendAcc %= 1 / 30; sendState(); }
    }
    render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // handy for debugging from the devtools console
  window.shrapnel = { me, remotes, keys, gems, flags, armors, get terrain() { return terrain; }, updateMe, toggleRope, sfx, initAudio, get actx() { return actx; } };
})();
