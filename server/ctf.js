// Shrapnel server – Teams and capture the flag.
'use strict';

function teamCounts() {
  const n = [0, 0];
  for (const p of players.values()) if (p.joined && p.team >= 0) n[p.team]++;
  return n;
}
function joinTeam(p) {
  if (!S.isTeamMode(mode)) { p.team = -1; p.color = p.baseColor || p.color; return; }
  p.team = -1;
  const n = teamCounts();
  p.team = n[0] < n[1] ? 0 : n[1] < n[0] ? 1 : Math.random() < 0.5 ? 0 : 1;
  p.color = TEAM_COLORS[p.team];
}
// Balanced teams with the humans spread over both sides first.
function assignTeams() {
  const list = [...players.values()].filter((p) => p.joined).sort((a, b) => (a.bot - b.bot) || (a.id - b.id));
  list.forEach((p, i) => {
    if (!S.isTeamMode(mode)) { p.team = -1; p.color = p.baseColor || p.color; return; }
    p.team = i % 2;
    p.color = TEAM_COLORS[p.team];
  });
}
function setupFlags() {
  flags.length = 0;
  if (mode !== 'ctf') return;
  // the map is a mirror image (see Terrain.mirror), so Blue's base is the mirror image of Red's
  const s = findSpawn([140, 420], true);
  for (const [team, x] of [[0, s.x], [1, C.MAP_W - s.x]]) flags.push({ team, hx: x, hy: s.y, x, y: s.y, vy: 0, carrier: 0, home: true, dropAt: 0 });
}
function flagHome(f) { f.x = f.hx; f.y = f.hy; f.vy = 0; f.carrier = 0; f.home = true; }
function dropFlag(p) {
  for (const f of flags) {
    if (f.carrier !== p.id) continue;
    f.carrier = 0; f.x = p.x; f.y = p.y; f.vy = -120; f.dropAt = now();
    broadcast({ t: 'fx', k: 'flag', e: 'drop', team: f.team, id: p.id, x: f.x, y: f.y });
  }
}
function updateFlags(dt) {
  if (mode !== 'ctf') return;
  for (const f of flags) {
    if (f.carrier) {
      const c = players.get(f.carrier);
      if (!c || !c.alive) { if (c) dropFlag(c); else { f.carrier = 0; f.dropAt = now(); } continue; }
      f.x = c.x; f.y = c.y;
      continue;
    }
    if (!f.home) {
      // dropped: falls to the ground; goes home by itself after a while or if it lands in the water
      if (!terrain.solid(f.x, f.y + 12)) { f.vy = Math.min(500, f.vy + C.GRAVITY * dt); f.y += f.vy * dt; }
      else { f.vy = 0; while (terrain.solid(f.x, f.y + 11)) f.y -= 1; }
      if (f.y > C.WATER_Y || now() - f.dropAt > 25000) { flagHome(f); broadcast({ t: 'fx', k: 'flag', e: 'return', team: f.team, x: f.x, y: f.y }); continue; }
    } else if (!terrain.solid(f.hx, f.hy + 12)) { // the ground under the base was blown away
      f.hy = Math.min(C.WATER_Y - 20, f.hy + 200 * dt); f.x = f.hx; f.y = f.hy;
    }
    for (const p of players.values()) {
      if (!p.alive || p.team < 0 || Math.hypot(p.x - f.x, p.y - f.y) > 18) continue;
      if (p.team !== f.team) {
        f.carrier = p.id; f.home = false;
        broadcast({ t: 'fx', k: 'flag', e: 'take', team: f.team, id: p.id, x: f.x, y: f.y });
        break;
      }
      if (!f.home) { flagHome(f); broadcast({ t: 'fx', k: 'flag', e: 'return', team: f.team, id: p.id, x: f.x, y: f.y }); break; }
      // at our own flag, at home, carrying theirs: capture
      const theirs = flags.find((o) => o.carrier === p.id);
      if (theirs) {
        flagHome(theirs);
        teamScore[p.team]++;
        p.caps = (p.caps || 0) + 1;
        broadcast({ t: 'fx', k: 'flag', e: 'cap', team: theirs.team, id: p.id, x: f.x, y: f.y, s: teamScore.slice() });
        if (teamScore[p.team] >= cfg.caps) finishRound({ isTeam: true, team: p.team, name: TEAM_NAMES[p.team] + ' team' }, 'caps');
        else if (cfg.caps - teamScore[p.team] === 1) broadcast({ t: 'near', team: p.team, left: 1 });
      }
    }
  }
}
