// Shrapnel client – Main loop: fixed-step local physics, updates, sending state, rendering.
'use strict';

let last = performance.now(), acc = 0, sendAcc = 0;
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  time += dt;
  if (terrain && paused) { // frozen: just keep drawing (and let messages fade)
    if (roundEndAt) roundEndAt = Date.now() + pausedLeft;
    if (announce) { announce.t -= dt; if (announce.t <= 0) announce = null; }
    for (const f of feed) f.t -= dt;
    while (feed.length && feed[0].t <= 0) feed.shift();
    updateCamera(dt);
    render();
    requestAnimationFrame(frame);
    return;
  }
  updateMapClock(dt);
  if (terrain) {
    if (me.alive) {
      const wx = cam.x + mouse.x / zoom, wy = cam.y + mouse.y / zoom;
      me.aim = Math.atan2(wy - me.y, wx - me.x);
      me.facing = me.lanceT > 0 ? me.lanceDir : Math.cos(me.aim) >= 0 ? 1 : -1; // no turning around mid-charge
    }
    acc += dt;
    while (acc >= STEP) { updateMe(STEP); acc -= STEP; }
    if (me.charging) {
      me.charge = Math.min(1, me.charge + dt / 1.1);
      if (me.charge >= 1) fire(1);
    }
    if (me.autoFiring && WEAPONS[me.weapon].auto && !(WEAPONS[me.weapon].mag && heatOf(me.weapon)[1]) && me.cd[me.weapon] <= 0) fire(1);
    hitMark = Math.max(0, hitMark - dt * 3);
    if (announce) { announce.t -= dt; if (announce.t <= 0) announce = null; }
    for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i].t -= dt) <= 0) flashes.splice(i, 1);
    // low health: heartbeat
    if (me.alive && me.hp > 0 && me.hp <= 30) { me.beatT = (me.beatT || 0) - dt; if (me.beatT <= 0) { me.beatT = 0.45 + me.hp / 60; sfx.beat(); } }
    for (let i = 0; i < me.cd.length; i++) me.cd[i] = Math.max(0, me.cd[i] - dt);
    me.hurtFlash = Math.max(0, me.hurtFlash - dt);
    for (const f of feed) f.t -= dt;
    while (feed.length && feed[0].t <= 0) feed.shift();
    if (showHelp && helpTimer < 1e8) { helpTimer -= dt; if (helpTimer <= 0) showHelp = false; }
    updateRemotes(dt);
    updateProjs(dt);
    updateBeams(dt);
    updateFlameFx(dt);
    updateJetFx(dt);
    updateBolts(dt);
    if (slowMo > 0) slowMo -= dt;
    updateParticles(slowMo > 0 ? dt * 0.25 : dt); // round won: the last blasts hang in the air
    updateCamera(dt);
    sendAcc += dt;
    if (sendAcc >= 1 / 30) { sendAcc %= 1 / 30; sendState(); }
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for debugging from the devtools console
window.shrapnel = { me, remotes, keys, gems, flags, armors, get terrain() { return terrain; }, updateMe, toggleRope, sfx, initAudio, get actx() { return actx; } };
