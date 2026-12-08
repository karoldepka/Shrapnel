// Shrapnel client – Key bindings: actions, rebinding, presets, and the menu (Esc / K).
'use strict';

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
  ['keys', 'Menu: settings and keys (also Esc)', ['KeyK', 'Backquote']],
  ['fullscreen', 'Fullscreen on/off', ['KeyV']],
  ['restart', 'Restart the match (asks first)', ['F6']],
  ['nextmap', 'Next map (asks first)', ['F7']],
];
let binds = {};
try { binds = JSON.parse(localStorage.getItem('shrapnel.keys') || '{}') || {}; } catch (e) { binds = {}; }
for (const [id, , def] of ACTIONS) if (!Array.isArray(binds[id])) binds[id] = def.slice(0, 2);
// saved key sets from before the second menu key existed get it too, if that key is free
if (!binds.keys[1] && !Object.values(binds).some((b) => b.includes('Backquote'))) binds.keys[1] = 'Backquote';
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
  unlockMouse();
  document.getElementById('m_match').style.display = connected && myId ? '' : 'none';
  if (connected && myId) fillMatchForm();
  for (const k in keys) keys[k] = false;
  releaseFire(); setDig(false);
  capture = null; renderKeyCfg();
  cfgEl.classList.remove('hidden');
}
function closeKeyCfg() { capture = null; cfgEl.classList.add('hidden'); lockMouse(); }
const keyCfgOpen = () => !cfgEl.classList.contains('hidden');
document.getElementById('keyreset').onclick = () => {
  for (const [id, , def] of ACTIONS) binds[id] = def.slice(0, 2);
  rebuildBinds(); capture = null; renderKeyCfg();
};
document.getElementById('keyclose').onclick = closeKeyCfg;
document.getElementById('keyopen').onclick = (e) => { e.preventDefault(); openKeyCfg(); };
