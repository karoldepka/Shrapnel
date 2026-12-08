// Shrapnel server – The 60 Hz game loop, and starting the server.
'use strict';

let tickCount = 0;
let lastTick = now();
setInterval(() => {
  if (pausedAt) { // frozen: only keep the snapshots coming
    if (++tickCount % (C.TICK_HZ / C.SNAP_HZ) === 0 && players.size) broadcast(snapshot());
    lastTick = now();
    return;
  }
  const t = now();
  const dt = Math.min(0.05, (t - lastTick) / 1000);
  lastTick = t;
  const bumped = terrain.stepMovers(dt);
  if (bumped) for (const i of bumped) { const m = terrain.movers[i]; broadcast({ t: 'fx', k: 'clank', x: m.x, y: m.y }); }
  bots.update(dt);
  updateShields(dt);
  updateLances();
  updateLasers(dt);
  updateHeat(dt);
  updateFires(dt);
  updateFlames(dt);
  updateDigging(dt);
  updateProjectiles(dt);
  updateCrates(dt);
  updateGems(dt);
  updateFlags(dt);
  updateModes(dt);
  updateArmor();
  updatePowers();
  updateBarrels(dt);
  updateSentries(dt);
  updateRollers(dt);
  updateEvents(dt);
  wind = windBase * (1 + 0.35 * Math.sin(t / 6000));
  updateRegen(dt);
  updateBonuses(dt);
  gadgetFx();
  if (roundEndAt && t >= roundEndAt && !roundOverAt) finishRound(leader(), 'time');
  if (roundEndAt && !roundOverAt && !timeWarned && roundEndAt - t < 30000 && cfg.time >= 1) { timeWarned = true; broadcast({ t: 'near', time: 30 }); }
  if (roundOverAt && t >= roundOverAt) startRound();
  if (emptySince && t - emptySince > EMPTY_GRACE) { // nobody came back: bots leave, fresh map next time
    emptySince = 0;
    bots.maintain();
    if (![...players.values()].some((q) => q.joined && !q.bot)) newMap();
  }
  if (tickCount % 600 === 0) for (const [k, v] of recentPlayers) if (v.until < t) recentPlayers.delete(k);
  for (const p of players.values()) {
    if (p.joined && !p.alive && t >= p.respawnAt) spawnPlayer(p);
  }
  if (++tickCount % (C.TICK_HZ / C.SNAP_HZ) === 0 && players.size) broadcast(snapshot());
  // performance watch: report if ticks get slow (e.g. lots of bots on a small VM)
  const took = now() - t;
  tickStats.sum += took; tickStats.max = Math.max(tickStats.max, took); tickStats.n++;
  if (t - tickStats.since > 10000) {
    const avg = tickStats.sum / tickStats.n;
    if (tickStats.max > 16 || process.env.TICK_LOG) console.log(`[perf] tick avg ${avg.toFixed(1)} ms, max ${tickStats.max} ms, ${players.size} players, ${projectiles.length} projectiles`);
    tickStats.sum = 0; tickStats.max = 0; tickStats.n = 0; tickStats.since = t;
  }
}, 1000 / C.TICK_HZ);
const tickStats = { sum: 0, max: 0, n: 0, since: Date.now() };

newMap();
server.listen(PORT, () => {
  console.log(`Shrapnel server running:`);
  console.log(`  local:   http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) if (ni.family === 'IPv4' && !ni.internal) console.log(`  network: http://${ni.address}:${PORT}`);
  }
});
