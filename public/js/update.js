// Shrapnel client – Per-frame updates: other players, projectiles, particles, flames, jetpacks, beams and the camera.
'use strict';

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

// projectile type -> its weapon (for how strongly gravity pulls it, which can be tuned)
const PROJ_WEAPON = Object.fromEntries([['pellet', 'shotgun'], ['bullet', 'mg'], ['slug', 'sniper'], ['mini', 'rockets'], ['drill', 'drill'], ['rocket', 'bazooka'], ['grenade', 'grenade'], ['cluster', 'cluster'], ['molotov', 'molotov'], ['napalm', 'napalm'], ['mine', 'mine'], ['sticky', 'sticky'], ['dynamite', 'dynamite'], ['mudball', 'mudball'], ['hopper', 'hopper'], ['vortex', 'vortex'], ['spike', 'caltrops'], ['axe', 'axe']].map(([t, k]) => [t, WEAPONS.find((w) => w.key === k)]));
function updateProjs(dt) {
  const nowT = performance.now();
  for (const p of projs.values()) {
    const age = Math.min(0.1, (nowT - p.t) / 1000);
    const pw = PROJ_WEAPON[p.type];
    const g = p.flag || p.type === 'missile' || p.type === 'ricochet' || p.type === 'boomerang' ? 0 : pw ? C.GRAVITY * (pw.grav ?? 1) : C.GRAVITY;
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
    const k = 0.4 + f[2] * 0.6, gel = f[3]; // napalm gel: bigger flames and thick black smoke
    if (Math.random() < dt * (gel ? 26 : 22) * k) { const life = rand(0.25, 0.5) * k * (gel ? 1.3 : 1); particles.push({ type: 'flame', small: !gel && Math.random() < 0.5, x: f[0] + rand(-4, 4), y: f[1] - 1, vx: rand(-12, 12), vy: rand(-70, -30), life, max: life, size: 2, grav: 0 }); }
    if (Math.random() < dt * (gel ? 4 : 2.5)) particles.push({ type: 'smoke', x: f[0], y: f[1] - 10, vx: rand(-10, 10), vy: -30, life: gel ? 1.6 : 1, max: gel ? 1.6 : 1, size: gel ? 4 : 3, grav: 0, color: gel ? '30,26,24' : '70,62,58' });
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
