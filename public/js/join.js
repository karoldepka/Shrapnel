// Shrapnel client – Join screen: name, colour, bot count, and the Play button.
'use strict';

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

playBtn.onclick = () => {
  initAudio();
  me.name = (nameEl.value || '').trim().slice(0, 16) || 'Ninja' + ((Math.random() * 100) | 0);
  me.color = chosenColor;
  localStorage.setItem('shrapnel.name', nameEl.value.trim());
  localStorage.setItem('shrapnel.color', chosenColor);
  localStorage.setItem('shrapnel.bots', botsEl.value);
  localStorage.setItem('shrapnel.diff', document.getElementById('diff').value);
  localStorage.setItem('shrapnel.cfg', JSON.stringify(joinForm.get()));
  playBtn.disabled = true;
  // still inside the click, which browsers require for both
  if (wantFullscreen) setFullscreen(true);
  lockMouse(true);
  connect();
};
