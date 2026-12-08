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
// Tuning: every number in the game, grouped (player & world, then each weapon). Empty = the default,
// which shows as the placeholder; changed ones are highlighted. A search box finds e.g. "bounce".
function tuneEditor(d) {
  const top = document.createElement('div'); top.className = 'tunetop';
  const search = document.createElement('input'); search.type = 'text'; search.placeholder = 'Search, e.g. bounce, gravity, shotgun';
  const count = document.createElement('span'); count.className = 'tunecount';
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'small'; reset.textContent = 'Reset tuning';
  top.append(search, count, reset); d.appendChild(top);
  const fields = [], groups = new Map();
  for (const t of TUNABLES) {
    let g = groups.get(t.group);
    if (!g) {
      const det = document.createElement('details'); det.className = 'tunegrp';
      const sum = document.createElement('summary'); sum.textContent = t.group; det.appendChild(sum);
      const grid = document.createElement('div'); grid.className = 'tunegrid'; det.appendChild(grid);
      d.appendChild(det);
      g = { det, sum, grid, name: t.group, fields: [] }; groups.set(t.group, g);
    }
    const row = document.createElement('label'); row.className = 'tunerow'; row.title = `${t.key} (default ${t.def}, ${t.min}–${t.max})`;
    const name = document.createElement('span'); name.textContent = t.label;
    const inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = 'decimal'; inp.placeholder = String(t.def);
    row.append(name, inp); g.grid.appendChild(row);
    const f = { t, inp, row, g }; fields.push(f); g.fields.push(f);
    inp.oninput = () => mark();
  }
  const changed = (f) => f.inp.value.trim() !== '' && Number(f.inp.value) !== f.t.def;
  function mark() {
    let n = 0;
    for (const f of fields) { const c = changed(f); f.inp.classList.toggle('tchg', c); if (c) n++; }
    for (const g of groups.values()) { const c = g.fields.filter(changed).length; g.sum.textContent = g.name + (c ? ` (${c} changed)` : ''); }
    count.textContent = n ? `${n} changed` : 'all default';
  }
  // returns how many fields match (the settings search box at the top of the form calls it too)
  function filter(q) {
    const words = q.split(/\s+/).filter(Boolean);
    let n = 0;
    for (const g of groups.values()) {
      let any = false;
      for (const f of g.fields) { const txt = (f.t.label + ' ' + f.t.key + ' ' + g.name).toLowerCase(), hit = words.every((w) => txt.includes(w)); f.row.style.display = hit ? '' : 'none'; any = any || hit; if (hit) n++; }
      g.det.style.display = any ? '' : 'none';
      g.det.open = words.length > 0 && any;
    }
    return n;
  }
  search.oninput = () => filter(search.value.trim().toLowerCase());
  reset.onclick = () => { for (const f of fields) f.inp.value = ''; mark(); };
  return {
    get: () => Object.fromEntries(fields.filter(changed).map((f) => [f.t.key, Number(f.inp.value)])),
    set: (v) => { v = v || {}; for (const f of fields) f.inp.value = v[f.t.key] !== undefined ? String(v[f.t.key]) : ''; mark(); },
    filter: (q) => { search.value = q; return filter(q); },
  };
}
function buildCfgForm(el, values) {
  el.innerHTML = '';
  const inputs = {};
  let sync = () => {};
  // search box: filters every setting by its name, its choices, the items of on/off lists and the tuning numbers
  const find = document.createElement('div'); find.className = 'cfgfind';
  const q = document.createElement('input'); q.type = 'search'; q.placeholder = 'Search settings, e.g. gravity, bots, napalm, shotgun bounce';
  const none = document.createElement('span'); none.className = 'cfgnone'; none.textContent = 'nothing matches';
  find.append(q, none); el.appendChild(find);
  q.oninput = () => sync();
  q.onkeydown = (e) => { if (e.key === 'Escape' && q.value) { q.value = ''; sync(); e.stopPropagation(); e.preventDefault(); } };
  const rows = [];
  let lastGrp = 'Match';
  for (const st of SETTINGS) {
    if (st.hidden) { let hv = null; inputs[st.key] = { get: () => hv, set: (v) => { hv = v; } }; continue; } // kept, not shown
    const grp = st.grp || (st.map && st.key !== 'mode' ? 'Map' : 'Match');
    if (grp !== lastGrp) {
      const h = document.createElement('div'); h.className = 'cfghead'; h.textContent = grp;
      el.appendChild(h); lastGrp = grp;
    }
    const d = document.createElement('div');
    if (st.only) d.dataset.only = st.only;
    const l = document.createElement('label'); l.textContent = st.label; d.appendChild(l);
    const row = { d, grp, text: (st.label + ' ' + st.key + ' ' + grp).toLowerCase(), items: null, tune: null };
    rows.push(row);
    if (st.tune) { d.className = 'wlist'; d.removeChild(l); inputs[st.key] = row.tune = tuneEditor(d); el.appendChild(d); continue; }
    if (st.list) { // on/off switches (weapons, events): a checkbox each, ticked = allowed
      d.className = 'wlist';
      const box = document.createElement('div'); box.className = 'wchecks';
      const cbs = st.list.map(([, name]) => {
        const lab = document.createElement('label'); lab.className = 'wchk';
        const cb = document.createElement('input'); cb.type = 'checkbox';
        lab.appendChild(cb); lab.appendChild(document.createTextNode(name)); box.appendChild(lab);
        return cb;
      });
      row.items = st.list.map(([k, name], i) => ({ el: cbs[i].parentNode, text: (k + ' ' + name).toLowerCase() }));
      // whole groups at once (e.g. all shields): a chip per group, lit when all of it is on
      let paintGroups = () => {};
      if (st.groups) {
        const gl = document.createElement('div'); gl.className = 'wgroups';
        const chips = st.groups.map(([name, keys]) => {
          const idx = keys.map((k) => st.list.findIndex(([lk]) => lk === k)).filter((i) => i >= 0);
          const b = document.createElement('button'); b.type = 'button'; b.className = 'wgrp'; b.textContent = name;
          b.title = 'Switch all of these on or off: ' + idx.map((i) => st.list[i][1]).join(', ');
          b.onclick = () => {
            const on = !idx.every((i) => cbs[i].checked);
            if (!on && st.keepOne && cbs.every((c, i) => !c.checked || idx.includes(i))) return; // keep at least one
            for (const i of idx) cbs[i].checked = on;
            paintGroups();
            el.dispatchEvent(new Event('change', { bubbles: true }));
          };
          gl.appendChild(b);
          return { b, idx };
        });
        paintGroups = () => { for (const { b, idx } of chips) { const n = idx.filter((i) => cbs[i].checked).length; b.classList.toggle('on', n === idx.length); b.classList.toggle('part', n > 0 && n < idx.length); } };
        box.addEventListener('change', () => paintGroups());
        d.appendChild(gl);
      }
      d.appendChild(box); el.appendChild(d);
      inputs[st.key] = {
        get: () => st.list.filter((_, i) => !cbs[i].checked).map(([k]) => k).join(','),
        set: (v) => { const off = String(v || '').split(','); st.list.forEach(([k], i) => { cbs[i].checked = !off.includes(k); }); paintGroups(); },
      };
      continue;
    }
    // named presets also show their number, e.g. "Some (40%)"
    const show = (v) => (st.key === 'loss' ? lossFmt(v) : String(v) + (st.unit || ''));
    const ch = st.num ? st.ch.map(([v, t]) => [v, t.includes(show(v)) || t.startsWith('Auto') ? t : `${t} (${show(v)})`]) : st.ch;
    const ci = choiceInput(ch, { num: st.num, onchange: st.key === 'mode' ? () => sync() : null, fmt: st.key === 'loss' ? lossFmt : null, parse: st.key === 'loss' ? lossParse : null, hint: st.key === 'loss' ? 'e.g. 5 or 25%' : null });
    d.appendChild(ci.el); el.appendChild(d); inputs[st.key] = ci;
    row.text += ' ' + ch.map(([, t]) => t).join(' ').toLowerCase();
  }
  // a row shows if it belongs to the chosen mode and matches every word of the search; an on/off list or
  // the tuning shows only the matching items when its own name doesn't match; empty sections hide their heading
  sync = () => {
    const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const all = (t) => words.every((w) => t.includes(w));
    const seen = new Set();
    for (const r of rows) {
      let show = !(r.d.dataset.only && !r.d.dataset.only.split(',').includes(inputs.mode.get()));
      const own = all(r.text);
      if (r.items) { let any = false; for (const it of r.items) { const hit = own || all(it.text); it.el.style.display = hit ? '' : 'none'; any = any || hit; } show = show && any; }
      else if (r.tune) show = show && r.tune.filter(own ? '' : q.value.trim().toLowerCase()) > 0;
      else show = show && own;
      r.d.style.display = show ? '' : 'none';
      if (show) seen.add(r.grp);
    }
    for (const h of el.querySelectorAll('.cfghead')) h.style.display = seen.has(h.textContent) ? '' : 'none';
    none.style.display = words.length && !seen.size ? '' : 'none';
  };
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
  refreshWOff(); // (build.js) the match's weapons + the ones your build carries
  menuBuild.render();
  applyTuning(curCfg.tune); // the same numbers as the server, so your own movement matches
  if (curEvent && curEvent.k === 'lowgrav') C.GRAVITY = C.BASE_GRAVITY * 0.45;
  roundEndAt = m.endsIn ? Date.now() + m.endsIn : 0;
}
const matchForm = buildCfgForm(document.getElementById('m_cfg'), {});
// "Everyone gets my character": the settings carry your current build along
function withMyBuild(c) { if (c.force === 2) c.fbuild = Object.assign({}, myBuild); return c; }
function fillMatchForm() { matchForm.set(curCfg); }
document.getElementById('m_apply').onclick = () => {
  const next = matchForm.get();
  if (SETTINGS.some((st) => st.map && next[st.key] !== curCfg[st.key]) && !confirm('This starts a new round on a new map. Continue?')) return;
  net({ t: 'settings', cfg: withMyBuild(next) });
  closeKeyCfg();
};
// restart the match on this map / move on to a new map, for everyone (also on keys, see ACTIONS)
function roundCmd(k) {
  if (!confirm(k === 'restart' ? 'Restart the match on this map? Scores go back to zero for everyone.' : 'Skip to the next map? Scores go back to zero for everyone.')) return;
  net({ t: 'round', k });
  closeKeyCfg();
}
document.getElementById('m_restart').onclick = () => roundCmd('restart');
document.getElementById('m_next').onclick = () => roundCmd('next');
document.getElementById('m_export').onclick = () => exportSettings(matchForm.get());
document.getElementById('m_import').onclick = () => importInto(matchForm);
