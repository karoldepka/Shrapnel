// Shrapnel client – Sound: all synthesized with the Web Audio API.
'use strict';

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
// a brassy note: detuned sawtooths through a lowpass that opens on the attack (like a lip buzz), with vibrato
function brass(vol, f, dur, delay = 0) {
  if (!actx || vol <= 0) return;
  const t = actx.currentTime + delay;
  const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5;
  lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * 7, t + 0.06); lp.frequency.exponentialRampToValueAtTime(f * 3.5, t + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.04); g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.05, dur - 0.12)); g.gain.exponentialRampToValueAtTime(0.001, t + dur + 0.18);
  const vib = actx.createOscillator(), vg = actx.createGain(); vib.frequency.value = 5.5; vg.gain.value = f * 0.006;
  vib.connect(vg);
  for (const det of [-6, 5]) {
    const o = actx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
    vg.connect(o.frequency); o.connect(lp); o.start(t); o.stop(t + dur + 0.2);
  }
  vib.start(t); vib.stop(t + dur + 0.2);
  lp.connect(g).connect(master);
}
const sfx = {
  // the lead changed hands: up-chime (you lead), a hanging two-tone (tied), a falling pair (you lost it)
  lead(k) {
    if (k === 'lead') [[784, 0], [988, 0.09], [1175, 0.18]].forEach(([f, d]) => bell(0.11, f, 0.45, d));
    else if (k === 'tied') [[880, 0], [880 * 1.414, 0.12], [880, 0.24]].forEach(([f, d]) => bell(0.09, f, 0.35, d));
    else { brass(0.05, 392, 0.22, 0); brass(0.05, 311, 0.45, 0.22); }
  },
  // you (or your team) won: a short fanfare, ta-ta-ta-taaa, a drum roll into a big chord with a cymbal
  // swell, and bells sparkling up over it
  victory() {
    const N = { G4: 392, C5: 523.3, E5: 659.3, G5: 784, C6: 1046.5 };
    [['G4', 0, 0.14], ['C5', 0.16, 0.14], ['E5', 0.32, 0.14], ['G5', 0.48, 0.32], ['E5', 0.82, 0.14], ['G5', 0.98, 0.9]].forEach(([n, d, l]) => brass(0.07, N[n], l, d));
    [N.C5, N.E5, N.C6].forEach((f) => brass(0.045, f, 0.9, 0.98));
    brass(0.06, 130.8, 1.3, 0.98); // low C under the last chord
    for (let i = 0; i < 6; i++) thump(0.18 + i * 0.03, 150, 80, 0.07, 0.62 + i * 0.055); // snare roll
    thump(0.4, 90, 45, 0.4, 0.98);
    noise(0.12, 1.6, 'highpass', 6000, 4000, 0.7, 0.98); // cymbal
    [N.C6, 1318.5, 1568, 2093].forEach((f, i) => bell(0.09, f, 0.9, 1.1 + i * 0.09, GLASS));
  },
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
  tesla(x, y, chain) { const v = volAt(x, y); for (let i = 0; i < (chain ? 4 : 2); i++) noise(v * 0.35, 0.05, 'highpass', 5000 - i * 600, 2000, 1, i * 0.035); noise(v * 0.2, 0.2, 'bandpass', 180, 120, 6); },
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
  // a short bugle call over drumming hooves
  charge(x, y) { const v = volAt(x, y); [392, 523, 659, 784].forEach((f, i) => bell(v * 0.09, f, i === 3 ? 0.5 : 0.16, i * 0.09, METAL)); for (let i = 0; i < 5; i++) thump(v * 0.25, 120, 60, 0.08, i * 0.11); },
  chop(x, y) { const v = volAt(x, y); thump(v * 0.55, 150, 55, 0.12); noise(v * 0.35, 0.07, 'bandpass', 1300, 450, 2); },
  axeHit(x, y) { const v = volAt(x, y); thump(v * 0.6, 200, 60, 0.16); noise(v * 0.4, 0.1, 'bandpass', 2200, 700, 1.5); bell(v * 0.06, 520, 0.2, 0, METAL); },
  lanceHit(x, y) { const v = volAt(x, y); thump(v * 0.7, 180, 45, 0.22); bell(v * 0.12, 330, 0.35, 0, METAL); noise(v * 0.4, 0.12, 'bandpass', 1800, 600, 1.5); },
  // a deep growl rising into a shout
  roar(x, y) { const v = volAt(x, y); thump(v * 0.6, 90, 55, 0.5); noise(v * 0.5, 0.7, 'bandpass', 180, 520, 3); noise(v * 0.25, 0.5, 'bandpass', 600, 1400, 4, 0.15); },
  shieldHit(x, y, bub) { const v = volAt(x, y); bell(v * 0.1, bub ? 988 : 1318, 0.25, 0, bub ? GLASS : METAL); noise(v * 0.2, 0.06, 'highpass', 3000, 1500); },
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
