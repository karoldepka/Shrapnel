// Shrapnel server – Player names: cleaning them up and the bad-word filter.
'use strict';

const BAD_WORDS = ['fuck', 'shit', 'cunt', 'bitch', 'nigg', 'fag', 'whore', 'slut', 'dick', 'cock', 'pussy', 'rape', 'nazi', 'hitler', 'kurw', 'chuj', 'pierdol', 'jeb', 'pizd', 'cipa', 'dziwk', 'spierd'];
function displayName(raw) {
  if (!cfg.filter) return raw;
  let out = raw;
  const folded = raw.toLowerCase().replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't');
  for (const w of BAD_WORDS) {
    let i = folded.indexOf(w);
    while (i >= 0) { out = out.slice(0, i) + '*'.repeat(w.length) + out.slice(i + w.length); i = folded.indexOf(w, i + 1); }
  }
  return out;
}

// same = rebuild the current map (same seed and style) from scratch, e.g. to restart the match
function newMap(same) {
  if (!same) seed = process.env.MAP_SEED ? Number(process.env.MAP_SEED) >>> 0 : (Math.random() * 0xffffffff) >>> 0; // (MAP_SEED: a fixed map, for testing)
  const forced = S.STYLES.findIndex((st) => st.key === process.env.MAP_STYLE);
  if (same) { /* keep the style */ }
  else if (cfg.style >= 0) style = cfg.style;
  else if (forced >= 0) style = forced;
  else { let n; do { n = (Math.random() * S.STYLES.length) | 0; } while (n === style && S.STYLES.length > 1); style = n; }
  terrain = new S.Terrain(seed, style, mapOpts());
  mapStart = now();
  carves = [];
  projectiles.length = 0;
  flames.length = 0;
  fires.length = 0;
  crates.length = 0;
  gems.length = 0;
  armors.length = 0;
  powers.length = 0;
  barrels.length = 0;
  sentries.length = 0;
  rollers.length = 0;
  firstBlood = false;
  if (event) endEvent(true);
  scheduleEvent();
  windBase = (Math.random() * 2 - 1) * (cfg.wind || 0) * 70;
  if (S.hasGems(mode)) for (let i = 0; i < cfg.gems; i++) placeGem(true);
  for (let i = 0; i < cfg.armor; i++) placeArmor();
  for (let i = 0; i < cfg.powerups; i++) placePower();
  for (let i = 0; i < cfg.barrels; i++) placeBarrel();
  for (let i = 0; i < cfg.sentries; i++) placeSentry();
  for (let i = 0; i < cfg.rollers; i++) placeRoller();
  setupFlags();
  setupModes(); // the hill, the control points
  console.log(`[map] ${S.STYLES[style].name}, seed ${seed}, mode ${mode}`);
}

function setMode(m) {
  mode = ['dm', 'harvest', 'thv', 'ctf', 'koth', 'dom'].includes(m) ? m : 'dm';
  assignTeams();
}

// New map (or the same one again, fresh) + reset scores for everyone currently in the game.
function startRound(same) {
  roundOverAt = 0;
  roundStart = now();
  roundEndAt = cfg.time ? roundStart + cfg.time * 60000 : 0;
  teamScore[0] = teamScore[1] = 0;
  assignTeams();
  newMap(same);
  broadcast({ t: 'map', seed, style, ...settingsInfo() });
  timeWarned = false;
  for (const p of players.values()) {
    if (!p.joined) continue;
    p.kills = 0; p.deaths = 0; p.gems = 0; p.hill = 0; p.streak = 0; p.armor = 0; p.warnedLeft = 0;
    spawnPlayer(p);
  }
}
