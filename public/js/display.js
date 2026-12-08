// Shrapnel client – Fullscreen and mouse capture (pointer lock).
'use strict';

// Mouse capture locks the pointer to the game: it can't wander onto another screen or click outside,
// and the game moves its own cursor by how far the mouse moves. Esc frees the mouse and opens the menu;
// clicking the game (or Resume) captures it again. Both choices are saved in this browser.
let captureMouse = localStorage.getItem('shrapnel.capture') === '1';
let wantFullscreen = localStorage.getItem('shrapnel.fs') === '1';
let unlockedAt = 0; // when the browser last freed the mouse (its Esc may reach us right after)
let ownUnlock = false; // we freed the mouse ourselves (opening the menu), as opposed to the browser doing it
const mouseLocked = () => document.pointerLockElement === canvas;
const inGame = () => joinEl.classList.contains('hidden') && !keyCfgOpen();
const isFullscreen = () => !!document.fullscreenElement;

function requestLock() {
  const quiet = (r) => { if (r && r.catch) r.catch(() => {}); return r; }; // refusals are normal (no click yet, etc.)
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: true }); // raw mouse movement where supported
    if (r && r.catch) r.catch(() => { try { quiet(canvas.requestPointerLock()); } catch (e) {} });
  } catch (e) { try { quiet(canvas.requestPointerLock()); } catch (e2) {} }
}
function lockMouse(force) { if (captureMouse && !mouseLocked() && (force || inGame())) requestLock(); }
function unlockMouse() { if (mouseLocked()) { ownUnlock = true; document.exitPointerLock(); } }
function setCapture(on) {
  captureMouse = on;
  localStorage.setItem('shrapnel.capture', on ? '1' : '0');
  if (on) lockMouse(); else unlockMouse();
  syncDisplayUi();
}
function setFullscreen(on) {
  if (on && !isFullscreen()) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => lockMouse()).catch(() => {});
  else if (!on && isFullscreen()) document.exitFullscreen().catch(() => {});
}
function toggleFullscreen() {
  wantFullscreen = !isFullscreen();
  localStorage.setItem('shrapnel.fs', wantFullscreen ? '1' : '0');
  setFullscreen(wantFullscreen);
}
// the menu and join screen controls
const fsBtn = document.getElementById('m_fs'), capBox = document.getElementById('m_capture');
const jFs = document.getElementById('j_fs'), jCap = document.getElementById('j_capture');
function syncDisplayUi() {
  fsBtn.textContent = isFullscreen() ? 'Leave fullscreen' : 'Fullscreen';
  capBox.checked = captureMouse; jCap.checked = captureMouse; jFs.checked = wantFullscreen;
}
fsBtn.onclick = toggleFullscreen;
capBox.onchange = () => setCapture(capBox.checked);
jCap.onchange = () => setCapture(jCap.checked);
jFs.onchange = () => { wantFullscreen = jFs.checked; localStorage.setItem('shrapnel.fs', wantFullscreen ? '1' : '0'); };
document.addEventListener('fullscreenchange', () => { syncDisplayUi(); resize(); });
document.addEventListener('pointerlockchange', () => {
  if (mouseLocked()) { ownUnlock = false; return; }
  for (const k in keys) keys[k] = false;
  releaseFire(); setDig(false);
  // the browser let go of the mouse (Esc, or switching windows): show the menu, as Esc would
  if (!ownUnlock && inGame()) { unlockedAt = performance.now(); openKeyCfg(); }
  ownUnlock = false;
});
syncDisplayUi();
