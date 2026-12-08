// Shrapnel client – Match & map settings: the forms built from Shared.SETTINGS (join screen and the in-game menu),
// applying the server's settings, and exporting/importing settings files.
'use strict';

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
