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

// outfit picker: animated previews in the chosen colour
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
  requestAnimationFrame(drawSkinPreviews);
  if (joinEl.classList.contains('hidden')) return;
  const main = ctx;
  try { // (always hand the game its own canvas back, whatever happens here)
    for (let i = 0; i < skinCards.length; i++) {
      ctx = skinCards[i].cx;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, 128, 112);
      ctx.setTransform(4, 0, 0, 4, 0, 0);
      const run = Math.sin(time * 0.8) * 160; // sway back and forth to show the wings move
      drawNinja(16, 17, chosenColor, -0.3, 1, PREVIEW_W, 0, time * 10, run, i);
    }
  } finally { ctx = main; }
}
// drawNinja lives in a later script: start once every script has loaded (on a slow connection frames
// get drawn between scripts)
window.addEventListener('load', () => requestAnimationFrame(drawSkinPreviews));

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
  // still inside the click, which browsers require for both
  if (wantFullscreen) setFullscreen(true);
  lockMouse(true);
  connect();
};
