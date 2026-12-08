// Shrapnel server – Random events: meteor shower, low gravity, blackout, frenzy, crystal rush.
'use strict';

// Every minute or so something happens for a few seconds: a meteor shower, low gravity, a blackout,
// a frenzy (more damage, faster reloads) or, in Harvester, a crystal rush.
const EVENTS = { meteor: { dur: 16 }, lowgrav: { dur: 20 }, dark: { dur: 22 }, frenzy: { dur: 15 }, rush: { dur: 14, harvest: true } };
let event = null, nextEventAt = 0, lastEventK = '';
function scheduleEvent() {
  const every = Number(process.env.EVENT_EVERY); // testing: a fixed gap in seconds
  nextEventAt = !cfg.events ? 0 : every > 0 ? now() + every * 1000 : now() + (rand(45, 80) * 1000) / cfg.events;
}
function startEvent() {
  const off = String(cfg.evoff || '').split(',');
  const ok = Object.keys(EVENTS).filter((k) => !off.includes(k) && (!EVENTS[k].harvest || S.hasGems(mode)));
  const fresh = ok.filter((k) => k !== lastEventK); // not the same one twice in a row, if there's a choice
  const kinds = process.env.EVENT_ONLY ? [process.env.EVENT_ONLY] : fresh.length ? fresh : ok;
  if (!kinds.length) { scheduleEvent(); return; } // every event switched off
  const k = kinds[(Math.random() * kinds.length) | 0];
  event = { k, until: now() + EVENTS[k].dur * 1000, acc: 0 };
  lastEventK = k;
  if (k === 'lowgrav') C.GRAVITY = C.BASE_GRAVITY * 0.45;
  broadcast({ t: 'event', k, d: EVENTS[k].dur });
}
function endEvent(quiet) {
  C.GRAVITY = C.BASE_GRAVITY;
  event = null;
  if (!quiet) broadcast({ t: 'event', k: null });
  scheduleEvent();
}
function updateEvents(dt) {
  const t = now();
  if (event && t >= event.until) endEvent();
  if (!event && nextEventAt && t >= nextEventAt) {
    if (roundOverAt || ![...players.values()].some((p) => p.joined && !p.bot)) scheduleEvent();
    else startEvent();
  }
  if (!event) return;
  event.acc += dt;
  if (event.k === 'meteor') {
    while (event.acc >= 0.32) {
      event.acc -= 0.32;
      spawnProjectile({ type: 'meteor', x: rand(60, C.MAP_W - 60), y: rand(-320, -200), vx: rand(-140, 140), vy: rand(220, 380), owner: 0, weapon: 'meteor', radius: rand(22, 34), damage: 34, grav: 1, contact: true, life: 10 });
    }
  } else if (event.k === 'rush') {
    while (event.acc >= 0.22) { event.acc -= 0.22; rainGem(false); }
  } else event.acc = 0;
}
