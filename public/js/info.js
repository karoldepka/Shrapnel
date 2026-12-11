// Shrapnel client – Text shown to players: what power-ups, weapons, random events and map objects do.
'use strict';

const POWER_INFO = {
  od: { name: 'OVERDRIVE', col: '#ff4a4a', rgb: '255,74,74', desc: 'Your weapons do double damage' },
  ha: { name: 'HASTE', col: '#ffd24a', rgb: '255,210,74', desc: 'Run, jetpack and climb 1.5× faster' },
  gh: { name: 'GHOST', col: '#bfe8ff', rgb: '191,232,255', desc: 'Nearly invisible: no name tag, bots only see you up close' },
};
// one-line explanations: the selected weapon (HUD) and things in the world (shown when you're close)
const WEAPON_TIPS = {
  bazooka: 'Rocket that explodes on contact. Hold to charge.', grenade: 'Bounces, goes off after 2.6 s. Hold to charge.',
  shotgun: '6 pellets, short range. Hold to keep firing.', cluster: 'Bursts into 6 bomblets when its fuse runs out.',
  missile: 'Steers toward your mouse cursor.', laser: 'Beam while held. Burns through rock. Energy bar.',
  mg: 'Fast bullets. Overheats if you hold it too long.', flame: 'Stream of fire that sets people burning.',
  sniper: 'Fast heavy slug. Headshots do more damage.', rockets: 'Salvo of little rockets. Overheats.',
  molotov: 'Bottle that bursts into burning puddles.', napalm: 'Canister that sprays a wide carpet of sticky, long-burning gel forward.', mine: 'Lands, arms, and goes off when an enemy comes near.',
  sticky: 'Sticks to ground or people, then blows up.', rail: 'Instant slug through rock and everyone in line.',
  airstrike: 'Bombs drop from the sky onto your cursor.', drill: 'Tunnels through the ground, then explodes.',
  boomerang: 'Curves back to you, hitting each enemy once.', vortex: 'Opens a vortex that pulls people in, then implodes.',
  tesla: 'Lightning to the nearest enemy, jumping on to more.', teleport: 'Jump to the cursor (free space nearby).',
  dynamite: 'Long fuse, huge blast. Run!', mudball: 'Splats a ball of dirt: walls, bridges, burying people.',
  ricochet: 'Bolt that bounces off walls up to 5 times.', hopper: 'Hops along the ground, popping at every bounce.',
  caltrops: 'Spikes that hurt whoever steps on them.', bubble: '4 s bubble: swallows shots, cuts other damage 80%.',
  deflector: 'Hold: shield toward the mouse sends shots back.',
  scutum: 'Hold: a Roman shield toward the mouse sends shots back.',
  berserk: '10 s rage: +5 HP/s, +5% damage a second; damage kept till next kill.',
  lance: 'Lower the lance and charge: 60 damage to everyone in your way.',
  axe: 'Hold to throw further. Hits hard (more on the head), sticks in the ground.',
};
// random events (the server starts them; see server.js)
const EVENT_INFO = {
  meteor: { name: 'METEOR SHOWER', col: '#ff8a3c', desc: 'Rocks rain from the sky: take cover!' },
  lowgrav: { name: 'LOW GRAVITY', col: '#9fd6ff', desc: 'Everything floats: you, jumps and shots' },
  dark: { name: 'BLACKOUT', col: '#b9a8ff', desc: 'Lights out: your torch points where you aim' },
  frenzy: { name: 'FRENZY', col: '#ff4a6b', desc: 'All damage ×1.5, weapons reload twice as fast' },
  rush: { name: 'CRYSTAL RUSH', col: '#7ff7ff', desc: 'Crystals are pouring from the sky!' },
};
const THING_TIPS = {
  armor: ['ARMOR', '+50 armor: soaks 60% of damage', '#7fb0ff'], crate: ['HEALTH', '+40 HP', '#7dff8a'],
  barrel: ['EXPLOSIVE BARREL', 'Blows up when shot or burned', '#ff7a5a'], sentry: ['SENTRY', 'Shoots anyone in sight. Shoot it down!', '#ff8a7a'],
  pad: ['JUMP PAD', 'Step on it to fly up', '#7dffb0'], portal: ['PORTAL', 'Takes you to the ring of the same colour', '#d9b8ff'],
  roller: ['BOULDER', 'Rolls downhill and crushes. Shove or blast it', '#d8c3a5'],
};
