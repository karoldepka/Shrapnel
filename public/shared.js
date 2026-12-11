// Code shared by the browser client and the Node server.
// Terrain generation must be bit-identical on both sides, so it only uses
// integer hashing and basic float arithmetic (no Math.sin etc.).
(function (root) {
  'use strict';

  const C = {
    MAP_W: 2600,
    MAP_H: 1300,
    WATER_Y: 1225,
    GRAVITY: 640,
    PLAYER_R: 7,
    MAX_HP: 100,
    ROPE_MAX: 460,
    ROPE_SPEED: 1600,
    TICK_HZ: 60,
    SNAP_HZ: 30,
    RESPAWN_MS: 1000,
    JET_ACC: 1250,         // jetpack upward acceleration (px/s^2)
    JET_UP: 300,           // max climb speed while jetting
    JET_TIME: 2.2,         // seconds of thrust on a full tank
    JET_SIDE_ACC: 520,     // sideways steering while jetting (px/s^2)
    JET_SIDE_MAX: 260,     // ... up to this sideways speed
    JET_REFUEL: 1.2,       // seconds to refill the tank on the ground
    JET_REFUEL_AIR: 8,     // ... and in the air (after half a second off the jets)
    WALK_SPEED: 115,       // px/s
    WALK_ACCEL: 14,        // how fast you reach walking speed (1/s)
    WALK_STOP: 20,         // how fast you stop when you let go (1/s)
    JUMP_SPEED: 285,       // upward speed of a jump
    JUMP_PUSH: 50,         // sideways kick of a jump while walking
    WALL_JUMP: 190,        // push away from a wall or steep slope when jumping off it
    AIR_ACCEL: 300,        // steering in the air
    AIR_MAX: 150,          // ... up to this sideways speed
    SWING_ACCEL: 430,      // pumping a swing on the rope
    CLIMB_SPEED: 210,      // climbing up / sliding down the rope
    AIR_DRAG: 0.015,       // fraction of speed lost per second in the air
    ROPE_DRAG: 0.06,       // ... on the rope
    MAX_SPEED: 1100,       // speed limit for players
    PLAYER_BOUNCE: 0.2,    // how much you bounce off the ground and walls (0 = not at all, 1 = fully)
    ROPE_BOUNCE: 0.4,      // ... while on the rope
    BOUNCE_MIN: 120,       // slower impacts than this don't bounce
    PAD_LAUNCH: 780,       // jump pad launch speed
    DIG_SPEED: 70,         // how fast digging carries you forward
    HASTE: 1.5,            // speed multiplier of the Haste power-up
    PROJ_BOUNCE_KEEP: 0.85, // share of speed a bouncing projectile keeps after each bounce
    BOT_SIGHT: 3000,       // bots notice enemies this close (px; the map is 2600 wide)
    BOT_VIEW_W: 1060,      // ... and only inside a screen-sized box around them: what a player sees
    BOT_VIEW_H: 600,       //     (the view is ~820 x 460 world px, and looks ahead ~30% toward the cursor)
    BOT_SIGHT_DARK: 260,   // ... during a blackout
    BOT_SIGHT_GHOST: 140,  // ... someone with the Ghost power-up
  };

  const WEAPONS = [
    { key: 'bazooka', name: 'Bazooka', charge: true, minSpeed: 280, maxSpeed: 1000, cooldown: 0.9, radius: 32, damage: 45 },
    { key: 'grenade', name: 'Grenade', charge: true, minSpeed: 200, maxSpeed: 780, cooldown: 1.0, radius: 36, damage: 50, fuse: 2.6 },
    { key: 'shotgun', name: 'Shotgun', charge: false, auto: true, speed: 1500, pellets: 6, spread: 0.13, cooldown: 0.75, radius: 7, damage: 10 },
    { key: 'cluster', name: 'Cluster Bomb', short: 'Cluster', charge: true, minSpeed: 200, maxSpeed: 740, cooldown: 1.8, radius: 24, damage: 25, fuse: 2.0, bomblets: 6, bombletRadius: 18, bombletDamage: 16 },
    // steers toward the owner's mouse cursor until its fuel runs out
    { key: 'missile', name: 'Guided Missile', short: 'Missile', charge: false, auto: true, speed: 240, maxSpeed: 430, turn: 4.2, fuel: 6, cooldown: 3, radius: 30, damage: 42 },
    // continuous beam while the button is held; drains energy (full bar = `duration` s), refills in `recharge` s
    { key: 'laser', name: 'Laser', charge: false, continuous: true, range: 900, dps: 45, duration: 2.2, recharge: 4, cooldown: 0, radius: 4 },
    // automatic fire while held; every shot adds heat (a full bar = `mag` shots), overheating locks it until it cools
    { key: 'mg', name: 'Machine Gun', short: 'MG', charge: false, auto: true, speed: 1700, spread: 0.045, cooldown: 0.08, damage: 4, radius: 3, mag: 45, cool: 0.45 },
    // short-range stream of fire while held: drains a fuel tank (full = `duration` s, refills in `recharge` s);
    // each flame puff hurts a player once, and sets them burning for `burn` s
    { key: 'flame', name: 'Flamethrower', short: 'Flamer', charge: false, stream: true, speed: 390, spread: 0.09, life: 0.55, rate: 25, damage: 2, burn: 2, burnDps: 5, duration: 3.5, recharge: 4, cooldown: 0 },
    // near-instant heavy slug with a laser sight; hits above the shoulders do `head` x damage
    { key: 'sniper', name: 'Sniper Rifle', short: 'Sniper', charge: false, auto: true, speed: 4200, cooldown: 1.6, damage: 58, head: 1.6, radius: 4, range: 2400 },
    // rapid-fire little rockets with a small blast; a full salvo (`mag`) overheats the pod
    { key: 'rockets', name: 'Rocket Pod', short: 'Rockets', charge: false, auto: true, speed: 760, spread: 0.07, cooldown: 0.15, radius: 15, damage: 13, mag: 10, cool: 0.38 },
    // thrown bottle that shatters on impact into `blobs` burning puddles; standing in one hurts `fireDps`
    // and sets you burning for `burn` s (also the thrower). Puddles burn for about `fireLife` s
    { key: 'molotov', name: 'Molotov', charge: true, minSpeed: 200, maxSpeed: 720, cooldown: 1.6, radius: 7, damage: 8, blobs: 16, fireLife: 5, fireDps: 16, burn: 2 },
    // sticks where it lands, arms after `arm` s, then goes off when an enemy comes within `trigger` px (max `max` each)
    { key: 'mine', name: 'Land Mine', short: 'Mine', charge: true, minSpeed: 100, maxSpeed: 420, cooldown: 1.0, radius: 30, damage: 50, arm: 1.0, trigger: 34, max: 4, life: 45 },
    // sticks to the first thing it touches (terrain or a player) and blows up when the fuse runs out
    { key: 'sticky', name: 'Sticky Bomb', short: 'Sticky', charge: true, minSpeed: 200, maxSpeed: 760, cooldown: 1.4, radius: 32, damage: 52, fuse: 2.2 },
    // instant slug that pierces terrain (drilling a thin tunnel) and every player on the line
    { key: 'rail', name: 'Railgun', short: 'Rail', charge: false, auto: true, cooldown: 3.5, damage: 62, range: 1400, hole: 5 },
    // calls `bombs` bombs down from the sky onto the cursor's x
    { key: 'airstrike', name: 'Airstrike', short: 'Air', charge: false, cooldown: 16, radius: 28, damage: 36, bombs: 5 },
    // tunnels through terrain for `drill` s, then explodes (or on hitting a player)
    { key: 'drill', name: 'Drill Missile', short: 'Drill', charge: false, auto: true, speed: 430, cooldown: 2.2, radius: 26, damage: 40, drill: 0.9 },
    // curves back to the thrower; hurts each player it passes once
    { key: 'boomerang', name: 'Boomerang', short: 'Boomer', charge: false, auto: true, speed: 640, cooldown: 1.2, damage: 26, life: 2.8 },
    // bouncing grenade that opens a vortex for `pull` s, sucking in players and crystals, then implodes
    { key: 'vortex', name: 'Vortex Grenade', short: 'Vortex', charge: true, minSpeed: 200, maxSpeed: 720, cooldown: 4, radius: 42, damage: 42, fuse: 1.5, pull: 2.2, reach: 190 },
    // lightning to the nearest enemy in sight within `range`, jumping on to `chain` more within `chainRange`
    { key: 'tesla', name: 'Tesla Coil', short: 'Tesla', charge: false, auto: true, cooldown: 1.0, damage: 24, range: 290, chain: 2, chainRange: 170 },
    // jump to the cursor (free space within `range`)
    { key: 'teleport', name: 'Teleporter', short: 'Telep.', charge: false, cooldown: 7, range: 650 },
    // a lit stick dropped close by: long fuse, huge blast
    { key: 'dynamite', name: 'Dynamite', short: 'Dynam.', charge: true, minSpeed: 60, maxSpeed: 340, cooldown: 3, radius: 62, damage: 78, fuse: 3 },
    // splats a ball of fresh dirt where it lands: walls, bridges, plugging tunnels, burying people
    { key: 'mudball', name: 'Mud Bomb', short: 'Mud', charge: true, minSpeed: 200, maxSpeed: 760, cooldown: 1.0, radius: 28, damage: 0 },
    // fast bolt that bounces off walls up to `bounces` times (it can hit you too)
    { key: 'ricochet', name: 'Ricochet', short: 'Ricoch.', charge: false, auto: true, speed: 900, cooldown: 0.5, damage: 17, radius: 5, bounces: 5, life: 2.2 },
    // bomb that hops along the ground, popping at every bounce, with a bigger bang at the end
    { key: 'hopper', name: 'Hopper', charge: true, minSpeed: 200, maxSpeed: 700, cooldown: 2.4, radius: 16, damage: 18, hops: 5, finalRadius: 28, finalDamage: 34 },
    // a fan of spikes that bounce, settle and hurt whoever steps on them
    { key: 'caltrops', name: 'Caltrops', short: 'Spikes', charge: false, cooldown: 2.5, speed: 430, count: 12, damage: 9, life: 7 },
    // a bubble around you for `dur` s: swallows incoming shots and takes `absorb` of all other damage.
    // It stays up when you switch weapons
    { key: 'bubble', name: 'Bubble Shield', short: 'Bubble', charge: false, cooldown: 15, dur: 4, radius: 23, absorb: 0.8 },
    // held: a curved shield in front of you, turned with the mouse. Sends shots back the way you aim
    // (they become yours) and blocks blasts, beams and slugs from that side. Drains energy (full = `duration` s)
    // heavy canister that bursts into a carpet of sticky burning gel, sprayed forward along the way it flew
    // (`blobs` blobs, fanned `spread` px/s). The gel sticks to whatever it touches, walls and ceilings too,
    // burns `fireLife` s, hurts `fireDps` and sets you burning for `burn` s
    { key: 'napalm', name: 'Napalm', charge: true, minSpeed: 220, maxSpeed: 680, cooldown: 6, radius: 12, damage: 14, blobs: 34, spread: 650, fireLife: 9, fireDps: 24, burn: 4 },
    { key: 'deflector', name: 'Deflector', short: 'Deflect', charge: false, hold: true, cooldown: 0, duration: 3.5, recharge: 5, arc: 1.05, radius: 20, cost: 0.06 },
    // Berserker: for `dur` s you heal `regen` HP/s and your damage grows by `rage` (5%) every second
    { key: 'berserk', name: 'Berserker', short: 'Berserk', charge: false, cooldown: 25, dur: 10, regen: 5, rage: 0.05 },
    // the same as the Deflector (shares its energy), but a Roman scutum: red, curved, with a brass boss
    { key: 'scutum', name: 'Centurion Shield', short: 'Scutum', charge: false, hold: true, cooldown: 0, duration: 3.5, recharge: 5, arc: 1.05, radius: 20, cost: 0.06 },
    // Hussar charge: lower the lance and rush forward for `dur` s at `speed`; everyone the lance or your body
    // touches on the way takes `damage` (once each per charge) and is thrown aside
    { key: 'lance', name: 'Hussar Charge', short: 'Lance', charge: false, cooldown: 5, dur: 0.85, speed: 540, damage: 60, reach: 17, knock: 430 },
    // Viking throwing axe: thrown end over end (hold to throw further). A direct hit does `damage`
    // (`head` x above the shoulders) and knocks the axe away; it bites into soil and stone where it lands
    // (steel makes it glance off) and stays there for `life` s
    { key: 'axe', name: 'Throwing Axe', short: 'Axe', charge: true, minSpeed: 300, maxSpeed: 900, cooldown: 1.1, damage: 44, head: 1.5, knock: 220, life: 6 },
  ];
  // How each weapon's projectiles fly: grav = share of gravity, bounce = how bouncy off the terrain
  // (0..1), bounces = times a shot that blows up on contact bounces off the terrain first, life = seconds.
  const FLIGHT = {
    bazooka: { grav: 1, bounces: 0, bounce: 0.5 },
    grenade: { grav: 1, bounce: 0.45 },
    shotgun: { grav: 0.15, life: 0.8, bounces: 0, bounce: 0.5 },
    cluster: { grav: 1, bounce: 0.4 },
    missile: { bounces: 0, bounce: 0.5 },
    mg: { grav: 0.05, life: 0.9, bounces: 0, bounce: 0.5 },
    sniper: { grav: 0.02, bounces: 0, bounce: 0.5 },
    rockets: { grav: 0.25, life: 3, bounces: 0, bounce: 0.5 },
    airstrike: { grav: 1, life: 8, bounces: 0, bounce: 0.3 },
    drill: { grav: 0.12, life: 4 },
    ricochet: { grav: 0, bounce: 1 },
    caltrops: { grav: 1, bounce: 0.35 },
    boomerang: { bounce: 0.6 },
    mine: { grav: 1, bounce: 0.2 },
    vortex: { grav: 1, bounce: 0.4 },
    dynamite: { grav: 1, bounce: 0.15 },
    sticky: { grav: 1 },
    mudball: { grav: 1, bounces: 0, bounce: 0.4 },
    hopper: { grav: 1, life: 12 },
    molotov: { grav: 1, bounces: 0, bounce: 0.3 },
    napalm: { grav: 1, bounces: 0, bounce: 0.3 },
    axe: { grav: 1, bounce: 0.3 },
  };
  for (const w of WEAPONS) for (const [k, v] of Object.entries(FLIGHT[w.key] || {})) if (w[k] === undefined) w[k] = v;

  // ---------- tuning: every number above can be overridden in the match settings ----------
  // cfg.tune = { 'C.GRAVITY': 500, 'shotgun.bounces': 2, ... } (only what differs from the default).
  // The server and every client apply the same overrides, so local movement stays in step.
  const C_DEFAULTS = Object.assign({}, C);
  const W_DEFAULTS = WEAPONS.map((w) => Object.assign({}, w));
  const NOT_TUNABLE = ['MAP_W', 'MAP_H', 'WATER_Y', 'PLAYER_R', 'TICK_HZ', 'SNAP_HZ'];
  const INT_FIELDS = ['pellets', 'bounces', 'bombs', 'count', 'mag', 'max', 'hops', 'bomblets', 'blobs', 'chain', 'MAX_HP', 'RESPAWN_MS'];
  const TUNE_LABELS = {
    GRAVITY: 'Gravity', MAX_HP: 'Max health', ROPE_MAX: 'Rope length', ROPE_SPEED: 'Rope shot speed', RESPAWN_MS: 'Respawn delay (ms)',
    JET_ACC: 'Jetpack thrust', JET_UP: 'Jetpack climb speed', JET_TIME: 'Jetpack fuel (s)', JET_SIDE_ACC: 'Jetpack steering', JET_SIDE_MAX: 'Jetpack side speed',
    JET_REFUEL: 'Jetpack refuel, ground (s)', JET_REFUEL_AIR: 'Jetpack refuel, air (s)', WALK_SPEED: 'Walk speed', WALK_ACCEL: 'Walk acceleration',
    WALK_STOP: 'Walk stopping', JUMP_SPEED: 'Jump speed', JUMP_PUSH: 'Jump side kick', WALL_JUMP: 'Wall jump push', AIR_ACCEL: 'Air steering',
    AIR_MAX: 'Air side speed', SWING_ACCEL: 'Rope swing push', CLIMB_SPEED: 'Rope climb speed', AIR_DRAG: 'Air drag', ROPE_DRAG: 'Rope drag',
    MAX_SPEED: 'Max player speed', PLAYER_BOUNCE: 'Player bounce', ROPE_BOUNCE: 'Player bounce on rope', BOUNCE_MIN: 'Min speed to bounce',
    PAD_LAUNCH: 'Jump pad launch', BOT_SIGHT: 'Bot sight range', BOT_VIEW_W: 'Bot view width (like a screen)', BOT_VIEW_H: 'Bot view height (like a screen)', BOT_SIGHT_DARK: 'Bot sight in a blackout', BOT_SIGHT_GHOST: 'Bot sight of a Ghost', DIG_SPEED: 'Dig speed', HASTE: 'Haste multiplier', PROJ_BOUNCE_KEEP: 'Speed kept per projectile bounce',
    minSpeed: 'Min throw speed', maxSpeed: 'Max speed', cooldown: 'Reload (s)', radius: 'Blast radius', damage: 'Damage', fuse: 'Fuse (s)',
    speed: 'Speed', pellets: 'Pellets', spread: 'Spread', bomblets: 'Bomblets', bombletRadius: 'Bomblet radius', bombletDamage: 'Bomblet damage',
    turn: 'Turn rate', fuel: 'Fuel (s)', range: 'Range', dps: 'Damage per s', duration: 'Full charge (s)', recharge: 'Recharge (s)', mag: 'Shots to overheat',
    cool: 'Cool down (s)', life: 'Lifetime (s)', rate: 'Rate', burn: 'Burn (s)', burnDps: 'Burn damage per s', head: 'Headshot multiplier',
    blobs: 'Fire blobs', fireLife: 'Fire lasts (s)', fireDps: 'Fire damage per s', arm: 'Arming time (s)', trigger: 'Trigger distance', max: 'Max at once',
    hole: 'Hole size', bombs: 'Bombs', drill: 'Drilling time (s)', pull: 'Pull strength', reach: 'Reach', chain: 'Chain jumps', chainRange: 'Chain range',
    bounces: 'Bounces off terrain', hops: 'Hops', finalRadius: 'Final blast radius', finalDamage: 'Final blast damage', count: 'Count', dur: 'Lasts (s)',
    absorb: 'Absorbs', knock: 'Knockback', arc: 'Arc', cost: 'Energy per block', grav: 'Gravity share', bounce: 'Bounciness',
  };
  const tuneRange = (field, def) => /bounce$|BOUNCE$|KEEP$/i.test(field) && field !== 'bounces' ? [0, 2] : INT_FIELDS.includes(field) ? [0, Math.max(100, def * 20)] : [0, Math.max(def * 20, 50)];
  // [{ group, key: 'C.GRAVITY' | 'shotgun.pellets', field, label, def, min, max, int }]
  const TUNABLES = [];
  for (const k of Object.keys(C_DEFAULTS)) {
    if (NOT_TUNABLE.includes(k)) continue;
    const [min, max] = tuneRange(k, C_DEFAULTS[k]);
    TUNABLES.push({ group: k.startsWith('BOT_') ? 'Bots' : 'Player & world', key: 'C.' + k, field: k, label: TUNE_LABELS[k] || k, def: C_DEFAULTS[k], min, max, int: INT_FIELDS.includes(k) });
  }
  WEAPONS.forEach((w, i) => {
    for (const [f, v] of Object.entries(W_DEFAULTS[i])) {
      if (typeof v !== 'number') continue;
      const [min, max] = tuneRange(f, v);
      TUNABLES.push({ group: w.name, key: w.key + '.' + f, field: f, label: TUNE_LABELS[f] || f, def: v, min, max, int: INT_FIELDS.includes(f), wi: i });
    }
  });
  const TUNE_BY_KEY = Object.fromEntries(TUNABLES.map((t) => [t.key, t]));
  // Overrides cleaned up: known keys only, numbers clamped to their range, defaults dropped.
  function cleanTune(src) {
    const out = {};
    if (!src || typeof src !== 'object') return out;
    for (const [k, v] of Object.entries(src)) {
      const t = TUNE_BY_KEY[k];
      if (!t || v === '' || v === null || !isFinite(Number(v))) continue;
      let n = Math.max(t.min, Math.min(t.max, Number(v)));
      n = t.int ? Math.round(n) : Math.round(n * 10000) / 10000;
      if (n !== t.def) out[k] = n;
    }
    return out;
  }
  // Set C and WEAPONS to the defaults plus these overrides (objects are changed in place).
  function applyTuning(tune) {
    tune = tune || {};
    for (const t of TUNABLES) {
      const v = tune[t.key] !== undefined ? tune[t.key] : t.def;
      if (t.wi === undefined) C[t.field] = v; else WEAPONS[t.wi][t.field] = v;
    }
    C.BASE_GRAVITY = C.GRAVITY; // events (low gravity) scale from this
  }
  C.BASE_GRAVITY = C.GRAVITY;

  // ---------- deterministic noise ----------
  function hash2(x, y, seed) {
    let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function valueNoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function fbm(x, y, seed, octaves) {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * valueNoise(x * freq, y * freq, seed + i * 1013);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }

  // ---------- terrain (vector) ----------
  // The terrain is a density field sampled on a CELL-px grid. The surface is the 0.5 iso-contour of
  // that field, extracted with marching squares into line segments: collision, rope wrapping and
  // rendering all use that vector outline. Explosions lower the field inside a circle, which keeps
  // craters perfectly round and keeps every client bit-identical (only + - * / and sqrt are used).
  const CELL = 4;

  // Map styles. Generation lives here (must match on server and clients);
  // colors/sky for each style live in the client.
  const STYLES = [
    { key: 'meadow', name: 'Sunset Meadows' },
    { key: 'caverns', name: 'Crystal Caverns' },
    { key: 'canyon', name: 'Red Canyon' },
    { key: 'arctic', name: 'Frozen Isles' },
    { key: 'volcano', name: 'Ashen Volcano' },
    { key: 'jungle', name: 'Overgrown Jungle' },
    { key: 'dunes', name: 'Desert Dunes' },
    { key: 'sky', name: 'Sky Islands' },
  ];

  // Match + map settings. Server validates against these choices, clients build their menus from them.
  // `only`: shown for that mode only. `map`: changing it generates a new map.
  // `num: [min, max]`: besides the listed choices any number in that range is allowed (custom entry).
  // weapon families, to switch a whole group on or off at once (settings and character builds)
  const WEAPON_GROUPS = [
    ['Explosives', ['bazooka', 'grenade', 'cluster', 'missile', 'rockets', 'mine', 'sticky', 'dynamite', 'hopper', 'vortex', 'drill', 'airstrike']],
    ['Guns', ['shotgun', 'mg', 'sniper', 'rail', 'ricochet', 'boomerang', 'axe', 'caltrops']],
    ['Energy', ['laser', 'tesla']],
    ['Fire', ['flame', 'molotov', 'napalm']],
    ['Shields', ['bubble', 'deflector', 'scutum']],
    ['Utility', ['teleport', 'mudball', 'berserk', 'lance']],
  ];
  const SETTINGS = [
    { key: 'mode', label: 'Mode', def: 'dm', map: true, ch: [['dm', 'Deathmatch'], ['harvest', 'Harvester (crystals)'], ['thv', 'Team Harvester (teams)'], ['ctf', 'Capture the flag (teams)'], ['koth', 'King of the Hill'], ['dom', 'Domination (teams)']] },
    { key: 'hold', label: 'Seconds on the hill to win', def: 90, only: 'koth', num: [5, 36000], int: true, unit: ' s', ch: [[30, '30 s'], [60, '1 min'], [90, '1.5 min'], [120, '2 min'], [180, '3 min']] },
    { key: 'hillmove', label: 'Hill moves every', def: 45, only: 'koth', num: [0, 3600], int: true, unit: ' s', ch: [[0, 'Never'], [30, '30 s'], [45, '45 s'], [60, '1 min'], [120, '2 min']] },
    { key: 'domwin', label: 'Points to win', def: 300, only: 'dom', num: [10, 1000000], int: true, ch: [[150, '150'], [300, '300'], [500, '500'], [1000, '1000']] },
    { key: 'time', label: 'Time limit (min)', def: 0, num: [0, 600], unit: ' min', ch: [[0, 'No limit'], [2, '2 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min']] },
    { key: 'target', label: 'Crystals to win', def: 30, only: 'harvest,thv', num: [1, 100000], int: true, ch: [[10, '10'], [20, '20'], [30, '30'], [50, '50'], [75, '75'], [100, '100']] },
    { key: 'caps', label: 'Captures to win', def: 3, only: 'ctf', num: [1, 1000], int: true, ch: [[1, '1'], [2, '2'], [3, '3'], [5, '5'], [10, '10']] },
    { key: 'loss', label: 'Crystals lost on death', def: 50, only: 'harvest,thv', num: [-100000, 100], int: true, ch: [[0, 'None'], [-1, '1 crystal'], [-3, '3 crystals'], [-5, '5 crystals'], [-10, '10 crystals'], [25, '25%'], [50, '50%'], [100, 'All']] },
    { key: 'gems', label: 'Crystals on the map', def: 45, only: 'harvest,thv', num: [0, 400], int: true, ch: [[15, 'Sparse'], [30, 'Low'], [45, 'Normal'], [70, 'High'], [110, 'Loaded']] },
    { key: 'respawn', label: 'Crystal respawn (s)', def: 1.5, only: 'harvest,thv', num: [0, 3600], unit: ' s', ch: [[0, 'Never'], [5, 'Slow'], [1.5, 'Normal'], [0.6, 'Fast'], [0.2, 'Very fast']] },
    { key: 'rain', label: 'Crystals from the sky (%)', def: 40, only: 'harvest,thv', num: [0, 100], unit: '%', ch: [[0, 'None'], [40, 'Some'], [100, 'All']] },
    { key: 'shield', label: 'Shield % per crystal', def: 0, only: 'harvest,thv', num: [0, 100], unit: '%', ch: [[0, 'Off'], [1, '1% per crystal'], [2, '2% per crystal'], [3, '3% per crystal']] },
    { key: 'ff', label: 'Friendly fire', def: 0, only: 'ctf,thv,dom', ch: [[0, 'Off'], [1, 'On']] },
    // characters: everyone picks their own build, or the match forces one on everybody (bots too): the
    // balanced default, or the build of the player who set it (sent along as `fbuild`)
    { key: 'force', label: 'Characters', def: 0, ch: [[0, 'Everyone builds their own'], [1, 'Everyone balanced'], [2, 'Everyone gets my character']] },
    { key: 'fbuild', label: 'Forced character', def: null, build: true, hidden: true, ch: [] },
    { key: 'regen', label: 'Health regen (HP/s)', def: 0, num: [0, 100], unit: ' HP/s', ch: [[0, 'Off'], [1, 'Slow'], [3, 'Normal'], [8, 'Fast']] },
    { key: 'magnet', label: 'Crystal magnet range', def: 0, only: 'harvest,thv', num: [0, 800], int: true, unit: ' px', ch: [[0, 'Off'], [60, 'Short'], [130, 'Normal'], [220, 'Long']] },
    { key: 'powerups', label: 'Power-ups', def: 2, num: [0, 20], int: true, ch: [[0, 'Off'], [1, 'Rare'], [2, 'Some'], [4, 'Lots']] },
    { key: 'events', label: 'Random events', def: 1, num: [0, 4], ch: [[0, 'Off'], [1, 'Sometimes'], [2, 'Often']] },
    // comma-separated event keys that never happen (a checkbox each, ticked = allowed)
    { key: 'evoff', label: 'Events allowed (untick to disable)', def: '', list: [['meteor', 'Meteor shower'], ['lowgrav', 'Low gravity'], ['dark', 'Blackout'], ['frenzy', 'Frenzy'], ['rush', 'Crystal rush']] },
    { key: 'sentries', label: 'Sentry turrets', def: 2, num: [0, 12], int: true, ch: [[0, 'Off'], [1, '1'], [2, '2'], [4, '4']] },
    { key: 'rollers', label: 'Rolling boulders', def: 4, num: [0, 30], int: true, ch: [[0, 'Off'], [2, 'Few'], [4, 'Some'], [8, 'Lots']] },
    { key: 'barrels', label: 'Explosive barrels', def: 6, num: [0, 40], int: true, ch: [[0, 'Off'], [3, 'Few'], [6, 'Some'], [12, 'Lots']] },
    { key: 'armor', label: 'Armor pickups', def: 0, num: [0, 40], int: true, ch: [[0, 'Off'], [2, 'A little'], [4, 'Some'], [7, 'Lots']] },
    { key: 'filter', label: 'Name filter', def: 1, ch: [[1, 'On'], [0, 'Off']] },
    { key: 'wind', label: 'Wind', grp: 'Weapons', def: 1, num: [0, 5], ch: [[0, 'Off'], [1, 'Light'], [2, 'Strong'], [3, 'Gale']] },
    { key: 'mturn', label: 'Missile turn rate', grp: 'Weapons', def: 2, num: [0.25, 8], unit: '×', ch: [[1, 'Classic'], [2, 'Agile'], [3, 'Very agile'], [5, 'Insane']] },
    // comma-separated weapon keys nobody can use (see weaponsOff); at least one weapon always stays on
    { key: 'off', label: 'Weapons allowed (untick to disable)', grp: 'Weapons', def: 'teleport', keepOne: true, list: WEAPONS.map((w) => [w.key, w.name]), groups: WEAPON_GROUPS },
    { key: 'style', label: 'Map style', def: -1, map: true, ch: [[-1, 'Random']].concat(STYLES.map((st, i) => [i, st.name])) },
    { key: 'cover', label: 'Land cover (%)', def: 0, map: true, num: [0, 95], unit: '%', ch: [[0, 'Auto (per style)'], [15, '15%'], [25, '25%'], [35, '35%'], [50, '50%'], [65, '65%'], [80, '80%']] },
    { key: 'land', label: 'Land thickness', def: 0, map: true, num: [-5, 5], ch: [[-2, 'Very little'], [-1, 'Less'], [0, 'Normal'], [1, 'More'], [2, 'Lots']] },
    { key: 'hard', label: 'Brick & steel buildings', def: 1, map: true, num: [0, 6], ch: [[0, 'None'], [1, 'Some'], [2, 'Lots'], [3, 'Fortress']] },
    { key: 'rocks', label: 'Boulders', def: 1, map: true, num: [0, 6], ch: [[0, 'None'], [1, 'Some'], [2, 'Lots']] },
    { key: 'water', label: 'Water', def: 1, map: true, ch: [[1, 'On'], [0, 'Off (solid floor)']] },
    { key: 'roof', label: 'Roof', def: 0, map: true, num: [0, 5], ch: [[0, 'Off'], [1, 'Thin'], [2, 'Thick']] },
    { key: 'movers', label: 'Moving platforms', def: 1, map: true, num: [0, 6], ch: [[0, 'Off'], [1, 'Some'], [2, 'Lots']] },
    { key: 'pads', label: 'Jump pads', def: 1, map: true, num: [0, 5], ch: [[0, 'Off'], [1, 'Some'], [2, 'Lots']] },
    { key: 'mapw', label: 'Map width', def: 2600, map: true, num: [1200, 6000], int: true, unit: ' px', ch: [[1800, 'Small'], [2600, 'Normal'], [3600, 'Large'], [5000, 'Huge']] },
    { key: 'maph', label: 'Map height', def: 1300, map: true, num: [800, 2400], int: true, unit: ' px', ch: [[1000, 'Low'], [1300, 'Normal'], [1700, 'Tall'], [2200, 'Huge']] },
    { key: 'portals', label: 'Portal pairs', def: 1, map: true, num: [0, 3], int: true, ch: [[0, 'Off'], [1, '1 pair'], [2, '2 pairs'], [3, '3 pairs']] },
    // every number in the game (physics and weapons): see TUNABLES; shown as its own section
    { key: 'tune', label: 'Tuning', grp: 'Tuning', def: {}, tune: true, ch: [] },
  ];
  // Keep only valid choices; anything missing/invalid falls back to `base` (or the default).
  function cleanSettings(src, base) {
    const out = {};
    for (const st of SETTINGS) {
      const v = src ? src[st.key] : undefined;
      if (st.tune) { out[st.key] = v !== undefined && v !== null ? cleanTune(v) : base && base[st.key] ? cleanTune(base[st.key]) : {}; continue; }
      if (st.build) { // a character build (only the stats and weapons; the pool is checked where it's used)
        const b = v && typeof v === 'object' ? v : base && base[st.key] && typeof base[st.key] === 'object' ? base[st.key] : null;
        out[st.key] = b ? cleanBuild(b, null) : null;
        continue;
      }
      if (st.list) { // a set of switched-off items, kept as "key,key" in the list's order
        const keys = Array.isArray(v) ? v.map(String) : typeof v === 'string' ? v.split(',') : null;
        if (!keys) { out[st.key] = base && typeof base[st.key] === 'string' ? base[st.key] : st.def; continue; }
        const off = st.list.filter(([k]) => keys.includes(k)).map(([k]) => k);
        if (st.keepOne && off.length >= st.list.length) off.pop();
        out[st.key] = off.join(',');
        continue;
      }
      const hit = v === undefined || v === null ? null : st.ch.find((c) => String(c[0]) === String(v));
      let val = hit ? hit[0] : undefined;
      if (val === undefined && st.num && v !== '' && v !== null && isFinite(Number(v))) {
        let n = Math.max(st.num[0], Math.min(st.num[1], Number(v)));
        n = st.int ? Math.round(n) : Math.round(n * 100) / 100;
        val = n;
      }
      out[st.key] = val !== undefined ? val : base && base[st.key] !== undefined ? base[st.key] : st.def;
    }
    return out;
  }

  // opts: { land: -2..2, hard: 0..3, water: 0|1, roof: 0..2, movers: 0..2 } (see SETTINGS)
  const MAP_W0 = C.MAP_W, MAP_H0 = C.MAP_H;
  function Terrain(seed, style, opts) {
    opts = opts || {};
    this.seed = seed >>> 0;
    this.style = STYLES[style] ? style | 0 : 0;
    const num = (v, d) => (isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d);
    this.opts = { cover: num(opts.cover, 0), land: num(opts.land, 0), hard: num(opts.hard, 1), water: Number(opts.water) === 0 ? 0 : 1, roof: num(opts.roof, 0), movers: num(opts.movers, 1), rocks: num(opts.rocks, 1), pads: num(opts.pads, 1), portals: num(opts.portals, 1), mirror: Number(opts.mirror) ? 1 : 0 };
    // map size (a map setting): every part of the game reads C.MAP_W / MAP_H / WATER_Y, so set them here
    // on both server and clients, which build the map from the same options
    this.w = C.MAP_W = Math.round(Math.max(1200, Math.min(6000, num(opts.mw, MAP_W0))));
    this.h = C.MAP_H = Math.round(Math.max(800, Math.min(2400, num(opts.mh, MAP_H0))));
    this.cell = CELL;
    this.nw = Math.ceil(this.w / CELL) + 1;
    this.nh = Math.ceil(this.h / CELL) + 1;
    this.f = new Float32Array(this.nw * this.nh);
    this.mat = new Uint8Array(this.nw * this.nh); // 0 soil, 1 stone (hard to destroy), 2 steel (indestructible), 3 rock (boulders, barely chipped)
    this.movers = [];
    this.pads = [];    // jump pads: { x, y } (y = top of the pad)
    this.portals = []; // portal pairs: { ax, ay, bx, by }
    this.time = 0;
    // there is only ever one live map per process, so the water line is global
    C.WATER_Y = this.opts.water ? this.h - 75 : this.h + 2000;
    this.generate();
  }

  const edgeFalloff = (x, w, width) => {
    const e = Math.min(x, w - 1 - x);
    return e < width ? 1 - e / width : 0;
  };

  // Each generator returns, per column, a function y -> signed "distance" in px (positive = solid).
  const GEN = {
    // rolling hills, floating islands, a few tunnels
    meadow(x, s, w, h) {
      const ef = edgeFalloff(x, w, 220);
      const ground = 0.7 + (fbm(x / 420, 3.5, s + 77, 3) - 0.5) * 0.45;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 210, y / 190, s, 5);
        d += (ny - ground) * 1.25;
        if (ny < ground - 0.06 && ny > 0.1) d += Math.max(0, fbm(x / 150, y / 80, s + 4242, 4) - 0.53) * 3.4;
        if (ny > ground - 0.1) d -= Math.max(0, 0.035 - Math.abs(fbm(x / 170, y / 120, s + 999, 3) - 0.5)) * 14;
        d -= ef * ef * 1.1;
        if (y < 90) d -= (90 - y) / 90;
        return (d - 0.55) * 250;
      };
    },
    // mostly solid rock riddled with big chambers and tunnels: lots of ceilings to rope from
    caverns(x, s, w, h) {
      const ef = edgeFalloff(x, w, 120);
      return (y) => {
        const ny = y / h;
        if (y < 40) return 20;
        const chamber = fbm(x / 230, y / 150, s, 4);
        const tunnel = Math.abs(fbm(x / 160, y / 120, s + 999, 3) - 0.5);
        let open = chamber - 0.43 + Math.max(0, 0.06 - tunnel) * 6;
        open += 0.25 * Math.exp(-((ny - 0.45) * (ny - 0.45)) / 0.03); // wider in the middle band
        open -= ef * 0.6;
        if (ny > 0.9) open += (ny - 0.9) * 4; // let the water in at the bottom
        return (0.12 - open) * 250;
      };
    },
    // terraced mesas and tall sandstone pillars with flat caps, ledges and arches
    canyon(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const raw = fbm(x / 380, 1.5, s + 7, 3);
      const terrace = Math.floor(raw * 6) / 6 + (raw * 6 - Math.floor(raw * 6)) * 0.04;
      const ground = 0.92 - terrace * 0.55;
      const pillarN = fbm(x / 75, 0.5, s + 31, 2);
      const pillarTop = 0.18 + fbm(x / 120, 9.5, s + 61, 2) * 0.35;
      const inner = ef < 0.2;
      return (y) => {
        const ny = y / h;
        if (ef > 0.85) return -20;
        const gl = ground - ef * 0.3 + (fbm(x / 60, y / 60, s + 5, 3) - 0.5) * 0.05;
        let m = (ny - gl) * h;
        if (inner) {
          m = Math.max(m, Math.min((pillarN - 0.68) * 250, (ny - pillarTop) * h, (ground - ny) * h + 4));
          m = Math.max(m, Math.min((pillarN - 0.6) * 250, (ny - (pillarTop - 0.02)) * h, (pillarTop + 0.012 - ny) * h));
        }
        if (ef < 0.5 && ny > 0.1 && ny < ground - 0.06) {
          const slab = fbm(x / 170, y / 30, s + 4242, 3);
          m = Math.max(m, Math.min((slab - 0.67) * 150, (ny - 0.12) * h, (ground - 0.08 - ny) * h));
        }
        const arch = Math.min((0.03 - Math.abs(fbm(x / 150, y / 50, s + 77, 2) - 0.5)) * 300, (ny - (ground - 0.25)) * h, (ground - 0.02 - ny) * h);
        return Math.min(m, -arch);
      };
    },
    // flat ice floes and floating bergs over open water, little ground
    arctic(x, s, w, h) {
      const ef = edgeFalloff(x, w, 160);
      const ground = 0.86 + (fbm(x / 300, 7.5, s + 77, 3) - 0.5) * 0.25;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 260, y / 70, s, 4) * 0.9;
        d += (ny - ground) * 3;
        if (ny > 0.1 && ny < ground - 0.04) d += Math.max(0, fbm(x / 230, y / 38, s + 4242, 4) - 0.44) * 3.6;
        d -= ef * ef * 1.2;
        if (y < 80) d -= (80 - y) / 80;
        return (d - 0.53) * 250;
      };
    },
    // jagged ridged peaks, floating rocks and a lava sea
    volcano(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const n = fbm(x / 260, 2.5, s + 77, 4);
      const ridge = 1 - Math.abs(2 * n - 1);
      const ground = 0.95 - ridge * 0.55;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 120, y / 120, s, 4) * 0.5 + 0.25;
        d += (ny - ground) * 2.2;
        if (ny > 0.08 && ny < ground - 0.08) d += Math.max(0, fbm(x / 130, y / 95, s + 4242, 4) - 0.56) * 3.8;
        d -= ef * ef * 1.2;
        if (y < 70) d -= (70 - y) / 70;
        return (d - 0.55) * 250;
      };
    },
    // dense hills under a leafy canopy held up by tree trunks: ropes everywhere
    jungle(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const ground = 0.8 + (fbm(x / 300, 2.5, s + 77, 3) - 0.5) * 0.3;
      const trunk = fbm(x / 45, 0.5, s + 31, 2);
      const canopyY = 0.24 + (fbm(x / 160, 6.5, s + 61, 3) - 0.5) * 0.16;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 160, y / 140, s, 4);
        d += (ny - ground) * 2;
        if (ny > ground - 0.1) d -= Math.max(0, 0.035 - Math.abs(fbm(x / 170, y / 110, s + 999, 3) - 0.5)) * 12;
        const leaf = fbm(x / 80, y / 45, s + 4242, 4) - 0.42 - Math.abs(ny - canopyY) * 3.2;
        d = Math.max(d, 0.55 + leaf * 1.8);
        if (ny > canopyY && ny < ground + 0.05) d = Math.max(d, 0.55 + (trunk - 0.74) * 3);
        d -= ef * ef * 1.1;
        if (y < 70) d -= (70 - y) / 70;
        return (d - 0.55) * 250;
      };
    },
    // long smooth sand dunes over buried rock caves, with a few mesas poking out
    dunes(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const ground = 0.9 - fbm(x / 520, 1.5, s + 7, 2) * 0.34 - fbm(x / 150, 4.5, s + 9, 2) * 0.1;
      const mesa = fbm(x / 90, 3.3, s + 99, 2);
      return (y) => {
        const ny = y / h;
        let d = (ny - ground) * h;
        if (ny > ground + 0.06) d -= Math.max(0, fbm(x / 120, y / 60, s + 4242, 3) - 0.6) * 500;
        if (ny > ground - 0.22 && ny < ground + 0.02) d = Math.max(d, Math.min((mesa - 0.72) * 400, (ny - (ground - 0.22)) * h));
        d -= ef * ef * 220;
        return d;
      };
    },
    // rows of floating islands over a long drop
    sky(x, s, w, h) {
      const ef = edgeFalloff(x, w, 160);
      const shift = fbm(x / 400, 0.5, s + 3, 2) * 0.8;
      return (y) => {
        const ny = y / h;
        if (y < 70) return -40;
        const t = ny * 3.6 + shift;
        const band = Math.abs(t - Math.floor(t) - 0.45);
        let d = fbm(x / 150, y / 80, s, 5) + 0.2 - band * 0.9;
        d += (fbm(x / 260, y / 260, s + 77, 2) - 0.5) * 0.5;
        if (ny > 0.84) d -= (ny - 0.84) * 6;
        d -= ef * ef;
        return (d - 0.6) * 250;
      };
    },
  };

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // Separable box blur (two passes ~ a Gaussian) over the field, edges clamped.
  function smoothField(a, nw, nh, r, passes) {
    const t = new Float32Array(a.length), n = 2 * r + 1;
    for (let p = 0; p < passes; p++) {
      for (let j = 0; j < nh; j++) {
        const row = j * nw;
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += a[row + Math.min(nw - 1, Math.max(0, k))];
        for (let i = 0; i < nw; i++) {
          t[row + i] = sum / n;
          sum += a[row + Math.min(nw - 1, i + r + 1)] - a[row + Math.max(0, i - r)];
        }
      }
      for (let i = 0; i < nw; i++) {
        let sum = 0;
        for (let k = -r; k <= r; k++) sum += t[Math.min(nh - 1, Math.max(0, k)) * nw + i];
        for (let j = 0; j < nh; j++) {
          a[j * nw + i] = sum / n;
          sum += t[Math.min(nh - 1, j + r + 1) * nw + i] - t[Math.max(0, j - r) * nw + i];
        }
      }
    }
  }

  Terrain.prototype.generate = function () {
    const nw = this.nw, nh = this.nh, f = this.f, o = this.opts, H = this.h;
    const s = this.seed % 1000003;
    const gen = GEN[STYLES[this.style].key];
    // raw signed distances from the style's generator (px, positive = solid)
    const D = new Float32Array(nw * nh);
    for (let i = 0; i < nw; i++) {
      const col = gen(i * CELL, s, this.w, H);
      for (let j = 0; j < nh; j++) D[j * nw + i] = col(j * CELL);
    }
    let landShift = o.land * 22; // px of extra (or less) land around every surface
    if (o.cover > 0) {
      // aim for a share of the playfield (above the water) covered by land: find the shift that gives it
      const rows = Math.min(nh, Math.floor((o.water ? H - 75 : H) / CELL)), want = o.cover / 100;
      const frac = (sh) => { let n = 0, t = 0; for (let j = 0; j < rows; j += 2) for (let i = 0; i < nw; i += 2) { t++; if (D[j * nw + i] + sh > 0) n++; } return n / t; };
      let lo = -400, hi = 400;
      for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (frac(mid) < want) lo = mid; else hi = mid; }
      landShift = (lo + hi) / 2;
    }
    this.roofTopY = new Float32Array(nw); // per column: the roof's top and bottom (0 = no roof there)
    this.roofBotY = new Float32Array(nw);
    for (let i = 0; i < nw; i++) {
      const x = i * CELL;
      // an uneven, destructible roof over the whole map: crystals and crates land on it. Its top rolls in
      // big swells and smaller bumps, with crags poking up; underneath it hangs down in stalactites; it
      // thins out and opens up in a few places (gaps to fly through, where sky crystals fall on through)
      const swell = fbm(x / 420, 2.1, s + 111, 3), bump = fbm(x / 120, 3.3, s + 313, 3);
      const crag = Math.max(0, fbm(x / 48, 9.9, s + 515, 2) - 0.58);
      const rawTop = 14 + Math.max(0, swell - 0.3) * 330 + bump * 55 - crag * 260;
      const roofTop = rawTop >= 20 ? rawTop : 8 + 12 * Math.exp((rawTop - 20) / 12); // eases toward y=8, never clipped flat
      const open = fbm(x / 170, 4.4, s + 1213, 2), keep = clamp01((0.76 - open) / 0.07); // 0 in the gaps
      const thick = (7 + o.roof * 17 + fbm(x / 70, 5.5, s + 717, 3) * 30 + crag * 90) * keep;
      const roofBot = roofTop + thick + Math.max(0, fbm(x / 34, 7.7, s + 919, 2) - 0.56) * 260 * keep; // + stalactites
      const hasRoof = o.roof && thick > 3;
      this.roofTopY[i] = hasRoof ? roofTop : 0; this.roofBotY[i] = hasRoof ? roofBot : 0;
      const edge = edgeFalloff(x, this.w, 60);
      // land reaching the top of the map ends in a ragged skyline, not a straight cut at y=0
      const skyline = 6 + fbm(x / 95, 6.1, s + 1415, 3) * 70 + Math.max(0, fbm(x / 30, 2.7, s + 1617, 2) - 0.55) * 120;
      // keep a band around the surface so the blur rounds shapes instead of just shifting them
      for (let j = 0; j < nh; j++) {
        const y = j * CELL;
        let d = Math.min(D[j * nw + i] + landShift, y - skyline);
        if (hasRoof && edge < 0.99) d = Math.max(d, Math.min(y - roofTop, roofBot - y));
        if (!o.water) d = Math.max(d, y - (H - 34)); // solid floor instead of water
        const v = 0.5 + d / (2 * CELL);
        f[j * nw + i] = v < -1 ? -1 : v > 2 ? 2 : v;
      }
    }
    // smooth the land: rounds off small bumps, spikes and slivers while keeping the big shapes
    smoothField(f, nw, nh, 2, 2);
    for (let k = 0; k < f.length; k++) f[k] = clamp01(f[k]);
    this.addMaterials(s);
    this.addMovers(s);
    this.addGadgets();
    if (this.opts.mirror) this.mirror();
  };

  // Jump pads (a steel plate on flat ground that throws you high up) and portal pairs (step into one,
  // come out of the other with your speed). Seeded, so server and clients agree.
  Terrain.prototype.addGadgets = function () {
    const rnd = mulberry32((this.seed ^ 0x9ad5) >>> 0), o = this.opts;
    const half = o.mirror ? 2 : 1; // mirrored maps: place on the left half, mirror() copies them over
    const nPads = Math.max(0, Math.round((o.pads * 4) / half)), nPortals = Math.max(0, Math.min(3, Math.ceil(Math.round(o.portals) / half)));
    const xMax = o.mirror ? this.w / 2 - 40 : this.w - 120, minPortal = o.mirror ? 560 : 900;
    const open = (x, y, r) => { for (let a = 0; a < 8; a++) { const ang = a * 0.785; if (this.value(x + Math.cos(ang) * r, y + Math.sin(ang) * r) >= 0.5) return false; } return this.value(x, y) < 0.5; };
    const nearMover = (x, y, d) => this.movers.some((m) => Math.hypot(m.cx - x, m.cy - y) < d + 80);
    for (let tries = 0; tries < 300 && this.pads.length < nPads; tries++) {
      const x = 120 + rnd() * (xMax - 120);
      // a random floor in this column (not the roof's top)
      const floors = [];
      for (let y = this.underRoof(x, 60), s; (s = this.surfaceBelow(x, y)) !== null; y = s + 24) floors.push(s);
      if (!floors.length) continue;
      const y = floors[(rnd() * floors.length) | 0];
      if (y < 140 || Math.abs((this.surfaceBelow(x - 12, y - 30) ?? -99) - y) > 6 || Math.abs((this.surfaceBelow(x + 12, y - 30) ?? -99) - y) > 6) continue; // flat ground only
      let clear = true; // room to fly up
      for (let k = 12; k < 170 && clear; k += 8) if (this.value(x, y - k) >= 0.5) clear = false;
      if (!clear || nearMover(x, y, 40) || this.pads.some((p) => Math.hypot(p.x - x, p.y - y) < 260)) continue;
      this.stamp(sdBox(13, 4), x, y + 1, 0, 2);
      this.pads.push({ x, y: y - 3 });
    }
    for (let tries = 0; tries < 600 && this.portals.length < nPortals; tries++) {
      const pick = () => { const x = 140 + rnd() * (xMax - 140), y = 150 + rnd() * 760; return open(x, y, 30) && !nearMover(x, y, 60) ? [x, y] : null; };
      const a = pick(), b = pick();
      if (!a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) < minPortal) continue;
      if (this.portals.some((p) => Math.min(Math.hypot(p.ax - a[0], p.ay - a[1]), Math.hypot(p.bx - a[0], p.by - a[1]), Math.hypot(p.ax - b[0], p.ay - b[1]), Math.hypot(p.bx - b[0], p.by - b[1])) < 220)) continue;
      this.portals.push({ ax: a[0], ay: a[1], bx: b[0], by: b[1] });
    }
  };
  // Capture the flag: make the map a mirror image, so neither team's side is better. The right half of
  // the land (with its materials, roof, buildings and boulders) becomes a copy of the left half, and the
  // platforms, jump pads and portals (only placed on the left) get mirrored twins.
  Terrain.prototype.mirror = function () {
    const nw = this.nw, nh = this.nh, W = (nw - 1) * CELL;
    for (let j = 0; j < nh; j++) for (let i = Math.ceil(nw / 2); i < nw; i++) {
      this.f[j * nw + i] = this.f[j * nw + (nw - 1 - i)];
      this.mat[j * nw + i] = this.mat[j * nw + (nw - 1 - i)];
    }
    for (const a of [this.roofTopY, this.roofBotY]) if (a) for (let i = Math.ceil(nw / 2); i < nw; i++) a[i] = a[nw - 1 - i];
    const mx = (x) => W - x;
    for (const m of this.movers.slice()) {
      const c = Object.assign({}, m, { cx: mx(m.cx), parts: m.parts.map(([dx, dy, w, h]) => [-dx, dy, w, h]) });
      if (m.type === 'swing') { c.px = mx(m.px); c.amp = -m.amp; } else { c.x0 = mx(m.x0); c.x1 = mx(m.x1); }
      this.movers.push(c);
    }
    for (const p of this.pads.slice()) this.pads.push({ x: mx(p.x), y: p.y });
    for (const p of this.portals.slice()) this.portals.push({ ax: mx(p.ax), ay: p.ay, bx: mx(p.bx), by: p.by });
    this.setTime(0);
  };
  // The portal end (x, y) touches, as [fromX, fromY, toX, toY], or null.
  Terrain.prototype.portalAt = function (x, y, r) {
    for (const p of this.portals) {
      if (Math.hypot(x - p.ax, y - p.ay) < r) return [p.ax, p.ay, p.bx, p.by];
      if (Math.hypot(x - p.bx, y - p.by) < r) return [p.bx, p.by, p.ax, p.ay];
    }
    return null;
  };

  // Stone veins (only partly destructible) and steel structures (indestructible): boulders, walls,
  // ramps and girders resting on the land. Without water the floor is steel so nobody digs out of the map.
  Terrain.prototype.addMaterials = function (s) {
    const nw = this.nw, nh = this.nh, f = this.f, mat = this.mat, o = this.opts;
    if (o.hard > 0) {
      const thr = Math.max(0.4, 0.76 - o.hard * 0.06);
      for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
        const k = j * nw + i;
        if (f[k] >= 0.35 && fbm(i / 26, j / 19, s + 2024, 3) > thr) mat[k] = 1;
      }
    }
    if (!o.water) for (let j = Math.floor((this.h - 26) / CELL); j < nh; j++) for (let i = 0; i < nw; i++) mat[j * nw + i] = 2;
    this.addBoulders();
    if (!o.hard) return;
    const rnd = mulberry32((this.seed ^ 0x5eed1e) >>> 0);
    this.addStructures(rnd, Math.round(o.hard * 3));
    const count = Math.round(o.hard * 4);
    for (let n = 0; n < count; n++) {
      const x = 160 + rnd() * (this.w - 320);
      const top = this.surfaceBelow(x, this.underRoof(x, 90));
      const kind = rnd();
      if (top === null) { // nothing to stand on here: a floating girder to rope from
        const y = 200 + rnd() * 500, len = 70 + rnd() * 80;
        this.stamp(sdBox(len / 2, 6), x, y, 0);
        continue;
      }
      if (kind < 0.3) { const r = 12 + rnd() * 14; this.stamp(sdCircle(r), x, top + r * 0.35, 0); }
      else if (kind < 0.55) { const hh = 26 + rnd() * 34; this.stamp(sdBox(6 + rnd() * 3, hh + 12), x, top - hh + 10, 0); }
      else if (kind < 0.85) { const len = 60 + rnd() * 50, a = (rnd() < 0.5 ? -1 : 1) * (0.28 + rnd() * 0.3); this.stamp(sdBox(len, 6), x, top - Math.abs(a) * len * 0.75 + 4, a); }
      else { const len = 40 + rnd() * 45; this.stamp(sdBox(len, 5), x, top - 70 - rnd() * 70, 0); }
    }
  };
  // Buildings out of bricks (stone, material 1) and steel (2), with hollow rooms, doors and firing slits:
  // bunkers, watchtowers, pillboxes, gated walls, floating platforms with cover, and brick stairs.
  Terrain.prototype.addStructures = function (rnd, count) {
    const o = this.opts, placed = [];
    const brick = (sd, x, y, a) => this.stamp(sd, x, y, a || 0, 1);
    const steel = (sd, x, y, a) => this.stamp(sd, x, y, a || 0, 2);
    const air = (sd, x, y, a) => this.stampAir(sd, x, y, a || 0);
    for (let n = 0, tries = 0; n < count && tries < count * 12; tries++) {
      const x = 180 + rnd() * (this.w - 360);
      if (placed.some((px) => Math.abs(px - x) < 190)) continue;
      if (o.mirror && Math.abs(x - this.w / 2) < 110) continue; // mirrored maps: nothing cut in half at the centre line
      const top = this.surfaceBelow(x, this.underRoof(x, 90));
      const kind = (rnd() * 6) | 0;
      if (top === null || kind === 4) { // floating platform: a steel deck with brick parapets and a little brick hut for cover
        const y = top === null ? 220 + rnd() * 420 : Math.max(160, top - 150 - rnd() * 120);
        if (this.value(x, y) >= 0.5 || this.value(x, y - 40) >= 0.5) continue;
        steel(sdBox(62, 4), x, y);
        brick(sdBox(4, 10), x - 58, y - 13); brick(sdBox(4, 10), x + 58, y - 13);
        brick(sdBox(15, 12), x, y - 15); air(sdBox(10, 7), x, y - 14);
        air(sdBox(16, 4), x, y - 12); // a slit straight through the hut
        steel(sdBox(18, 3), x, y - 29);
      } else if (top > (o.water ? C.WATER_Y : this.h) - 80) continue;
      else if (kind === 0) { // bunker: brick box sunk into the ground, steel roof and floor, a door and a slit
        const hw = 48 + rnd() * 14, hh = 26, cy = top - hh + 8, side = rnd() < 0.5 ? -1 : 1;
        brick(sdBox(hw, hh), x, cy);
        air(sdBox(hw - 8, hh - 8), x, cy - 1);
        steel(sdBox(hw + 6, 4), x, cy - hh - 1);
        steel(sdBox(hw - 8, 2.5), x, cy + hh - 9);
        air(sdBox(8, 10), x + side * (hw - 3), cy + hh - 21); // door
        air(sdBox(7, 2.5), x - side * (hw - 3), cy - 6); // firing slit
      } else if (kind === 1) { // watchtower: steel legs, a brick cabin with windows and a steel roof
        const H = 90 + rnd() * 50, py = top - H;
        steel(sdBox(3, H / 2 + 4), x - 24, top - H / 2); steel(sdBox(3, H / 2 + 4), x + 24, top - H / 2);
        steel(sdBox(36, 4), x, py);
        brick(sdBox(32, 18), x, py - 21); air(sdBox(26, 13), x, py - 21);
        air(sdBox(8, 5), x - 30, py - 22); air(sdBox(8, 5), x + 30, py - 22); // windows
        steel(sdBox(38, 3), x, py - 41);
        steel(sdBox(18, 2.5), x, py + H * 0.5, 0.0); // cross beam between the legs
      } else if (kind === 2) { // pillbox: brick dome on a steel base with a wide slit
        const r = 32 + rnd() * 6, side = rnd() < 0.5 ? -1 : 1;
        brick(sdCircle(r), x, top + 4);
        air(sdCircle(r - 9), x, top - 6);
        steel(sdBox(r + 4, 4), x, top + 6);
        air(sdBox(9, 3.5), x + side * (r - 5), top - 14, side * 0.25);
        air(sdBox(9, 3.5), x - side * (r - 5), top - 14, -side * 0.25);
      } else if (kind === 3) { // gated wall: tall brick wall, steel cap with crenellations, a gate at the bottom
        const H = 70 + rnd() * 40;
        brick(sdBox(11, H / 2), x, top - H / 2 + 6);
        steel(sdBox(16, 4), x, top - H + 4);
        for (const dx of [-12, 0, 12]) brick(sdBox(3.5, 5), x + dx, top - H - 4);
        air(sdBox(14, 11), x, top - 9); // gate
        steel(sdBox(14, 3), x, top - 22);
      } else { // brick stairs up to a steel landing
        const dir = rnd() < 0.5 ? -1 : 1, steps = 4 + ((rnd() * 3) | 0);
        for (let k = 0; k < steps; k++) brick(sdBox(10, (k + 1) * 6.5), x + dir * k * 20, top - (k + 1) * 6.5 + 6);
        steel(sdBox(16, 3.5), x + dir * steps * 20, top - steps * 13 + 4);
      }
      placed.push(x);
      n++;
    }
  };
  // Cut a solid shape out (for the rooms and openings of buildings).
  Terrain.prototype.stampAir = function (sd, cx, cy, a) {
    const nw = this.nw, f = this.f;
    const ca = a ? Math.cos(a) : 1, sa = a ? Math.sin(a) : 0, reach = 80;
    const i0 = Math.max(0, Math.floor((cx - reach) / CELL)), i1 = Math.min(nw - 1, Math.ceil((cx + reach) / CELL));
    const j0 = Math.max(0, Math.floor((cy - reach) / CELL)), j1 = Math.min(this.nh - 1, Math.ceil((cy + reach) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - cx, dy = j * CELL - cy;
      const d = sd(dx * ca + dy * sa, -dx * sa + dy * ca);
      if (d > CELL * 2) continue;
      const v = clamp01(0.5 + d / (2 * CELL)), k = j * nw + i;
      if (v < f[k]) f[k] = v;
    }
  };

  // Boulders: lumpy rock (material 3) that explosions only chip. Half-buried on the surface (sometimes in
  // little piles) and a few embedded underground.
  Terrain.prototype.addBoulders = function () {
    const o = this.opts;
    if (!(o.rocks > 0)) return;
    const rnd = mulberry32((this.seed ^ 0xb01d3) >>> 0);
    const count = Math.round(o.rocks * 8);
    for (let n = 0; n < count; n++) {
      const x = 120 + rnd() * (this.w - 240);
      const top = this.surfaceBelow(x, this.underRoof(x, 90));
      if (top === null) continue;
      const r = 13 + rnd() * 20;
      this.stamp(sdRock(r, rnd), x, top + r * (0.15 + rnd() * 0.3), rnd() * 6.28, 3);
      if (rnd() < 0.35) { // a smaller one leaning on it
        const r2 = r * (0.45 + rnd() * 0.3), side = rnd() < 0.5 ? -1 : 1;
        this.stamp(sdRock(r2, rnd), x + side * (r + r2 * 0.5), top + r2 * 0.4, rnd() * 6.28, 3);
      }
    }
    const buried = Math.round(o.rocks * 5);
    for (let n = 0, tries = 0; n < buried && tries < 200; tries++) {
      const x = 100 + rnd() * (this.w - 200), y = 300 + rnd() * (Math.min(C.WATER_Y, this.h) - 380);
      if (this.value(x, y) < 0.9) continue;
      this.stamp(sdRock(10 + rnd() * 14, rnd), x, y, rnd() * 6.28, 3);
      n++;
    }
  };
  // lumpy circle: radius wobbles with two harmonics, so no two boulders look alike
  const sdRock = (r, rnd) => {
    const p1 = rnd() * 6.28, p2 = rnd() * 6.28, a1 = 0.1 + rnd() * 0.1, a2 = 0.05 + rnd() * 0.06;
    return (x, y) => {
      const t = Math.atan2(y, x);
      return Math.sqrt(x * x + y * y) - r * (1 + a1 * Math.sin(3 * t + p1) + a2 * Math.sin(5 * t + p2));
    };
  };
  const sdCircle = (r) => (x, y) => Math.sqrt(x * x + y * y) - r;
  const sdBox = (hx, hy) => (x, y) => {
    const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy;
    const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0;
    return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0);
  };
  // Add a solid shape (signed distance function, rotated by `a` rad) centred at cx,cy, of material m (steel by default).
  Terrain.prototype.stamp = function (sd, cx, cy, a, m = 2) {
    const nw = this.nw, f = this.f, mat = this.mat;
    const ca = a ? Math.cos(a) : 1, sa = a ? Math.sin(a) : 0;
    const reach = 130;
    const i0 = Math.max(0, Math.floor((cx - reach) / CELL)), i1 = Math.min(nw - 1, Math.ceil((cx + reach) / CELL));
    const j0 = Math.max(0, Math.floor((cy - reach) / CELL)), j1 = Math.min(this.nh - 1, Math.ceil((cy + reach) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i * CELL - cx, dy = j * CELL - cy;
      const d = sd(dx * ca + dy * sa, -dx * sa + dy * ca);
      if (d > CELL * 2) continue;
      const v = clamp01(0.5 - d / (2 * CELL)), k = j * nw + i;
      if (v > f[k]) f[k] = v;
      if (d <= 0.5 && mat[k] !== 2) { mat[k] = m; if (f[k] < 0.75) f[k] = 0.75; }
    }
  };
  // y of the first floor (solid with air above) below y0 in column x, or null.
  // Where to start looking down for ground at x so the roof (if any) is skipped: just under it, or `def`.
  Terrain.prototype.underRoof = function (x, def) {
    const i = Math.max(0, Math.min(this.nw - 1, Math.round(x / CELL)));
    return this.roofBotY && this.roofBotY[i] ? Math.max(def, this.roofBotY[i] + 10) : def;
  };
  Terrain.prototype.surfaceBelow = function (x, y0) {
    let air = false;
    for (let y = y0; y < Math.min(C.WATER_Y, this.h) - 20; y += 4) {
      const sol = this.value(x, y) >= 0.5;
      if (!sol) air = true;
      else if (air) return y;
    }
    return null;
  };

  // ---- moving platforms (steel, indestructible): lifts, sliders and swings hanging on ropes.
  // Each runs along its path by a phase angle `a`; when the next step would push it into the terrain it
  // turns back (dir flips). The server steps them and sends a/dir in snapshots; clients predict between.
  Terrain.prototype.addMovers = function (s) {
    const n = Math.max(0, Math.round(this.opts.movers * 4 / (this.opts.mirror ? 2 : 1)));
    if (!n) return;
    const xMax = this.opts.mirror ? this.w / 2 - 120 : this.w - 220; // mirrored maps: the left half, copied over later
    const rnd = mulberry32((this.seed ^ 0xa11ce) >>> 0);
    const free = (x, y, r) => { for (let a = 0; a < 8; a++) { const ang = a * 0.785; if (this.value(x + Math.cos(ang) * r, y + Math.sin(ang) * r) >= 0.5) return false; } return this.value(x, y) < 0.5; };
    for (let tries = 0; tries < 400 && this.movers.length < n; tries++) {
      const x = 220 + rnd() * (xMax - 220), y = 230 + rnd() * 650, kind = this.movers.length % 4;
      if (!free(x, y, kind === 3 ? 72 : 46)) continue;
      if (this.movers.some((m) => Math.hypot(m.cx - x, m.cy - y) < 260)) continue;
      const per = 3.5 + rnd() * 3, ph = rnd() * 6.283;
      if (kind === 0) { // swing: platform hanging on two ropes from the ceiling (or the sky)
        let py = y - 40;
        while (py > 0 && this.value(x, py) < 0.5) py -= 4;
        const len = Math.min(330, y - py);
        if (len < 110) continue;
        this.movers.push({ type: 'swing', cx: x, cy: y, px: x, py: y - len, len, amp: 0.35 + rnd() * 0.35, per, ph, w: 30, h: 5 });
      } else if (kind === 1) { // lift: up and down through open air
        let y1 = y; while (y1 < y + 260 && free(x, y1 + 30, 30)) y1 += 6;
        let y0 = y; while (y0 > y - 260 && free(x, y0 - 30, 30)) y0 -= 6;
        if (y1 - y0 < 120) continue;
        this.movers.push({ type: 'lift', cx: x, cy: y, x0: x, y0: y0 + 10, x1: x, y1: y1 - 10, per, ph, w: 30, h: 5 });
      } else if (kind === 2) { // slider: back and forth sideways
        let x1 = x; while (x1 < x + 300 && x1 < xMax && free(x1 + 40, y, 30)) x1 += 6;
        let x0 = x; while (x0 > x - 300 && free(x0 - 40, y, 30)) x0 -= 6;
        if (x1 - x0 < 140) continue;
        this.movers.push({ type: 'slide', cx: x, cy: y, x0, y0: y, x1, y1: y, per, ph, w: 32, h: 5 });
      } else { // moving bunker: a steel box with a roof and low doors on both sides, sliding (or lifting)
        let x1 = x; while (x1 < x + 340 && x1 < xMax && free(x1 + 60, y, 34)) x1 += 6;
        let x0 = x; while (x0 > x - 340 && free(x0 - 60, y, 34)) x0 -= 6;
        const parts = [[0, 18, 46, 4], [0, -20, 50, 4], [-44, -10, 3, 7], [44, -10, 3, 7]];
        if (x1 - x0 >= 160) { this.movers.push({ type: 'slide', bunker: true, cx: x, cy: y, x0, y0: y, x1, y1: y, per: per * 1.6, ph, w: 50, h: 24, parts }); continue; }
        let y1 = y; while (y1 < y + 260 && free(x, y1 + 40, 56)) y1 += 6;
        let y0 = y; while (y0 > y - 260 && free(x, y0 - 40, 56)) y0 -= 6;
        if (y1 - y0 >= 120) this.movers.push({ type: 'lift', bunker: true, cx: x, cy: y, x0: x, y0: y0 + 10, x1: x, y1: y1 - 10, per: per * 1.6, ph, w: 50, h: 24, parts });
      }
    }
    for (const m of this.movers) { m.x = m.cx; m.y = m.cy; m.vx = 0; m.vy = 0; if (!m.parts) m.parts = [[0, 0, m.w, m.h]]; }
    this.setTime(0);
  };
  const TAU2 = Math.PI * 2;
  function moverPos(m, a) {
    if (m.type === 'swing') { const th = m.amp * Math.sin(a); return [m.px + Math.sin(th) * m.len, m.py + Math.cos(th) * m.len]; }
    const k = (1 - Math.cos(a)) / 2;
    return [m.x0 + (m.x1 - m.x0) * k, m.y0 + (m.y1 - m.y0) * k];
  }
  // Put every platform at its starting point of the path for map time t (no collisions).
  Terrain.prototype.setTime = function (t) {
    for (const m of this.movers) {
      m.a = (((TAU2 / m.per) * t + m.ph) % TAU2 + TAU2) % TAU2; m.dir = 1;
      [m.x, m.y] = moverPos(m, m.a); m.vx = 0; m.vy = 0;
    }
  };
  // Would a platform at x,y overlap the terrain (other platforms don't count)?
  Terrain.prototype.moverBlocked = function (m, x, y) {
    for (let i = -3; i <= 3; i++) {
      const px = x + (m.w * i) / 3;
      if (this.value(px, y - m.h) >= 0.5 || this.value(px, y + m.h) >= 0.5) return true;
    }
    for (let j = -2; j <= 2; j++) if (this.value(x - m.w, y + (m.h * j) / 2) >= 0.5 || this.value(x + m.w, y + (m.h * j) / 2) >= 0.5) return true;
    return false;
  };
  // Advance the platforms; one that would run into the terrain stops and turns back.
  // Returns the indices of platforms that bumped this step.
  Terrain.prototype.stepMovers = function (dt) {
    let bumped = null;
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i];
      if (m.corr) { const c = m.corr * Math.min(1, dt * 6); m.a += c; m.corr -= c; } // client: ease toward the server
      const step = (TAU2 / m.per) * dt, na = m.a + m.dir * step;
      const [nx, ny] = moverPos(m, na);
      if (this.moverBlocked(m, nx, ny) && !this.moverBlocked(m, m.x, m.y)) {
        const [bx, by] = moverPos(m, m.a - m.dir * step);
        if (!this.moverBlocked(m, bx, by)) { // wedged both ways: push on through instead of jittering
          m.dir = -m.dir; m.vx = 0; m.vy = 0;
          if (!(m.bumpT > 0)) { (bumped || (bumped = [])).push(i); m.bumpT = 0.5; }
          continue;
        }
      }
      if (m.bumpT > 0) m.bumpT -= dt;
      m.a = ((na % TAU2) + TAU2) % TAU2;
      m.vx = dt > 0 ? (nx - m.x) / dt : 0; m.vy = dt > 0 ? (ny - m.y) / dt : 0;
      m.x = nx; m.y = ny;
    }
    return bumped;
  };
  // Client: take the server's phase/direction for each platform ([[a, dir], ...]).
  Terrain.prototype.syncMovers = function (mv) {
    for (let i = 0; i < this.movers.length && i < mv.length; i++) {
      const m = this.movers[i], sa = mv[i][0];
      m.dir = mv[i][1] < 0 ? -1 : 1;
      let d = sa - m.a; d -= Math.round(d / TAU2) * TAU2;
      if (Math.abs(d) > 0.6) { m.a = sa; m.corr = 0; [m.x, m.y] = moverPos(m, sa); } else m.corr = d;
    }
  };
  // Index of the moving platform at (x, y) (within pad px), or -1.
  // Platforms are made of boxes (`parts`: [dx, dy, halfW, halfH] from the centre); a bunker has several.
  Terrain.prototype.moverAt = function (x, y, pad) {
    return this.moverPartAt(x, y, pad) ? this.lastMover : -1;
  };
  // The box of a moving platform at (x, y) as [cx, cy, halfW, halfH] in world space, or null.
  Terrain.prototype.moverPartAt = function (x, y, pad) {
    pad = pad || 0;
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i];
      if (Math.abs(x - m.x) > m.w + pad || Math.abs(y - m.y) > m.h + pad) continue;
      for (const p of m.parts) {
        const cx = m.x + p[0], cy = m.y + p[1];
        if (Math.abs(x - cx) <= p[2] + pad && Math.abs(y - cy) <= p[3] + pad) { this.lastMover = i; return [cx, cy, p[2], p[3]]; }
      }
    }
    return null;
  };


  // Field value at grid node (outside the map: empty, except below the bottom which is solid).
  Terrain.prototype.node = function (i, j) {
    if (i < 0 || i >= this.nw || j < 0) return 0;
    if (j >= this.nh) return 1;
    return this.f[j * this.nw + i];
  };

  // Bilinearly interpolated field value.
  Terrain.prototype.value = function (x, y) {
    const fx = x / CELL, fy = y / CELL;
    const i = Math.floor(fx), j = Math.floor(fy);
    const tx = fx - i, ty = fy - j;
    const nw = this.nw;
    let a, b, c, d;
    if (i >= 0 && j >= 0 && i + 1 < nw && j + 1 < this.nh) {
      const k = j * nw + i, f = this.f;
      a = f[k]; b = f[k + 1]; c = f[k + nw]; d = f[k + nw + 1];
    } else {
      a = this.node(i, j); b = this.node(i + 1, j); c = this.node(i, j + 1); d = this.node(i + 1, j + 1);
    }
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };

  Terrain.prototype.solid = function (x, y) {
    if (this.movers.length && this.moverAt(x, y) >= 0) return true;
    if (x < 0 || x >= this.w || y < 0) return false;
    if (y >= this.h) return true;
    return this.value(x, y) >= 0.5;
  };
  // Material at a point: 0 soil, 1 stone, 2 steel (moving platforms count as steel).
  Terrain.prototype.matAt = function (x, y) {
    if (this.movers.length && this.moverAt(x, y, 1) >= 0) return 2;
    const i = Math.round(x / CELL), j = Math.round(y / CELL);
    if (i < 0 || j < 0 || i >= this.nw || j >= this.nh) return 0;
    return this.mat[j * this.nw + i];
  };

  // Cut a round hole. Returns the affected rect [x0, y0, x1, y1] in px.
  // Add a round blob of soil (mud bomb). Returns the affected rect [x0, y0, x1, y1] in px.
  Terrain.prototype.fill = function (cx, cy, r) {
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
    const reach = r + 2 * CELL, nw = this.nw, f = this.f, mat = this.mat;
    const i0 = Math.max(0, Math.floor((cx - reach) / CELL)), i1 = Math.min(nw - 1, Math.ceil((cx + reach) / CELL));
    const j0 = Math.max(0, Math.floor((cy - reach) / CELL)), j1 = Math.min(this.nh - 1, Math.ceil((cy + reach) / CELL));
    for (let j = j0; j <= j1; j++) {
      const dy = j * CELL - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i * CELL - cx, k = j * nw + i;
        let v = 0.5 - (Math.sqrt(dx * dx + dy * dy) - r) / (2 * CELL);
        if (v > 1) v = 1;
        if (v > f[k]) { if (f[k] < 0.5 && v >= 0.5 && mat[k] !== 2) mat[k] = 0; f[k] = v; }
      }
    }
    return [i0 * CELL, j0 * CELL, i1 * CELL, j1 * CELL];
  };

  Terrain.prototype.carve = function (cx, cy, r) {
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
    const reach = r + 2 * CELL, nw = this.nw, f = this.f;
    const i0 = Math.max(0, Math.floor((cx - reach) / CELL)), i1 = Math.min(nw - 1, Math.ceil((cx + reach) / CELL));
    const j0 = Math.max(0, Math.floor((cy - reach) / CELL)), j1 = Math.min(this.nh - 1, Math.ceil((cy + reach) / CELL));
    for (let j = j0; j <= j1; j++) {
      const dy = j * CELL - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i * CELL - cx;
        const k = j * nw + i, m = this.mat[k];
        if (m === 2) continue; // steel
        const v = 0.5 + (Math.sqrt(dx * dx + dy * dy) - (m === 1 ? r * 0.5 : m === 3 ? r * 0.15 : r)) / (2 * CELL); // stone resists, rock barely chips
        if (v < f[k]) f[k] = v < 0 ? 0 : v;
      }
    }
    return [i0 * CELL, j0 * CELL, i1 * CELL, j1 * CELL];
  };

  // ---- marching squares
  // corners: tl=8, tr=4, br=2, bl=1. edges: 0=top(tl-tr) 1=right(tr-br) 2=bottom(bl-br) 3=left(tl-bl)
  const CASE_EDGES = [
    null, [3, 2], [2, 1], [3, 1], [0, 1], null, [0, 2], [0, 3],
    [0, 3], [0, 2], null, [0, 1], [3, 1], [2, 1], [3, 2], null,
  ];
  const SHARED_CORNER = { '0,1': 1, '1,2': 2, '2,3': 3, '0,3': 0 }; // edge pair -> corner index (tl,tr,br,bl)
  const CORNER_BIT = [8, 4, 2, 1];

  // Writes this cell's contour segments into out as x1,y1,x2,y2 (oriented so solid is on the
  // right-hand side, y pointing down). Returns the number of segments (0..2).
  Terrain.prototype.cellSegs = function (i, j, out) {
    let a, b, c, d;
    const nw = this.nw;
    if (i >= 0 && j >= 0 && i + 1 < nw && j + 1 < this.nh) {
      const k = j * nw + i, f = this.f;
      a = f[k]; b = f[k + 1]; c = f[k + nw + 1]; d = f[k + nw];
    } else {
      a = this.node(i, j); b = this.node(i + 1, j); c = this.node(i + 1, j + 1); d = this.node(i, j + 1);
    }
    const cs = (a >= 0.5 ? 8 : 0) | (b >= 0.5 ? 4 : 0) | (c >= 0.5 ? 2 : 0) | (d >= 0.5 ? 1 : 0);
    if (cs === 0 || cs === 15) return 0;
    const x0 = i * CELL, y0 = j * CELL;
    let pairs;
    if (cs === 5 || cs === 10) {
      const center = (a + b + c + d) / 4 >= 0.5;
      // 5: tr+bl solid, 10: tl+br solid
      pairs = (cs === 5) === center ? [[0, 3], [2, 1]] : [[0, 1], [3, 2]];
    } else pairs = [CASE_EDGES[cs]];
    let n = 0;
    for (const [e1, e2] of pairs) {
      let px1, py1, px2, py2;
      for (let q = 0; q < 2; q++) {
        const e = q ? e2 : e1;
        let px, py;
        if (e === 0) { px = x0 + CELL * ((0.5 - a) / (b - a)); py = y0; }
        else if (e === 1) { px = x0 + CELL; py = y0 + CELL * ((0.5 - b) / (c - b)); }
        else if (e === 2) { px = x0 + CELL * ((0.5 - d) / (c - d)); py = y0 + CELL; }
        else { px = x0; py = y0 + CELL * ((0.5 - a) / (d - a)); }
        if (q) { px2 = px; py2 = py; } else { px1 = px; py1 = py; }
      }
      // orient: pick a reference corner and make sure solid ends up on the right
      const key = e1 < e2 ? e1 + ',' + e2 : e2 + ',' + e1;
      const ci = key in SHARED_CORNER ? SHARED_CORNER[key] : 0;
      const cx = x0 + (ci === 1 || ci === 2 ? CELL : 0), cy = y0 + (ci >= 2 ? CELL : 0);
      const cornerSolid = (cs & CORNER_BIT[ci]) !== 0;
      const cross = (px2 - px1) * (cy - py1) - (py2 - py1) * (cx - px1);
      if ((cross > 0) !== cornerSolid) { let t = px1; px1 = px2; px2 = t; t = py1; py1 = py2; py2 = t; }
      out[n * 4] = px1; out[n * 4 + 1] = py1; out[n * 4 + 2] = px2; out[n * 4 + 3] = py2;
      n++;
    }
    return n;
  };

  // Solid polygons of a cell (for rendering), clockwise on screen. Returns an array of point arrays.
  Terrain.prototype.cellPolys = function (i, j) {
    const a = this.node(i, j), b = this.node(i + 1, j), c = this.node(i + 1, j + 1), d = this.node(i, j + 1);
    const v = [a, b, c, d];
    const x0 = i * CELL, y0 = j * CELL;
    const P = [[x0, y0], [x0 + CELL, y0], [x0 + CELL, y0 + CELL], [x0, y0 + CELL]];
    const cut = (k) => { // crossing on the edge from corner k to corner k+1
      const k2 = (k + 1) & 3, t = (0.5 - v[k]) / (v[k2] - v[k]);
      return [P[k][0] + (P[k2][0] - P[k][0]) * t, P[k][1] + (P[k2][1] - P[k][1]) * t];
    };
    const sol = v.map((x) => x >= 0.5);
    const saddle = sol[0] === sol[2] && sol[1] === sol[3] && sol[0] !== sol[1];
    if (saddle && (a + b + c + d) / 4 < 0.5) {
      const polys = [];
      for (let k = 0; k < 4; k++) if (sol[k]) polys.push([cut((k + 3) & 3), P[k], cut(k)]);
      return polys;
    }
    const poly = [];
    for (let k = 0; k < 4; k++) {
      if (sol[k]) poly.push(P[k]);
      if (sol[k] !== sol[(k + 1) & 3]) poly.push(cut(k));
    }
    return poly.length >= 3 ? [poly] : [];
  };

  // Surface normal (pointing out of the terrain) from the field gradient.
  Terrain.prototype.normalAt = function (x, y) {
    if (this.movers.length) {
      const p = this.moverPartAt(x, y, 3);
      if (p) { const qx = (x - p[0]) / p[2], qy = (y - p[1]) / p[3]; return Math.abs(qx) * p[2] - p[2] > Math.abs(qy) * p[3] - p[3] ? { x: Math.sign(qx) || 1, y: 0 } : { x: 0, y: Math.sign(qy) || -1 }; }
    }
    for (let h = 1.5; h <= 12; h *= 2) {
      const gx = this.value(x + h, y) - this.value(x - h, y);
      const gy = this.value(x, y + h) - this.value(x, y - h);
      const l = Math.hypot(gx, gy);
      if (l > 1e-6) return { x: -gx / l, y: -gy / l };
    }
    return { x: 0, y: -1 };
  };

  const SEGS = new Float64Array(8);
  // Deepest contact between a circle and the terrain outline:
  // { nx, ny, depth } with the normal pointing out of the terrain, or null if not touching.
  // Distance comes from the vector outline; inside/outside from the field (robust at corners).
  Terrain.prototype.contact = function (x, y, r) {
    const c = this.fieldContact(x, y, r);
    if (!this.movers.length) return c;
    let best = c;
    for (const m of this.movers) {
      if (Math.abs(x - m.x) > m.w + r || Math.abs(y - m.y) > m.h + r) continue;
      for (const p of m.parts) {
        const bx = m.x + p[0], by = m.y + p[1], bw = p[2], bh = p[3];
        const qx = Math.max(bx - bw, Math.min(bx + bw, x)), qy = Math.max(by - bh, Math.min(by + bh, y));
        const dx = x - qx, dy = y - qy, d = Math.sqrt(dx * dx + dy * dy);
        let mc = null;
        if (d > 1e-6) { if (d < r) mc = { nx: dx / d, ny: dy / d, depth: r - d }; }
        else { // centre inside the box: push out the nearest side
          const px = bw - Math.abs(x - bx), py = bh - Math.abs(y - by);
          mc = px < py ? { nx: Math.sign(x - bx) || 1, ny: 0, depth: px + r } : { nx: 0, ny: Math.sign(y - by) || -1, depth: py + r };
        }
        if (mc && (!best || mc.depth > best.depth)) best = mc;
      }
    }
    return best;
  };
  Terrain.prototype.fieldContact = function (x, y, r) {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((y - r) / CELL), j1 = Math.floor((y + r) / CELL);
    let best = Infinity, qx = 0, qy = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const n = this.cellSegs(i, j, SEGS);
        for (let s = 0; s < n; s++) {
          const x1 = SEGS[s * 4], y1 = SEGS[s * 4 + 1], dx = SEGS[s * 4 + 2] - x1, dy = SEGS[s * 4 + 3] - y1;
          const l2 = dx * dx + dy * dy;
          let t = l2 > 1e-12 ? ((x - x1) * dx + (y - y1) * dy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = x1 + dx * t, py = y1 + dy * t;
          const d2 = (x - px) * (x - px) + (y - py) * (y - py);
          if (d2 < best) { best = d2; qx = px; qy = py; }
        }
      }
    }
    const inside = this.value(x, y) >= 0.5 && x >= 0 && x < this.w && y >= 0;
    if (best === Infinity) {
      if (!inside) return null;
      const nn = this.normalAt(x, y); // buried deeper than r: climb out along the gradient
      return { nx: nn.x, ny: nn.y, depth: 2 };
    }
    const d = Math.sqrt(best);
    if (!inside && d >= r) return null;
    let nx, ny;
    if (d < 1) { const nn = this.normalAt(x, y); nx = nn.x; ny = nn.y; }
    else if (inside) { nx = (qx - x) / d; ny = (qy - y) / d; }
    else { nx = (x - qx) / d; ny = (y - qy) / d; }
    return { nx, ny, depth: inside ? r + d : r - d };
  };

  Terrain.prototype.circleHit = function (x, y, r) {
    const c = this.contact(x, y, r);
    return c !== null && c.depth > 0.05;
  };

  // March from (x0,y0) to (x1,y1). Returns first solid point and the last free
  // point before it, or null if the line is clear. `skip` px at the start are ignored.
  Terrain.prototype.raycast = function (x0, y0, x1, y1, skip, skipEnd) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    const step = 0.75;
    const ux = dx / len, uy = dy / len;
    let fx = x0, fy = y0;
    const end = len - (skipEnd || 0);
    for (let t = skip || 0; t <= end; t += step) {
      const px = x0 + ux * t, py = y0 + uy * t;
      if (this.solid(px, py)) return { x: px, y: py, fx: fx, fy: fy, t: t };
      fx = px; fy = py;
    }
    return null;
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- player physics (used by the client for its own player, and by the server for bots) ----------
  const R = C.PLAYER_R;

  function newBody(x, y) {
    return {
      x: x || 0, y: y || 0, vx: 0, vy: 0, grounded: false, jumpQueued: 0, jumpLock: 0, walkPhase: 0,
      rope: { state: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, anchors: [], len: 0 },
    };
  }

  // Ground contact: touching something below whose surface is walkable (not too steep).
  function groundContact(T, b) {
    const c = T.contact(b.x, b.y + 1.5, R);
    return c && c.ny < -0.5 ? c : null;
  }
  const onGround = (T, b) => !!groundContact(T, b);

  // Push the body out of the terrain along the contact normal and cancel velocity into the surface.
  function resolve(T, b, bounce) {
    let hit = null;
    for (let it = 0; it < 4; it++) {
      const c = T.contact(b.x, b.y, R);
      if (!c || c.depth <= 1e-3) break;
      hit = c;
      b.x += c.nx * c.depth;
      b.y += c.ny * c.depth;
      const vn = b.vx * c.nx + b.vy * c.ny;
      if (vn < 0) {
        const e = -vn > C.BOUNCE_MIN ? bounce : 0;
        b.vx -= (1 + e) * vn * c.nx;
        b.vy -= (1 + e) * vn * c.ny;
      }
    }
    return hit;
  }

  // Move by velocity in <=2px substeps, resolving contacts after each.
  function integrate(T, b, dt, bounce) {
    const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 2));
    const h = dt / steps;
    let hit = null;
    for (let i = 0; i < steps; i++) {
      b.x += b.vx * h;
      b.y += b.vy * h;
      const c = resolve(T, b, bounce);
      if (c) hit = c;
    }
    return hit;
  }

  // Positional move with collision (used by the rope constraint); does not add velocity.
  function moveBody(T, b, dx, dy) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
    const vx = b.vx, vy = b.vy;
    for (let i = 0; i < steps; i++) {
      b.x += dx / steps;
      b.y += dy / steps;
      resolve(T, b, 0);
    }
    b.vx = vx; b.vy = vy;
  }

  // While digging, the body creeps toward the aim point as the tunnel opens in front of it.
  // Centre of the next dig bite. Slightly raised, so a sideways tunnel keeps its floor at foot level
  // instead of sinking a few px with every bite.
  function digPoint(b, aim) {
    return { x: Math.round(b.x + Math.cos(aim) * (C.PLAYER_R + 3)), y: Math.round(b.y + Math.sin(aim) * (C.PLAYER_R + 3) - 3) };
  }
  // the character build's movement multipliers (see buildMods); 1 = normal
  const mod = (b, k) => (b.mods ? b.mods[k] : 1);
  const ropeMax = (b) => C.ROPE_MAX * mod(b, 'rope');
  function digMove(T, b, aim, dt) {
    const dx = Math.cos(aim), dy = Math.sin(aim);
    const step = C.DIG_SPEED * mod(b, 'dig') * dt;
    if (!T.circleHit(b.x + dx * (C.PLAYER_R + 3), b.y + dy * (C.PLAYER_R + 3), 15)) {
      // nothing ahead to dig into: no flying through open air, but on the ground shuffle forward/down
      if (T.circleHit(b.x, b.y, C.PLAYER_R + 2)) moveBody(T, b, dx * step, Math.max(0, dy) * step);
      return;
    }
    if (dy < -0.3) { // tunnelling upward: hold against gravity and don't get glued back to the floor
      if (b.vy > 0) b.vy = 0;
      b.digLift = 0.05;
    }
    moveBody(T, b, dx * step, dy * step);
  }

  function resetRope(b) {
    const r = b.rope;
    r.state = 0; r.anchors.length = 0; r.len = 0;
  }

  function fireRope(b, angle) {
    const r = b.rope;
    if (ropeMax(b) < 8) return; // a build without a rope
    r.state = 1;
    r.hx = b.x; r.hy = b.y;
    r.hvx = Math.cos(angle) * C.ROPE_SPEED;
    r.hvy = Math.sin(angle) * C.ROPE_SPEED;
  }

  // Advances a flying hook. Returns the anchor point if it attached this step.
  function updateHook(T, b, dt) {
    const r = b.rope;
    const steps = Math.ceil((C.ROPE_SPEED * dt) / 1.5);
    for (let i = 0; i < steps; i++) {
      const nx = r.hx + (r.hvx * dt) / steps, ny = r.hy + (r.hvy * dt) / steps;
      if (T.solid(nx, ny)) {
        const n = T.normalAt(nx, ny, 3);
        let ax = r.hx, ay = r.hy;
        for (let k = 0; k < 4 && T.solid(ax, ay); k++) { ax += n.x; ay += n.y; }
        r.state = 2;
        r.anchors.length = 0;
        const mi = T.movers.length ? T.moverAt(nx, ny, 3) : -1;
        // hooked onto a moving platform: the hook rides along with it
        r.anchors.push(mi >= 0 ? { x: ax, y: ay, s: 0, m: mi, ox: ax - T.movers[mi].x, oy: ay - T.movers[mi].y } : { x: ax, y: ay, s: 0 });
        r.len = Math.max(6, Math.min(ropeMax(b), Math.hypot(b.x - ax, b.y - ay)));
        return { x: ax, y: ay };
      }
      r.hx = nx; r.hy = ny;
      if (Math.hypot(r.hx - b.x, r.hy - b.y) > ropeMax(b) || r.hy > C.WATER_Y || r.hx < -50 || r.hx > C.MAP_W + 50 || r.hy < -400) {
        resetRope(b);
        return null;
      }
    }
    return null;
  }

  function ropeFixedLength(b) {
    const a = b.rope.anchors;
    let s = 0;
    for (let i = 1; i < a.length; i++) s += Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y);
    return s;
  }

  // Bend the rope around terrain corners (and unbend when swinging back).
  function ropeWrap(T, b, px, py) {
    const r = b.rope;
    for (let iter = 0; iter < 4; iter++) {
      const A = r.anchors[r.anchors.length - 1];
      if (!T.raycast(A.x, A.y, b.x, b.y, 2.5, 2)) break;
      let lo = 0, hi = 1;
      for (let k = 0; k < 12; k++) {
        const m = (lo + hi) / 2;
        if (T.raycast(A.x, A.y, px + (b.x - px) * m, py + (b.y - py) * m, 2.5, 2)) hi = m; else lo = m;
      }
      const mx = px + (b.x - px) * hi, my = py + (b.y - py) * hi;
      const h = T.raycast(A.x, A.y, mx, my, 2.5, 2);
      if (!h) break;
      const n = T.normalAt(h.x, h.y, 3);
      let ax = h.fx + n.x * 1.2, ay = h.fy + n.y * 1.2;
      for (let k = 0; k < 4 && T.solid(ax, ay); k++) { ax += n.x; ay += n.y; }
      const seg = Math.hypot(ax - A.x, ay - A.y);
      if (seg < 2.5 || r.anchors.length > 60) break;
      const cr = (ax - A.x) * (b.y - ay) - (ay - A.y) * (b.x - ax);
      // bent around a moving platform's corner: the bend point rides along with it
      const mi = T.movers.length ? T.moverAt(h.x, h.y, 3) : -1;
      r.anchors.push(mi >= 0
        ? { x: ax, y: ay, s: Math.sign(cr) || 1, m: mi, ox: ax - T.movers[mi].x, oy: ay - T.movers[mi].y }
        : { x: ax, y: ay, s: Math.sign(cr) || 1 });
      r.len = Math.max(4, r.len - seg);
    }
    while (r.anchors.length > 1) {
      const B = r.anchors[r.anchors.length - 1], A = r.anchors[r.anchors.length - 2];
      const seg = Math.hypot(B.x - A.x, B.y - A.y);
      const cr = (B.x - A.x) * (b.y - B.y) - (B.y - A.y) * (b.x - B.x);
      if ((cr * B.s) / Math.max(seg, 0.001) < -0.4) {
        r.anchors.pop();
        r.len += seg;
      } else break;
    }
  }

  // The hook and every wrap point must still touch terrain. If the hook's rock was blown away the rope
  // lets go; if a corner it was bent around is gone, the rope straightens past it.
  function checkRopeAnchors(T, b) {
    const r = b.rope, a = r.anchors;
    if (!a.length) return;
    // anchors on moving platforms (the hook and any bend points) follow them; the rope keeps its total
    // length, so whatever the bent part gains or loses comes out of the free end
    let moved = false;
    for (const p of a) if (p.m !== undefined && T.movers[p.m]) moved = true;
    if (moved) {
      const total = ropeFixedLength(b) + r.len;
      for (const p of a) {
        const M = p.m !== undefined && T.movers[p.m];
        if (M) { p.x = M.x + p.ox; p.y = M.y + p.oy; }
      }
      r.len = Math.max(4, Math.min(ropeMax(b), total - ropeFixedLength(b)));
    }
    if (!T.circleHit(a[0].x, a[0].y, 7)) { resetRope(b); b.ropeSnapped = true; return; }
    for (let i = a.length - 1; i >= 1; i--) {
      if (T.circleHit(a[i].x, a[i].y, 7)) continue;
      const total = ropeFixedLength(b) + r.len;
      a.splice(i, 1);
      r.len = Math.max(6, total - ropeFixedLength(b));
    }
  }

  function applyRopeConstraint(T, b) {
    const r = b.rope;
    const A = r.anchors[r.anchors.length - 1];
    const dx = b.x - A.x, dy = b.y - A.y;
    const d = Math.hypot(dx, dy);
    if (d > r.len && d > 1e-3) {
      const nx = dx / d, ny = dy / d;
      moveBody(T, b, A.x + nx * r.len - b.x, A.y + ny * r.len - b.y);
      const vr = b.vx * nx + b.vy * ny;
      if (vr > 0) { b.vx -= vr * nx; b.vy -= vr * ny; }
    }
  }

  // One fixed physics step. input = { dir: -1|0|1, up: bool, down: bool }.
  // Jumps are requested by setting b.jumpQueued > 0. Returns the hook anchor if the rope attached.
  function stepBody(T, b, input, dt) {
    const dir = input.dir || 0;
    const r = b.rope;
    if (r.state === 2) checkRopeAnchors(T, b);
    const attached = r.state === 2;

    b.jumpLock = Math.max(0, b.jumpLock - dt);
    b.jumpQueued = Math.max(0, b.jumpQueued - dt);
    resolve(T, b, 0); // never start a step inside the terrain
    // jetpack: input.jet = held; fuel 0..1 burns while thrusting, refuels on the ground (slowly in the air)
    if (b.jetFuel === undefined) b.jetFuel = 1;
    const jetting = !!input.jet && b.jetFuel > 0.01 && mod(b, 'jet') > 0;
    b.jetting = jetting;
    const g = b.jumpLock <= 0 && !jetting ? groundContact(T, b) : null;
    b.grounded = !!g;
    const hz = input.haste ? C.HASTE : 1, hs = hz * mod(b, 'speed'); // Haste power-up; and the build's speed
    // Hussar charge: while lanceT runs the body rushes along lanceDir (±1) whatever the keys say
    const lance = b.lanceT > 0 ? b.lanceDir : 0;
    if (lance) b.lanceT -= dt;
    if (jetting) {
      b.jetFuel = Math.max(0, b.jetFuel - dt / (C.JET_TIME * mod(b, 'jet') * hz));
      b.jetIdle = 0;
      if (b.vy > -C.JET_UP * hz) b.vy = Math.max(-C.JET_UP * hz, b.vy - C.JET_ACC * hz * dt);
      if (dir && b.vx * dir < C.JET_SIDE_MAX * mod(b, 'speed')) b.vx += dir * C.JET_SIDE_ACC * mod(b, 'speed') * dt;
    } else {
      b.jetIdle = (b.jetIdle || 0) + dt;
      if (g) b.jetFuel = Math.min(1, b.jetFuel + dt / C.JET_REFUEL);
      else if (b.jetIdle > 0.5) b.jetFuel = Math.min(1, b.jetFuel + dt / C.JET_REFUEL_AIR);
    }
    // standing on a moving platform: ride along
    if (g && T.movers.length) {
      const mi = T.moverAt(b.x, b.y + R + 2, 2);
      if (mi >= 0) { const m = T.movers[mi]; moveBody(T, b, m.vx * dt, m.vy * dt); }
    }

    if (attached) {
      const maxLen = ropeMax(b) - ropeFixedLength(b);
      if (input.up) r.len = Math.max(6, r.len - C.CLIMB_SPEED * dt);
      if (input.down) r.len = Math.min(Math.max(6, maxLen), r.len + C.CLIMB_SPEED * dt);
    }

    if (b.jumpQueued > 0 && !g && b.jumpLock <= 0) {
      // on a steep slope / wedged / against a wall: jump away from the surface
      const c = T.contact(b.x, b.y + 2, R) || T.contact(b.x + 2, b.y, R) || T.contact(b.x - 2, b.y, R);
      if (c && c.ny < 0.3) {
        b.vx = c.nx * C.WALL_JUMP + dir * 60;
        b.vy = Math.min(-C.JUMP_SPEED * 0.7, c.ny * C.JUMP_SPEED);
        b.jumpQueued = 0; b.jumpLock = 0.15;
      }
    }

    let walking = false;
    if (g) {
      if (b.jumpQueued > 0) {
        b.vy = -C.JUMP_SPEED; b.vx += dir * C.JUMP_PUSH;
        b.jumpQueued = 0; b.jumpLock = 0.12;
      } else {
        // walk along the surface tangent; no gravity while standing, so gentle slopes don't slide
        const tx = -g.ny, ty = g.nx;
        const cur = b.vx * tx + b.vy * ty;
        const want = lance ? lance * b.lanceSpeed : dir * C.WALK_SPEED * hs;
        const nv = cur + (want - cur) * Math.min(1, dt * (lance ? 10 : dir ? C.WALK_ACCEL : C.WALK_STOP));
        b.vx = tx * nv; b.vy = ty * nv;
        walking = true;
        if (dir || lance) b.walkPhase += dt * (lance ? 30 : 14 * hs);
      }
    } else if (attached) {
      b.vx += dir * C.SWING_ACCEL * dt;
    } else if (!jetting && dir && b.vx * dir < C.AIR_MAX * hs) {
      b.vx += dir * C.AIR_ACCEL * hs * dt;
    }

    if (lance && !walking) b.vx += (lance * b.lanceSpeed - b.vx) * Math.min(1, dt * 4);
    if (!walking) b.vy += C.GRAVITY * dt;
    const drag = attached ? C.ROPE_DRAG : C.AIR_DRAG;
    b.vx *= 1 - drag * dt; b.vy *= 1 - drag * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > C.MAX_SPEED) { b.vx *= C.MAX_SPEED / sp; b.vy *= C.MAX_SPEED / sp; }

    const px = b.x, py = b.y;
    integrate(T, b, dt, attached ? C.ROPE_BOUNCE : C.PLAYER_BOUNCE);

    // stay glued to the ground over bumps and when walking downhill
    if (b.digLift > 0) b.digLift -= dt;
    else if (walking && !groundContact(T, b)) {
      for (let k = 1; k <= 6; k++) {
        if (T.contact(b.x, b.y + k, R)) { b.y += k - 1; resolve(T, b, 0); break; }
      }
    }

    // jump pad underfoot: launched high (the rope lets go)
    if (b.padT > 0) b.padT -= dt;
    else if (T.pads.length) {
      for (const pd of T.pads) {
        if (Math.abs(b.x - pd.x) < 13 && b.y > pd.y - R - 5 && b.y < pd.y + 3 && T.solid(pd.x, pd.y + 5)) {
          b.vy = -C.PAD_LAUNCH; b.vx *= 0.5; b.jumpLock = 0.3; b.padT = 0.5; b.padHit = true;
          if (r.state) resetRope(b);
          break;
        }
      }
    }
    // portal: out of the other end, keeping (at least a little) speed
    if (b.portalT > 0) b.portalT -= dt;
    else if (T.portals.length) {
      const pt = T.portalAt(b.x, b.y, 13);
      if (pt) {
        const sp = Math.hypot(b.vx, b.vy), ux = sp > 1 ? b.vx / sp : 0, uy = sp > 1 ? b.vy / sp : -1;
        const nx = pt[2] + ux * 17, ny = pt[3] + uy * 17;
        if (!T.circleHit(nx, ny, R)) {
          b.x = nx; b.y = ny;
          if (sp < 160) { b.vx = ux * 160; b.vy = uy * 160; }
          resetRope(b);
          b.portalT = 0.6; b.portaled = pt;
          return null;
        }
      }
    }

    let hooked = null;
    if (r.state === 1) hooked = updateHook(T, b, dt);
    if (r.state === 2) {
      ropeWrap(T, b, px, py);
      applyRopeConstraint(T, b);
    }
    return hooked;
  }

  // Compact rope representation used in network messages.
  function ropeToNet(b) {
    const r = b.rope;
    if (!r.state) return null;
    const q = (v) => Math.round(v * 10) / 10;
    const a = [];
    for (const p of r.anchors) a.push(q(p.x), q(p.y));
    return { s: r.state, hx: q(r.hx), hy: q(r.hy), a };
  }

  const Phys = { newBody, onGround, moveBody, digPoint, digMove, resetRope, fireRope, stepBody, ropeToNet, ropeMax, mod };

  // per weapon index: true if the match settings switch it off
  function weaponsOff(cfg) {
    const keys = String((cfg && cfg.off) || '').split(',');
    return WEAPONS.map((w) => keys.includes(w.key));
  }

  // ---------- character builds: a pool of points spent on stats and on the weapons you carry ----------
  // Every stat scales linearly with its points: the default (10) gives the normal value, 0 gives none
  // (no rope, no jetpack, can't walk or dig...), 30 gives three times as much. Weapons cost points too;
  // the default build is the normal game: every stat at 10 and every weapon. The pool is the cost of that
  // default with the weapons the match allows, so dropping weapons frees points for stats and vice versa.
  const BUILD_STATS = [
    { key: 'speed', name: 'Move speed', desc: 'walking, air steering and the sideways push of the jetpack' },
    { key: 'jet', name: 'Jetpack fuel', desc: 'seconds of thrust (0 = no jetpack)' },
    { key: 'rope', name: 'Rope length', desc: '0 = no ninja rope' },
    { key: 'dig', name: 'Digging speed', desc: '0 = no digging' },
    { key: 'hp', name: 'Health capacity', desc: 'max health (normally 100)' },
    { key: 'start', name: 'Starting health', desc: 'health you spawn with, as a share of capacity (can go over it)' },
    { key: 'regen', name: 'Health regen', desc: '2 HP/s at 10 points, starting 4 s after you were last hurt' },
  ];
  const STAT_DEF = 10;
  const WEAPON_COST = { bazooka: 3, grenade: 3, shotgun: 3, cluster: 3, missile: 4, laser: 4, mg: 3, flame: 3, sniper: 4, rockets: 3, molotov: 2, mine: 2, sticky: 2, rail: 4, airstrike: 4, drill: 3, boomerang: 2, vortex: 3, tesla: 3, teleport: 3, dynamite: 2, mudball: 1, ricochet: 2, hopper: 2, caltrops: 1, bubble: 3, napalm: 3, deflector: 3, scutum: 3, berserk: 3, lance: 3, axe: 2 };
  const weaponCost = (i) => WEAPON_COST[WEAPONS[i].key] || 2;
  const buildPool = (matchOff) => BUILD_STATS.length * STAT_DEF + WEAPONS.reduce((s, w, i) => s + (matchOff && matchOff[i] ? 0 : weaponCost(i)), 0);
  const defaultBuild = () => Object.assign(Object.fromEntries(BUILD_STATS.map((s) => [s.key, STAT_DEF])), { woff: '' });
  // points spent: the stats plus the weapons carried that the match allows
  function buildCost(b, matchOff) {
    let n = 0;
    for (const s of BUILD_STATS) n += b[s.key];
    const no = String(b.woff || '').split(',');
    WEAPONS.forEach((w, i) => { if (!no.includes(w.key) && !(matchOff && matchOff[i])) n += weaponCost(i); });
    return n;
  }
  // A clean build: whole points 0..pool per stat, known weapon keys only, at least one weapon carried, and
  // within the pool (if it isn't, e.g. after the match settings changed, the stats are scaled down to fit)
  function cleanBuild(src, matchOff) {
    const b = defaultBuild(), pool = buildPool(matchOff);
    if (src && typeof src === 'object') {
      for (const s of BUILD_STATS) { const v = Math.round(Number(src[s.key])); if (isFinite(v)) b[s.key] = Math.max(0, Math.min(pool, v)); }
      const keys = String(src.woff || '').split(',').filter((k) => WEAPONS.some((w) => w.key === k));
      if (keys.length < WEAPONS.length) b.woff = [...new Set(keys)].join(',');
    }
    const over = buildCost(b, matchOff) - pool;
    if (over > 0) {
      const stats = BUILD_STATS.reduce((s, st) => s + b[st.key], 0), room = Math.max(0, stats - over);
      let left = room;
      for (const st of BUILD_STATS) { const v = Math.floor((b[st.key] * room) / Math.max(1, stats)); b[st.key] = v; left -= v; }
      for (const st of BUILD_STATS) if (left > 0 && b[st.key] > 0) { b[st.key]++; left--; }
    }
    return b;
  }
  // per weapon index: true = not carried
  const buildOff = (b) => { const no = String((b && b.woff) || '').split(','); return WEAPONS.map((w) => no.includes(w.key)); };
  // what the build does: multipliers for movement (Phys reads body.mods), health numbers for the server
  function buildMods(b) {
    const m = (k) => b[k] / STAT_DEF;
    return { speed: m('speed'), jet: m('jet'), rope: m('rope'), dig: m('dig'), maxHp: Math.max(1, Math.round(C.MAX_HP * m('hp'))), start: m('start'), regen: 0.2 * b.regen };
  }

  // game modes: which have teams, which have crystals
  const TEAM_MODES = ['thv', 'ctf', 'dom'];
  const isTeamMode = (m) => TEAM_MODES.includes(m);
  const hasGems = (m) => m === 'harvest' || m === 'thv';
  const MODE_NAMES = { dm: 'Deathmatch', harvest: 'Harvester', thv: 'Team Harvester', ctf: 'Capture the flag', koth: 'King of the Hill', dom: 'Domination' };

  const Shared = { C, WEAPONS, isTeamMode, hasGems, MODE_NAMES, STYLES, SETTINGS, cleanSettings, weaponsOff, TUNABLES, applyTuning, cleanTune, Terrain, Phys, hash2, fbm, valueNoise, mulberry32,
    BUILD_STATS, STAT_DEF, weaponCost, buildPool, defaultBuild, buildCost, cleanBuild, buildOff, buildMods, WEAPON_GROUPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = Shared;
  else root.Shared = Shared;
})(this);
