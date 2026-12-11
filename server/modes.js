// Shrapnel server – King of the Hill, Domination and Team Harvester scoring.
'use strict';

// ---- King of the Hill: one glowing zone. Alone in it, you score time; two or more = contested, nobody
// scores. First to `cfg.hold` seconds wins. The hill moves every `cfg.hillmove` s (0 = never).
let hill = null; // { x, y, r, holder, contested, movedAt }
const HILL_R = 115;
function placeHill() {
  if (mode !== 'koth') { hill = null; return; }
  let s = null;
  for (let i = 0; i < 6 && !s; i++) {
    const c = hillSpot();
    if (!hill || Math.abs(c.x - hill.x) > C.MAP_W * 0.2) s = c; // a new hill is somewhere else
  }
  s = s || hillSpot();
  hill = { x: s.x, y: s.y - 10, r: HILL_R, holder: 0, contested: false, movedAt: now() };
  broadcast({ t: 'fx', k: 'hill', x: Math.round(hill.x), y: Math.round(hill.y) });
}
// Somewhere to stand at a random height: anywhere from the lowest floor up to hilltops, ledges,
// islands and the roof, each height about as likely (not just the low ground).
function hillSpot() {
  const spots = [];
  for (let i = 0; i < 40; i++) {
    const x = rand(C.MAP_W * 0.15, C.MAP_W * 0.85);
    for (const y of floorsAt(x)) spots.push({ x, y });
  }
  if (!spots.length) return findSpawn([C.MAP_W * 0.15, C.MAP_W * 0.85], true);
  let top = Infinity, bottom = -Infinity;
  for (const p of spots) { top = Math.min(top, p.y); bottom = Math.max(bottom, p.y); }
  const want = rand(top, bottom);
  let best = spots[0];
  for (const p of spots) if (Math.abs(p.y - want) + Math.random() * 30 < Math.abs(best.y - want)) best = p;
  return best;
}
const inZone = (p, z) => p.alive && Math.hypot(p.x - z.x, p.y - z.y) < z.r;
function updateHill(dt) {
  if (!hill) return;
  if (cfg.hillmove > 0 && now() - hill.movedAt > cfg.hillmove * 1000) placeHill();
  const inside = [...players.values()].filter((p) => p.joined && inZone(p, hill));
  hill.contested = inside.length > 1;
  hill.holder = inside.length === 1 ? inside[0].id : 0;
  if (inside.length !== 1 || roundOverAt) return;
  const p = inside[0], before = Math.floor(p.hill || 0);
  p.hill = (p.hill || 0) + dt;
  const left = cfg.hold - p.hill;
  if (left <= 0) finishRound(p, 'hill');
  else if (Math.floor(p.hill) !== before && (Math.ceil(left) === 10 || Math.ceil(left) === Math.max(15, Math.round(cfg.hold * 0.25)))) broadcast({ t: 'near', id: p.id, left: Math.ceil(left), unit: 's' });
}

// ---- Domination: three control points (left, middle, right on the mirrored map). Stand in one with
// only your team around to turn it: an enemy point goes neutral first, then yours. More of you turn it
// faster. Every point you hold scores 1 a second; first team to `cfg.domwin` wins.
const domPoints = []; // { x, y, r, owner (-1 = nobody), team (whose capture is in progress), amt 0..1, name }
const DOM_R = 95, DOM_TIME = 4; // seconds for one player to take a neutral point
let domAcc = 0;
function placeDomPoints() {
  domPoints.length = 0;
  if (mode !== 'dom') return;
  const left = findSpawn([C.MAP_W * 0.16, C.MAP_W * 0.24], true), mid = findSpawn([C.MAP_W * 0.48, C.MAP_W * 0.52], true);
  for (const [name, s] of [['A', left], ['B', mid], ['C', { x: C.MAP_W - left.x, y: left.y }]]) domPoints.push({ name, x: s.x, y: s.y - 10, r: DOM_R, owner: -1, team: -1, amt: 0 });
}
function updateDom(dt) {
  if (mode !== 'dom' || roundOverAt) return;
  for (const q of domPoints) {
    const n = [0, 0];
    for (const p of players.values()) if (p.joined && p.team >= 0 && inZone(p, q)) n[p.team]++;
    if ((n[0] > 0) === (n[1] > 0)) { // empty or contested: an owned point settles back to its owner
      if (!n[0] && q.owner >= 0 && q.team === q.owner) q.amt = Math.min(1, q.amt + dt / DOM_TIME);
      continue;
    }
    const A = n[0] ? 0 : 1, rate = (dt / DOM_TIME) * Math.min(2.5, 1 + 0.5 * (n[A] - 1));
    if (q.team === A) {
      q.amt = Math.min(1, q.amt + rate);
      if (q.amt >= 1 && q.owner !== A) { q.owner = A; broadcast({ t: 'fx', k: 'dom', e: 'cap', p: q.name, team: A, x: Math.round(q.x), y: Math.round(q.y) }); }
    } else {
      q.amt -= rate;
      if (q.amt <= 0) {
        if (q.owner >= 0 && q.owner !== A) broadcast({ t: 'fx', k: 'dom', e: 'lost', p: q.name, team: q.owner, x: Math.round(q.x), y: Math.round(q.y) });
        q.owner = -1; q.team = A; q.amt = 0;
      }
    }
  }
  domAcc += dt;
  while (domAcc >= 1) {
    domAcc -= 1;
    for (const q of domPoints) if (q.owner >= 0) teamScore[q.owner]++;
    for (const t of [0, 1]) {
      if (teamScore[t] >= cfg.domwin) { finishRound({ isTeam: true, team: t, name: TEAM_NAMES[t] + ' team' }, 'points'); return; }
      const left = cfg.domwin - teamScore[t];
      if (left === Math.max(10, Math.round(cfg.domwin * 0.15))) broadcast({ t: 'near', team: t, left, unit: 'pts' });
    }
  }
}

// ---- Team Harvester: a team's score is the crystals its players carry; first team to `cfg.target` wins.
function updateTeamHarvest() {
  if (mode !== 'thv' || roundOverAt) return;
  const sum = [0, 0];
  for (const p of players.values()) if (p.joined && p.team >= 0) sum[p.team] += p.gems || 0;
  for (const t of [0, 1]) {
    const was = teamScore[t];
    teamScore[t] = sum[t];
    if (sum[t] >= cfg.target) { finishRound({ isTeam: true, team: t, name: TEAM_NAMES[t] + ' team' }, 'target'); return; }
    const left = cfg.target - sum[t], first = Math.max(3, Math.round(cfg.target * 0.2));
    if (was < sum[t] && (left === first || left === 2)) broadcast({ t: 'near', team: t, left });
  }
}

function setupModes() { placeHill(); placeDomPoints(); domAcc = 0; }
function updateModes(dt) { updateHill(dt); updateDom(dt); updateTeamHarvest(); }
function modeSnapshot() {
  return {
    hl: hill ? [Math.round(hill.x), Math.round(hill.y), hill.r, hill.holder, hill.contested ? 1 : 0] : undefined,
    dp: mode === 'dom' ? domPoints.map((q) => [q.name, Math.round(q.x), Math.round(q.y), q.r, q.owner, q.team, Math.round(q.amt * 100)]) : undefined,
  };
}
