// Shrapnel client – Your character build: a pool of points spent on stats (move speed, jetpack fuel,
// rope length, digging, health) and on the weapons you carry. See Shared.cleanBuild for the rules.
'use strict';

let myBuild = defaultBuild();
try { const s = JSON.parse(localStorage.getItem('shrapnel.build') || 'null'); if (s) myBuild = Object.assign(defaultBuild(), s); } catch (e) {}
let liveBuild = cleanBuild(myBuild, weaponsOff(curCfg)); // the build in force (taken at each spawn)
function saveBuild() { try { localStorage.setItem('shrapnel.build', JSON.stringify(myBuild)); } catch (e) {} }

// what a stat's points mean, in game numbers
function statEffect(key, pts) {
  const m = pts / STAT_DEF, hp = Math.max(1, Math.round(C.MAX_HP * (myBuild.hp / STAT_DEF)));
  switch (key) {
    case 'speed': return pts ? `${Math.round(C.WALK_SPEED * m)} px/s` : "can't walk";
    case 'jet': return pts ? `${(C.JET_TIME * m).toFixed(1)} s of thrust` : 'no jetpack';
    case 'rope': return C.ROPE_MAX * m >= 8 ? `${Math.round(C.ROPE_MAX * m)} px` : 'no rope';
    case 'dig': return pts ? `${Math.round(m * 100)}%` : "can't dig";
    case 'hp': return `${Math.max(1, Math.round(C.MAX_HP * m))} HP`;
    case 'start': return `${Math.max(1, Math.round(hp * m))} HP`;
    case 'regen': return pts ? `${(0.2 * pts).toFixed(1)} HP/s` : 'none';
  }
  return '';
}

