// Shrapnel server – Hussar charge (lance) and Berserker rage.
'use strict';

// ---- Hussar charge
// The charger moves itself (shared physics: lanceT on the body), the server only checks who the lance
// or the charger's body runs into. Each victim is hit once per charge.
const LANCE = WEAPONS.findIndex((w) => w.key === 'lance');
const lanceOn = (p) => p.alive && p.lanceUntil > now();
function startLance(p, w, ang) {
  p.lanceDir = Math.cos(ang) >= 0 ? 1 : -1;
  p.lanceUntil = now() + w.dur * 1000 + 150; // a little slack for the charger's lag
  p.lanceHit = new Set();
  p.facing = p.lanceDir;
  if (p.bot && p.body) { p.body.lanceT = w.dur; p.body.lanceDir = p.lanceDir; p.body.lanceSpeed = w.speed; }
  broadcast({ t: 'fx', k: 'lance', id: p.id, x: Math.round(p.x), y: Math.round(p.y), f: p.lanceDir });
}
function updateLances() {
  const w = WEAPONS[LANCE];
  for (const p of players.values()) {
    if (!lanceOn(p)) continue;
    const dir = p.lanceDir, tipX = p.x + dir * w.reach, tipY = p.y;
    for (const q of players.values()) {
      if (q === p || !q.alive || p.lanceHit.has(q)) continue;
      if (S.isTeamMode(mode) && !cfg.ff && q.team === p.team) continue;
      // nearest point on the lance, from the charger's middle to the tip (covers body to body too)
      const along = Math.max(0, Math.min(w.reach, (q.x - p.x) * dir));
      if (Math.hypot(q.x - (p.x + dir * along), q.y - tipY) > C.PLAYER_R + 5) continue;
      p.lanceHit.add(q);
      const dmg = deflects(q, p.x, p.y) ? Math.round(w.damage * 0.2) : w.damage; // a shield turned toward the charge blunts it
      broadcast({ t: 'fx', k: 'lancehit', x: Math.round(q.x), y: Math.round(q.y), id: p.id, f: dir });
      impact(q, dir * w.knock, -230, dmg, p.id, w.key);
    }
    for (const s of sentries) {
      if (s.dead || p.lanceHit.has(s) || Math.hypot(s.x - tipX, s.y - 6 - tipY) > 14) continue;
      p.lanceHit.add(s);
      damageSentry(s, w.damage, p.id);
      broadcast({ t: 'fx', k: 'lancehit', x: Math.round(s.x), y: Math.round(s.y - 6), id: p.id, f: dir });
    }
    for (const b of barrels) if (!b.boomAt && Math.hypot(b.x - tipX, b.y - tipY) < 14) igniteBarrel(b, p.id, 80);
  }
}

// ---- Bonus stats
// Temporary bonuses on a player: extra HP per second and a damage multiplier. So far they come from the
// Berserker: +regen HP/s and +rage (5%) damage for every second it has been running. When the rage ends
// the damage it built up is kept (bersKeep) until the player's next kill (or death).
const BERSERK = WEAPONS.findIndex((w) => w.key === 'berserk');
const berserkOn = (p) => p.alive && p.bersUntil > now();
function startBerserk(p, w) {
  p.bersStart = now(); p.bersUntil = p.bersStart + w.dur * 1000;
  broadcast({ t: 'fx', k: 'berserk', id: p.id, x: Math.round(p.x), y: Math.round(p.y) });
}
function bonusStats(p) {
  const b = { regen: 0, dmg: 1 };
  const keep = p.alive && p.bersKeep > 1 ? p.bersKeep : 1;
  if (berserkOn(p)) {
    const w = WEAPONS[BERSERK];
    b.regen += w.regen;
    b.dmg *= Math.max(keep, 1 + (w.rage * (now() - p.bersStart)) / 1000); // a new rage never drops below what is kept
  } else b.dmg *= keep;
  return b;
}
// a kill after the rage uses up the kept bonus
function rageKill(killer) {
  if (killer.bersKeep > 1 && !berserkOn(killer)) {
    killer.bersKeep = 1;
    send(killer, { t: 'fx', k: 'ragespent', x: Math.round(killer.x), y: Math.round(killer.y) });
  }
}
function updateBonuses(dt) {
  const t = now(), w = WEAPONS[BERSERK];
  for (const p of players.values()) {
    if (!p.alive) continue;
    if (p.bersUntil && t >= p.bersUntil) { // rage over: lock in the damage it built up
      p.bersKeep = Math.max(p.bersKeep || 1, 1 + (w.rage * (p.bersUntil - p.bersStart)) / 1000);
      p.bersUntil = 0;
    }
    const b = bonusStats(p), max = p.maxHp || C.MAX_HP;
    if (b.regen && p.hp < max) p.hp = Math.min(max, p.hp + b.regen * dt);
  }
}
