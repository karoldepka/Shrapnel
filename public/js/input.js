// Shrapnel client – Input: what each action does, and the keyboard/mouse event handlers.
'use strict';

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
  else if (id === 'fullscreen') toggleFullscreen();
  else if (id === 'restart' || id === 'nextmap') { unlockMouse(); roundCmd(id === 'restart' ? 'restart' : 'next'); }
}
function onActionUp(id) {
  if (id === 'dig' && !held('dig')) setDig(false);
  if (id === 'fire' && !held('fire')) releaseFire();
}

// typing in a text field (settings search, tuning, custom values): the keys are the field's, not the game's
const typingIn = (el) => el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'range', 'color'].includes(el.type)));
window.addEventListener('keydown', (e) => {
  if (keyCfgOpen() && !capture && typingIn(e.target)) {
    if (e.code === 'Escape') { e.preventDefault(); e.target.blur(); } // first Esc leaves the field, the next closes the menu
    return;
  }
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
    } else if (e.code === 'Escape' && performance.now() - unlockedAt < 400) { /* the Esc that freed the mouse already opened this */ }
    else if (e.code === 'Escape' || codeToAction[e.code] === 'keys') closeKeyCfg();
    return;
  }
  if (!joinEl.classList.contains('hidden')) {
    if (e.code === 'Enter' && !(typingIn(e.target) && e.target.closest('#j_cfg'))) playBtn.click(); // (not from the settings fields)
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
window.addEventListener('mousemove', (e) => {
  if (mouseLocked()) { // captured: move our own cursor by the mouse's movement, kept on the screen
    mouse.x = clamp(mouse.x + e.movementX, 0, W - 1); mouse.y = clamp(mouse.y + e.movementY, 0, H - 1);
  } else { mouse.x = e.clientX; mouse.y = e.clientY; }
});
canvas.addEventListener('mousedown', (e) => {
  e.preventDefault();
  initAudio();
  if (captureMouse && !mouseLocked() && inGame()) { lockMouse(); return; } // this click just captures the mouse
  if (e.button === 0) startFire();
  else if (e.button === 1) setDig(true);
  else if (e.button === 2) toggleRope();
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) releaseFire(); if (e.button === 1) setDig(false); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { e.preventDefault(); selectWeapon(me.weapon + (e.deltaY > 0 ? 1 : -1), e.deltaY > 0 ? 1 : -1); }, { passive: false });
