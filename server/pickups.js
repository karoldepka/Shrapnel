// Shrapnel server – Armor pickups and power-ups (Overdrive, Haste, Ghost).
'use strict';

function placeArmor() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(150, C.MAP_W - 150), y = terrain.surfaceBelow(x, terrain.underRoof(x, 60));
    if (y === null || terrain.solid(x, y - 14)) continue;
    armors.push({ id: nextArmorId++, x, y: y - 8, taken: 0 });
    return;
  }
}
function updateArmor() {
  const t = now();
  for (const a of armors) {
    if (a.taken) { if (t > a.taken) a.taken = 0; continue; }
    if (!terrain.solid(a.x, a.y + 9)) a.y += 2; // ground blown away: drop
    if (a.y > C.WATER_Y) { a.taken = t + 20000; a.y = (terrain.surfaceBelow(a.x, 60) || 400) - 8; continue; }
    for (const p of players.values()) {
      if (!p.alive || (p.armor || 0) >= 100 || Math.hypot(p.x - a.x, p.y - a.y) > 18) continue;
      p.armor = Math.min(100, (p.armor || 0) + 50);
      a.taken = t + 20000;
      broadcast({ t: 'fx', k: 'armor', x: a.x, y: a.y, id: p.id });
      break;
    }
  }
}

function placePower() {
  for (let tries = 0; tries < 200; tries++) {
    const x = rand(150, C.MAP_W - 150), y = terrain.surfaceBelow(x, terrain.underRoof(x, 60));
    if (y === null || terrain.solid(x, y - 16)) continue;
    powers.push({ id: nextPowerId++, x, y: y - 10, kind: POWER_KEYS[(Math.random() * POWER_KEYS.length) | 0], taken: 0 });
    return;
  }
}
function updatePowers() {
  const t = now();
  for (const p of players.values()) if (p.pw && (t > p.pwUntil || !p.alive)) p.pw = null;
  for (const a of powers) {
    if (a.taken) { if (t > a.taken) { a.taken = 0; a.kind = POWER_KEYS[(Math.random() * POWER_KEYS.length) | 0]; } continue; }
    if (!terrain.solid(a.x, a.y + 11)) a.y += 2;
    if (a.y > C.WATER_Y) { a.taken = t + 25000; a.y = (terrain.surfaceBelow(a.x, 60) || 400) - 10; continue; }
    for (const p of players.values()) {
      if (!p.alive || Math.hypot(p.x - a.x, p.y - a.y) > 18) continue;
      p.pw = a.kind; p.pwUntil = t + POWERS[a.kind].dur * 1000;
      a.taken = t + 25000;
      broadcast({ t: 'fx', k: 'power', x: a.x, y: a.y, id: p.id, kind: a.kind });
      break;
    }
  }
}
