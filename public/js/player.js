// Shrapnel client – Your own player: local physics (see Shared.Phys), the ninja rope, digging and firing.
'use strict';

function resetRope() { Phys.resetRope(me); }

function toggleRope() {
  if (!me.alive || paused) return;
  if (me.rope.state !== 0) { resetRope(); return; }
  if (Phys.ropeMax(me) < 8) return; // a build without a rope
  Phys.fireRope(me, me.aim);
  sfx.rope(me.x, me.y);
}

function updateMe(dt) {
  if (!me.alive) return;
  const left = held('left'), right = held('right');
  const input = {
    dir: (right ? 1 : 0) - (left ? 1 : 0),
    up: held('up'),
    down: held('down'),
    jet: held('jet'),
    haste: me.pw === 'ha',
  };
  const px0 = me.x, py0 = me.y;
  const hooked = Phys.stepBody(terrain, me, input, dt);
  if (me.padHit) { me.padHit = false; padFx(me.x, me.y + R); }
  if (me.portaled) {
    const pt = me.portaled; me.portaled = null;
    portalFx(pt[0], pt[1], pt[2], pt[3]);
    cam.x += me.x - px0; cam.y += me.y - py0; // keep the view on you
  }
  if (me.digging) {
    // bite out a hole in front (locally right away, then tell the server) and push into it
    me.digT = (me.digT || 0) + dt;
    if (me.digT >= 0.07 / Math.max(0.05, Phys.mod(me, 'dig'))) { // (the build's digging speed)
      me.digT = 0;
      const { x, y } = Phys.digPoint(me, me.aim);
      if (terrain.circleHit(x, y, DIG_R)) {
        applyCarve(x, y, DIG_R, true);
        net({ t: 'dg', x, y });
        if (time - lastDigSfx > 0.22) { lastDigSfx = time; sfx.dig(me.x, me.y, true); }
      }
    }
    Phys.digMove(terrain, me, me.aim, dt);
  }
  if (me.ropeSnapped) { me.ropeSnapped = false; sfx.snap(me.x, me.y); }
  if (hooked) {
    sfx.hook(hooked.x, hooked.y);
    net({ t: 'rope', k: 'hook', x: hooked.x, y: hooked.y });
  }
  if (me.y > C.WATER_Y + 4 && !me.drownSent) {
    me.drownSent = true;
    net({ t: 'drown' });
  }
}

function setDig(on) {
  if (on && Phys.mod(me, 'dig') <= 0) on = false; // a build that can't dig
  if (on === !!me.digging) return;
  me.digging = on;
  net({ t: 'dig', on: on ? 1 : 0 });
}
function stopLaser() {
  if (me.lasering) { me.lasering = false; net({ t: 'laser', on: 0 }); }
  if (me.shielding) { me.shielding = false; net({ t: 'shield', on: 0 }); }
}
function selectWeapon(i, dir) {
  const n = WEAPONS.length;
  dir = dir || (i < me.weapon ? -1 : 1);
  for (let k = 0; k < n && wOff[((i % n) + n) % n]; k++) i += dir; // skip switched-off weapons
  i = ((i % n) + n) % n;
  if (i === me.weapon || wOff[i]) return;
  stopLaser(); stopFlame();
  me.weapon = i;
  me.charging = false; me.charge = 0;
  weaponToast = 1.4;
  sfx.click();
}
function startFire() {
  if (!me.alive || paused) return;
  const w = WEAPONS[me.weapon];
  if (w.continuous) {
    if (me.laserEnergy > 0.1) { me.lasering = true; net({ t: 'laser', on: 1 }); }
    return;
  }
  if (w.hold) { // deflector: up while the button is held
    if ((me.defEnergy ?? 1) > 0.1) { me.shielding = true; net({ t: 'shield', on: 1, w: me.weapon }); sfx.shieldUp(me.x, me.y); }
    return;
  }
  if (w.stream) { if ((me.fuel ?? 1) > 0.05) { me.flaming = true; net({ t: 'flame', on: 1 }); } return; }
  if (w.auto) { me.autoFiring = true; return; } // the main loop fires while held
  if (me.cd[me.weapon] > 0) return;
  if (w.charge) { me.charging = true; me.charge = 0; }
  else fire(1);
}
function stopFlame() {
  if (me.flaming) { me.flaming = false; net({ t: 'flame', on: 0 }); }
}
function releaseFire() {
  me.autoFiring = false;
  stopFlame();
  stopLaser();
  if (me.charging) fire(me.charge);
}
const heatOf = (wi) => (me.heat && me.heat[wi]) || [0, 0];
function fire(power) {
  me.charging = false; me.charge = 0;
  const w = WEAPONS[me.weapon];
  if (!me.alive || me.cd[me.weapon] > 0) return;
  me.cd[me.weapon] = w.cooldown * (curEvent && curEvent.k === 'frenzy' ? 0.5 : 1);
  net({ t: 'fire', w: me.weapon, a: me.aim, p: power, x: me.x, y: me.y, mx: Math.round(cam.x + mouse.x / zoom), my: Math.round(cam.y + mouse.y / zoom) });
  if (w.key === 'shotgun') { me.vx -= Math.cos(me.aim) * 70; me.vy -= Math.sin(me.aim) * 70; shake = Math.max(shake, 3); }
  if (w.key === 'mg') { me.vx -= Math.cos(me.aim) * 5; shake = Math.max(shake, 1.2); }
  if (w.key === 'sniper') { me.vx -= Math.cos(me.aim) * 90; me.vy -= Math.sin(me.aim) * 60; shake = Math.max(shake, 5); }
  if (w.key === 'rockets') { me.vx -= Math.cos(me.aim) * 12; shake = Math.max(shake, 1.6); }
  if (w.key === 'lance') { me.lanceT = w.dur; me.lanceDir = me.facing; me.lanceSpeed = w.speed; me.jumpLock = 0; shake = Math.max(shake, 2.5); }
}
