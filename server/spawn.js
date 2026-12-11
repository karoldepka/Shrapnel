// Shrapnel server – Spawning players far from everyone else.
'use strict';

// Every floor in column x where a player can stand (air over ground, room above, not on a moving
// platform), top to bottom.
function floorsAt(x) {
  const R = C.PLAYER_R, spots = [];
  let prevSolid = true;
  for (let y = 40; y < Math.min(C.WATER_Y, C.MAP_H) - 40; y++) {
    const s = terrain.solid(x, y + R + 1);
    if (s && !prevSolid && !terrain.circleHit(x, y, R) && !terrain.circleHit(x, y - 12, R) && terrain.moverAt(x, y + R + 1, 4) < 0) {
      spots.push(y);
      y += 20;
      prevSolid = true;
      continue;
    }
    prevSolid = s;
  }
  return spots;
}

// range: [xmin, xmax] to spawn in (teams spawn on their own side); base: a flag spot (no enemy check)
// Respawns go as far as possible from everyone alive (teammates in CTF don't count), and away from
// armed mines and fire. `base`: a CTF flag spot instead (lowest open floor).
function findSpawn(range, base, who) {
  let best = null, bestScore = -1e9;
  const others = [];
  if (!base) for (const p of players.values()) if (p.alive && p !== who && !(S.isTeamMode(mode) && who && p.team === who.team)) others.push(p);
  const hazards = base ? [] : projectiles.filter((q) => q.type === 'mine' || q.type === 'spike' || q.type === 'dynamite').concat(fires);
  for (let attempt = 0; attempt < 50; attempt++) {
    const x = range ? rand(range[0], range[1]) : rand(260, C.MAP_W - 260);
    const spots = floorsAt(x); // floors only: where the column turns from air into ground
    if (!spots.length) continue;
    if (base) { // bases prefer the lowest open floor (not the roof)
      const y = spots[spots.length - 1], score = y + Math.random() * 50;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
      continue;
    }
    for (const y of spots) {
      // fair spawns: nobody starts up on the high ground. Spots in the top third of the map only count
      // if there is nothing lower (they score far worse)
      const high = y < C.MAP_H / 3 ? 5000 : 0;
      let minD = 3000;
      for (const p of others) minD = Math.min(minD, Math.hypot(p.x - x, p.y - y));
      let score = minD + Math.random() * 40 - high;
      for (const h of hazards) if (Math.hypot(h.x - x, h.y - y) < 90) score -= 400;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  return best || { x: C.MAP_W / 2, y: 100 };
}

function spawnPlayer(p) {
  const s = findSpawn(S.isTeamMode(mode) && p.team >= 0 ? (p.team === 0 ? [150, C.MAP_W * 0.3] : [C.MAP_W * 0.7, C.MAP_W - 150]) : null, false, p);
  p.x = s.x; p.y = s.y; p.vx = 0; p.vy = 0;
  if (p.bot && !p.buildSrc) setBuild(p, null);
  applyBuild(p); // the character build: max and starting health, movement, weapons carried
  p.hp = Math.max(1, Math.round(p.maxHp * p.mods.start));
  p.alive = true;
  p.rope = null;
  p.lastHitBy = 0;
  p.spawnedAt = now();
  p.streak = 0;
  p.bubbleUntil = 0; p.defOn = false; p.defEnergy = 1; p.lanceUntil = 0; p.bersUntil = 0; p.bersKeep = 1;
  if (p.bot) { p.body = Phys.newBody(s.x, s.y); p.body.mods = p.mods; p.ai.pending = null; p.charge = 0; }
  send(p, { t: 'spawn', x: s.x, y: s.y });
}
