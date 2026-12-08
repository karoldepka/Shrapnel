// Shrapnel server – Damage, explosions and kills.
'use strict';

// Damage after friendly fire, crystal shield and armor. Returns the damage actually done.
function hurt(p, amount, attackerId, weapon) {
  if (!p.alive || amount <= 0) return 0;
  // short spawn protection
  if (now() - p.spawnedAt < 1500) return 0;
  const att = attackerId ? players.get(attackerId) : null;
  if (S.isTeamMode(mode) && !cfg.ff && att && att !== p && att.team === p.team) return 0;
  if (att && att !== p && att.pw === 'od') amount *= 2; // Overdrive
  if (att && att !== p) amount *= bonusStats(att).dmg; // Berserker rage
  if (event && event.k === 'frenzy') amount *= 1.5;
  if (bubbleOn(p)) amount *= 1 - WEAPONS[BUBBLE].absorb;
  if (S.hasGems(mode) && cfg.shield && p.gems > 0) amount *= 1 - Math.min(0.6, (p.gems * cfg.shield) / 100);
  if (p.armor > 0) { const soak = Math.min(p.armor, amount * 0.6); p.armor -= soak; amount -= soak; }
  p.hp -= amount;
  p.lastHurtAt = now();
  if (att && att !== p && amount > 0) send(att, { t: 'hm', d: Math.round(amount), k: p.hp <= 0 ? 1 : 0, w: weapon });
  if (attackerId && attackerId !== p.id) { p.lastHitBy = attackerId; p.lastHitAt = now(); p.lastHitWeapon = weapon; }
  if (p.hp <= 0) killPlayer(p, attackerId, weapon);
  return amount;
}

function killPlayer(p, killerId, weapon) {
  if (!p.alive) return;
  p.alive = false;
  p.hp = 0;
  p.deaths++;
  p.respawnAt = now() + C.RESPAWN_MS;
  p.armor = 0;
  if (S.hasGems(mode) && p.gems > 0 && cfg.loss) {
    // spilled on the ground for anyone to grab: a share (loss > 0, in %) or a fixed number (loss < 0)
    const drop = cfg.loss > 0 ? Math.ceil((p.gems * cfg.loss) / 100) : Math.min(p.gems, -cfg.loss);
    p.gems -= drop;
    dropGems(p.x, p.y, drop);
  }
  dropFlag(p);
  p.streak = 0;
  const killer = killerId && killerId !== p.id ? players.get(killerId) : null;
  let multi = 0, streak = 0, fb = 0, rv = 0, ks = 0;
  const king = crownHolder();
  if (killer && !(S.isTeamMode(mode) && killer.team === p.team)) {
    if (!firstBlood) { firstBlood = true; fb = 1; }
    if (killer.lastKilledBy === p.id) { rv = 1; killer.lastKilledBy = 0; } // payback
    if (king === p) ks = 1; // took down the leader
    killer.kills++;
    const t = now();
    killer.multi = t - (killer.lastKillAt || 0) < 4000 ? (killer.multi || 1) + 1 : 1;
    killer.lastKillAt = t;
    killer.streak = (killer.streak || 0) + 1;
    multi = killer.multi; streak = killer.streak;
    rageKill(killer);
  }
  p.lastKilledBy = killer ? killer.id : 0;
  broadcast({ t: 'kill', k: killer ? killer.id : 0, v: p.id, w: weapon, m: multi, s: streak, fb, rv, ks });
}

// Remove terrain only (digging, laser burn): no damage, no knockback.
function carveOnly(x, y, radius, kind) {
  x = Math.round(x); y = Math.round(y);
  terrain.carve(x, y, radius);
  carves.push([x, y, radius]);
  broadcast({ t: 'boom', x, y, r: radius, k: kind });
}

function explode(x, y, radius, damage, ownerId, weapon, kind) {
  x = Math.round(x); y = Math.round(y);
  terrain.carve(x, y, radius);
  carves.push([x, y, radius]);

  const reach = radius * 1.5;
  for (const g of gems) {
    if (g.embedded) continue;
    const d = Math.hypot(g.x - x, g.y - y);
    if (d < reach && d > 0.5) { const f = (1 - d / reach) * (150 + radius * 8); g.vx += ((g.x - x) / d) * f; g.vy += ((g.y - y) / d) * f - 60; g.chute = false; } // a blast shreds the parachute
  }
  for (const b of barrels) if (!b.boomAt && Math.hypot(b.x - x, b.y - y) < radius + 12) igniteBarrel(b, ownerId, 130 + Math.random() * 90); // chain reaction
  for (const s of sentries) { const d = Math.max(0, Math.hypot(s.x - x, s.y - 6 - y) - 8); if (d < reach) damageSentry(s, damage * (1 - d / reach) * 1.2, ownerId); }
  if (rollers.length) pushRollers(x, y, reach * 1.2, 180 + radius * 9, ownerId);
  const hits = [];
  const owner = players.get(ownerId);
  for (const p of players.values()) {
    if (!p.alive) continue;
    const dx = p.x - x, dy = p.y - y;
    const dist = Math.hypot(dx, dy);
    const d = Math.max(0, dist - C.PLAYER_R);
    if (d >= reach) continue;
    const f = 1 - d / reach;
    let dmg = Math.round(damage * f);
    if (p.id === ownerId) dmg = Math.round(dmg * 0.6);
    const shielded = dist > C.PLAYER_R + 4 && (bubbleOn(p) || deflects(p, x, y)); // a blast right on you gets through
    if (shielded && !bubbleOn(p)) dmg = Math.round(dmg * 0.2);
    if (now() - p.spawnedAt < 1500) dmg = 0; // spawn protection
    if (S.isTeamMode(mode) && !cfg.ff && owner && owner !== p && owner.team === p.team) dmg = 0;
    const nx = dist > 0.5 ? dx / dist : 0, ny = dist > 0.5 ? dy / dist : -1;
    const kb = (120 + radius * 9) * f * (shielded ? 0.35 : 1);
    hits.push({ p, dmg, vx: nx * kb, vy: ny * kb - 80 * f });
  }
  broadcast({ t: 'boom', x, y, r: radius, k: kind || 0, h: hits.filter((h) => h.dmg > 0).map((h) => [h.p.id, h.dmg]) });
  for (const h of hits) impact(h.p, h.vx, h.vy, h.dmg, ownerId, weapon);
}

// Knockback + damage. Humans move themselves, so they get told; bots are pushed directly.
function impact(p, vx, vy, dmg, ownerId, weapon) {
  if (p.bot && p.body) { p.body.vx += vx; p.body.vy += vy; p.body.jumpLock = 0.1; }
  send(p, { t: 'hit', vx, vy, d: dmg });
  hurt(p, dmg, ownerId, weapon);
}