// The editor: one row per stat (−, points, +, what it gives) and a checkbox per weapon with its cost.
// matchOff() = the weapons the match switches off (they cost nothing and can't be picked).
function buildEditor(el, matchOff, onChange) {
  el.innerHTML = '';
  const top = document.createElement('div'); top.className = 'bhead';
  const left = document.createElement('span'); left.className = 'bleft';
  const reset = document.createElement('button'); reset.type = 'button'; reset.className = 'small'; reset.textContent = 'Balanced';
  reset.title = 'Back to the default: every stat at 10 and every weapon';
  const none = document.createElement('button'); none.type = 'button'; none.className = 'small'; none.textContent = 'No weapons but…';
  none.title = 'Drop every weapon except the one you carry first, to spend the points on stats';
  top.append(left, reset, none); el.appendChild(top);
  const rows = {};
  for (const st of BUILD_STATS) {
    const r = document.createElement('div'); r.className = 'brow'; r.title = st.desc;
    const name = document.createElement('span'); name.className = 'bname'; name.textContent = st.name;
    const minus = document.createElement('button'); minus.type = 'button'; minus.className = 'bstep'; minus.textContent = '−';
    const inp = document.createElement('input'); inp.type = 'text'; inp.inputMode = 'numeric'; inp.className = 'bpts';
    const plus = document.createElement('button'); plus.type = 'button'; plus.className = 'bstep'; plus.textContent = '+';
    const eff = document.createElement('span'); eff.className = 'beff';
    const bar = document.createElement('div'); bar.className = 'bbar'; const fill = document.createElement('div'); bar.appendChild(fill);
    r.append(name, minus, inp, plus, eff, bar); el.appendChild(r);
    rows[st.key] = { inp, eff, fill };
    // shift = 5 points at a time
    minus.onclick = (e) => setStat(st.key, myBuild[st.key] - (e.shiftKey ? 5 : 1));
    plus.onclick = (e) => setStat(st.key, myBuild[st.key] + (e.shiftKey ? 5 : 1));
    inp.onchange = () => setStat(st.key, parseInt(inp.value, 10) || 0);
    inp.onkeydown = (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setStat(st.key, myBuild[st.key] + (e.key === 'ArrowUp' ? 1 : -1)); } };
  }
  const wt = document.createElement('div'); wt.className = 'bsub'; wt.textContent = 'Weapons you carry (cost in points)'; el.appendChild(wt);
  // whole weapon groups at once
  const gl = document.createElement('div'); gl.className = 'wgroups'; el.appendChild(gl);
  const chips = WEAPON_GROUPS.map(([name, keys]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'wgrp'; b.textContent = name;
    b.title = 'Carry all of these, or none';
    b.onclick = () => {
      const off = matchOff(), idx = keys.map((k) => WEAPONS.findIndex((w) => w.key === k)).filter((i) => i >= 0 && !off[i]);
      const no = new Set(String(myBuild.woff || '').split(',').filter(Boolean));
      const allOn = idx.every((i) => !no.has(WEAPONS[i].key));
      for (const i of idx) { if (allOn) no.add(WEAPONS[i].key); else no.delete(WEAPONS[i].key); }
      if (no.size >= WEAPONS.length || WEAPONS.every((w, i) => off[i] || no.has(w.key))) return; // at least one weapon
      const before = myBuild.woff;
      myBuild.woff = [...no].join(',');
      if (spare() < 0) { myBuild.woff = before; left.classList.add('bover'); setTimeout(() => render(), 500); return; } // can't afford them all
      changed();
    };
    gl.appendChild(b);
    return { b, keys };
  });
  const wbox = document.createElement('div'); wbox.className = 'wchecks'; el.appendChild(wbox);
  const cbs = WEAPONS.map((w, i) => {
    const lab = document.createElement('label'); lab.className = 'wchk';
    const cb = document.createElement('input'); cb.type = 'checkbox';
    lab.append(cb, document.createTextNode(`${w.name} (${weaponCost(i)})`)); wbox.appendChild(lab);
    cb.onchange = () => {
      const no = new Set(String(myBuild.woff || '').split(',').filter(Boolean));
      if (cb.checked) no.delete(w.key); else no.add(w.key);
      if (no.size >= WEAPONS.length) { cb.checked = true; return; } // at least one weapon
      myBuild.woff = [...no].join(',');
      if (spare() < 0) { no.delete(w.key); myBuild.woff = [...no].join(','); } // can't afford it
      changed();
    };
    return cb;
  });
  const spare = () => buildPool(matchOff()) - buildCost(myBuild, matchOff());
  // set a stat, limited to what the points left allow
  function setStat(k, v) {
    v = Math.max(0, Math.round(v));
    myBuild[k] = v <= myBuild[k] ? v : Math.min(v, myBuild[k] + Math.max(0, spare())); // raising: as far as the points left go
    changed();
  }
  function changed() { saveBuild(); render(); if (onChange) onChange(); }
  function render() {
    const off = matchOff(), pool = buildPool(off), s = spare();
    left.textContent = `Points left: ${s} of ${pool}` + (el.id === 'm_build' && curCfg.force ? ' · this match gives everyone the same character' : '');
    left.classList.toggle('bover', s < 0);
    for (const st of BUILD_STATS) {
      const r = rows[st.key], v = myBuild[st.key];
      if (document.activeElement !== r.inp) r.inp.value = String(v);
      r.eff.textContent = statEffect(st.key, v);
      r.fill.style.width = Math.min(100, (v / (STAT_DEF * 3)) * 100) + '%';
      r.fill.className = v > STAT_DEF * 3 ? 'huge' : v === 0 ? 'zero' : '';
    }
    const no = String(myBuild.woff || '').split(',');
    for (const { b, keys } of chips) { const n = keys.filter((k) => !no.includes(k)).length; b.classList.toggle('on', n === keys.length); b.classList.toggle('part', n > 0 && n < keys.length); }
    WEAPONS.forEach((w, i) => {
      cbs[i].checked = !no.includes(w.key);
      cbs[i].disabled = !!off[i];
      cbs[i].parentNode.classList.toggle('woff', !!off[i]);
      cbs[i].parentNode.title = off[i] ? 'Switched off in this match' : '';
    });
  }
  reset.onclick = () => { myBuild = defaultBuild(); changed(); };
  none.onclick = () => {
    const keep = WEAPONS.findIndex((w, i) => !matchOff()[i] && !String(myBuild.woff || '').split(',').includes(w.key));
    myBuild.woff = WEAPONS.filter((_, i) => i !== Math.max(0, keep)).map((w) => w.key).join(',');
    changed();
  };
  render();
  return { render };
}

// the join screen's editor (the match settings there say which weapons the match allows) and the menu's
const joinBuild = buildEditor(document.getElementById('j_build'), () => weaponsOff(joinForm.get()));
const menuBuild = buildEditor(document.getElementById('m_build'), () => weaponsOff(curCfg));
document.getElementById('j_cfg').addEventListener('change', () => joinBuild.render());
document.getElementById('m_buildapply').onclick = () => {
  net({ t: 'build', build: myBuild });
  closeKeyCfg();
};

// at each spawn: the build (as the match allows it) sets your health, movement and weapons
const forcedBuild = () => (curCfg.force === 1 ? defaultBuild() : curCfg.force === 2 && curCfg.fbuild ? curCfg.fbuild : null);
function takeBuild() {
  liveBuild = cleanBuild(forcedBuild() || myBuild, weaponsOff(curCfg));
  me.mods = buildMods(liveBuild);
  me.maxHp = me.mods.maxHp;
  refreshWOff();
}
// weapons you can't use: switched off in the match, or not carried
function refreshWOff() {
  const off = weaponsOff(curCfg), no = buildOff(liveBuild);
  wOff = off.map((o, i) => o || no[i]);
  if (wOff[me.weapon] && wOff.some((o) => !o)) selectWeapon(me.weapon + 1, 1);
}
