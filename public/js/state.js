// Shrapnel client – Client game state shared by all the other files: match info, world objects, your own player,
// the camera, input state, DOM handles and the canvas size.
'use strict';

const { C, WEAPONS, STYLES, SETTINGS, cleanSettings, weaponsOff, TUNABLES, applyTuning, Terrain, Phys, hash2, fbm, valueNoise,
  BUILD_STATS, STAT_DEF, weaponCost, buildPool, defaultBuild, buildCost, cleanBuild, buildOff, buildMods, WEAPON_GROUPS,
  isTeamMode, hasGems, MODE_NAMES } = window.Shared;
let theme = THEMES.meadow;
let lastDigSfx = 0, lastRemoteDigSfx = 0, lastRicSfx = 0;
const DIG_R = 10; // must match DIG_RADIUS in server.js
let gameMode = 'dm', harvestTarget = 30, winBanner = null, curCfg = cleanSettings({});
let wOff = weaponsOff(curCfg); // per weapon index: switched off in the match settings
let timeLimit = 0, roundEndAt = 0, deathLoss = 50; // round end in local Date.now() ms, 0 = no limit
const gems = new Map();
const armors = new Map();
const powerups = new Map(), barrels = new Map(), sentries = new Map(), rollers = new Map();
let leaderId = 0; // wears the crown
let windNow = 0, slowMo = 0;
let curEvent = null; // { k, until (game time) }
let paused = null, pausedLeft = 0; // name of who paused the game (everything stops for everyone); round time left then
const flashes = []; // recent explosions, as light sources in a blackout
function setEvent(k, left) {
  if (k && EVENT_INFO[k]) {
    if (!curEvent || curEvent.k !== k) curEvent = { k, until: time + left };
    else curEvent.until = time + left;
  } else curEvent = null;
  C.GRAVITY = curEvent && curEvent.k === 'lowgrav' ? C.BASE_GRAVITY * 0.45 : C.BASE_GRAVITY;
}
const flags = [];
const teamScore = [0, 0];
let hillZone = null, domPts = []; // King of the Hill's zone, Domination's control points (from snapshots)
const TEAM_COLORS = ['#e8453c', '#3d8bfd'], TEAM_NAMES = ['Red', 'Blue'];
let hitMark = 0, hitKill = false, announce = null; // crosshair hit marker, big centre-screen announcements
const R = C.PLAYER_R;
const TAU = Math.PI * 2;
const STEP = 1 / 120;
let MW = C.MAP_W, MH = C.MAP_H; // the map size: a map setting, updated in buildTerrain

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const canvas = document.getElementById('game');
let ctx = canvas.getContext('2d'); // swapped briefly to draw the character previews on the join screen
const joinEl = document.getElementById('join');
const nameEl = document.getElementById('name');
const playBtn = document.getElementById('play');
const statusEl = document.getElementById('status');
const colorsEl = document.getElementById('colors');
let W = 0, H = 0, DPR = 1, zoom = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
  zoom = clamp(H / 460, 1.2, 3);
}
window.addEventListener('resize', resize);
resize();

let ws = null, myId = 0, connected = false;
let terrain = null;
let time = 0;

const me = {
  name: 'Ninja', color: '#e74c3c', x: 0, y: 0, vx: 0, vy: 0, alive: false, hp: 100, kills: 0, deaths: 0,
  facing: 1, aim: 0, weapon: 0, charging: false, charge: 0, cd: WEAPONS.map(() => 0),
  jumpQueued: 0, jumpLock: 0, grounded: false, lasering: false, laserEnergy: 1, drownSent: false, walkPhase: 0, deadAt: 0, hurtFlash: 0,
  rope: { state: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, anchors: [], len: 0 },
};
const remotes = new Map();
const projs = new Map();
let weaponToast = 0, bolts = [], strikeMarks = []; // weapon name over your head after switching; rail/tesla flashes
let fires = []; // molotov puddles from the server: [x, y, remaining 0..1]
const crates = new Map();
const particles = [];
const feed = [];
const cam = { x: MW / 2 - 400, y: MH / 2 - 300 };
let shake = 0;
let showHelp = true;
let helpTimer = 25;

const keys = {};
const mouse = { x: 0, y: 0 };
