// Shrapnel server – Firing weapons: projectiles and the instant weapons (rail, tesla, teleport...).
'use strict';

const WEAPON_BY_KEY = Object.fromEntries(WEAPONS.map((w) => [w.key, w]));
function spawnProjectile(o) {
  // terrain bounces before blowing up, and bounciness, come from the weapon (tunable) unless given
  const w = WEAPON_BY_KEY[o.weapon];
  if (w && o.bouncesLeft === undefined && o.contact) o.bouncesLeft = w.bounces || 0;
  if (w && o.bounce === undefined && w.bounce !== undefined) o.bounce = w.bounce;
  o.id = nextProjId++;
  o.age = 0;
  projectiles.push(o);
  return o;
}

function handleFire(p, msg) {
  if (!p.alive) return;
  const w = WEAPONS[msg.w | 0];
  if (!w || !canUse(p, msg.w | 0)) return;
  const t = now();
  const last = p.lastFire[msg.w | 0] || 0;
  if (t - last < w.cooldown * 1000 * 0.85 * (event && event.k === 'frenzy' ? 0.5 : 1)) return;
  p.lastFire[msg.w | 0] = t;

  const ang = Number(msg.a) || 0;
  const power = Math.max(0, Math.min(1, Number(msg.p) || 0));
  // trust the client's position if it is near what we last heard
  let ox = Number(msg.x), oy = Number(msg.y);
  if (!isFinite(ox) || !isFinite(oy) || Math.hypot(ox - p.x, oy - p.y) > 80) { ox = p.x; oy = p.y; }
  const dx = Math.cos(ang), dy = Math.sin(ang);
  const sx = ox + dx * (C.PLAYER_R + 4), sy = oy + dy * (C.PLAYER_R + 4);

  if (w.key === 'shotgun') {
    for (let i = 0; i < w.pellets; i++) {
      const a = ang + (Math.random() - 0.5) * 2 * w.spread;
      const sp = w.speed * rand(0.9, 1.05);
      spawnProjectile({ type: 'pellet', x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, owner: p.id, grav: w.grav, contact: true, radius: w.radius, damage: w.damage, weapon: w.key, life: w.life });
    }
    broadcast({ t: 'fx', k: 'shot', x: sx, y: sy, a: ang });
    return;
  }

  const wi = msg.w | 0;
  if (w.mag) { // weapons that overheat: every shot adds heat, a full bar locks them until they cool
    if (p.locked[wi]) return;
    p.heat[wi] = Math.min(1, (p.heat[wi] || 0) + 1 / w.mag);
    p.heatIdle[wi] = 0;
    if (p.heat[wi] >= 1) p.locked[wi] = true;
  }

  if (w.key === 'mg') {
    const a = ang + (Math.random() - 0.5) * 2 * w.spread;
    spawnProjectile({ type: 'bullet', x: sx, y: sy, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, owner: p.id, grav: w.grav, contact: true, radius: w.radius, damage: w.damage, weapon: w.key, life: w.life });
    broadcast({ t: 'fx', k: 'mg', x: sx, y: sy, a: ang });
    return;
  }

  if (w.key === 'sniper') {
    spawnProjectile({ type: 'slug', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, grav: w.grav, contact: true, radius: w.radius, damage: w.damage, head: w.head, weapon: w.key, life: w.range / w.speed });
    broadcast({ t: 'fx', k: 'snipe', x: sx, y: sy, a: ang, id: p.id });
    return;
  }

  if (w.key === 'rockets') {
    const a = ang + (Math.random() - 0.5) * 2 * w.spread;
    spawnProjectile({ type: 'mini', x: sx, y: sy, vx: Math.cos(a) * w.speed, vy: Math.sin(a) * w.speed, owner: p.id, grav: w.grav, contact: true, radius: w.radius, damage: w.damage, weapon: w.key, life: w.life });
    broadcast({ t: 'fx', k: 'pod', x: sx, y: sy, a: ang });
    return;
  }

  if (w.key === 'missile') {
    spawnProjectile({ type: 'missile', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: 0, contact: true, fuel: w.fuel, turn: w.turn * (cfg.mturn || 1), maxSpeed: w.maxSpeed });
    broadcast({ t: 'fx', k: 'launch', x: sx, y: sy, a: ang });
    return;
  }

  // cursor (airstrike / teleport target): sent with the shot, else the last one we heard
  const tx = isFinite(msg.mx) ? Number(msg.mx) : p.cursorX ?? ox, ty = isFinite(msg.my) ? Number(msg.my) : p.cursorY ?? oy;
  if (w.key === 'rail') { fireRail(p, w, sx, sy, dx, dy); return; }
  if (w.key === 'bubble') { p.bubbleUntil = t + w.dur * 1000; broadcast({ t: 'fx', k: 'bubble', id: p.id, x: Math.round(p.x), y: Math.round(p.y) }); return; }
  if (w.hold) return; // deflector / scutum: held, see the 'shield' message
  if (w.key === 'berserk') { startBerserk(p, w); return; }
  if (w.key === 'lance') { startLance(p, w, ang); return; }
  if (w.key === 'tesla') { fireTesla(p, w, sx, sy, ang); return; }
  if (w.key === 'teleport') { teleport(p, w, tx, ty); return; }
  if (w.key === 'airstrike') {
    const ax = Math.max(40, Math.min(C.MAP_W - 40, tx));
    for (let i = 0; i < w.bombs; i++) {
      const bx = ax + (i - (w.bombs - 1) / 2) * 30 + rand(-6, 6);
      spawnProjectile({ type: 'bomb', x: bx - 85, y: -420 - i * 60, vx: 50, vy: 120, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: w.grav, contact: true, life: w.life });
    }
    broadcast({ t: 'fx', k: 'airstrike', x: Math.round(ax), id: p.id });
    return;
  }
  if (w.key === 'drill') {
    spawnProjectile({ type: 'drill', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: w.grav, contact: true, drillT: 0, carveAcc: 0, life: w.life });
    broadcast({ t: 'fx', k: 'launch', x: sx, y: sy, a: ang });
    return;
  }
  if (w.key === 'ricochet') {
    spawnProjectile({ type: 'ricochet', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage, grav: w.grav, life: w.life, bounces: 0 });
    broadcast({ t: 'fx', k: 'ricochet', x: sx, y: sy, a: ang });
    return;
  }
  if (w.key === 'caltrops') {
    for (let i = 0; i < w.count; i++) {
      const a = ang + rand(-0.45, 0.45), s = w.speed * rand(0.45, 1.05);
      spawnProjectile({ type: 'spike', x: sx, y: sy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, owner: p.id, weapon: w.key, damage: w.damage, grav: w.grav, bounce: w.bounce, life: w.life * rand(0.85, 1.1) });
    }
    broadcast({ t: 'fx', k: 'throw', x: sx, y: sy, a: ang });
    return;
  }
  if (w.key === 'boomerang') {
    spawnProjectile({ type: 'boomerang', x: sx, y: sy, vx: dx * w.speed, vy: dy * w.speed, owner: p.id, weapon: w.key, damage: w.damage, grav: 0, bounce: w.bounce, life: w.life, hit: new Set(), spin: dx >= 0 ? 1 : -1 });
    broadcast({ t: 'fx', k: 'throw', x: sx, y: sy, a: ang });
    return;
  }

  const sp = w.minSpeed + (w.maxSpeed - w.minSpeed) * power;
  const base = { x: sx, y: sy, vx: dx * sp, vy: dy * sp, owner: p.id, weapon: w.key, radius: w.radius, damage: w.damage };
  if (w.key === 'mine') {
    const mine = projectiles.filter((q) => q.type === 'mine' && q.owner === p.id && !q.dead);
    if (mine.length >= w.max) detonate(mine[0]); // too many: the oldest goes off
    spawnProjectile(Object.assign(base, { type: 'mine', grav: w.grav, bounce: w.bounce, stick: true, life: w.life }));
  } else if (w.key === 'sticky') spawnProjectile(Object.assign(base, { type: 'sticky', grav: w.grav, stick: true, stickPlayers: true, fuse: w.fuse }));
  else if (w.key === 'vortex') spawnProjectile(Object.assign(base, { type: 'vortex', grav: w.grav, bounce: w.bounce, fuse: w.fuse }));
  else if (w.key === 'mudball') spawnProjectile(Object.assign(base, { type: 'mudball', grav: w.grav, contact: true, armAt: 0.04 }));
  else if (w.key === 'hopper') spawnProjectile(Object.assign(base, { type: 'hopper', grav: w.grav, hops: 0, life: w.life }));
  else if (w.key === 'dynamite') spawnProjectile(Object.assign(base, { type: 'dynamite', grav: w.grav, bounce: w.bounce, fuse: w.fuse }));
  if (w.key === 'bazooka') spawnProjectile(Object.assign(base, { type: 'rocket', grav: w.grav, contact: true }));
  else if (w.key === 'grenade') spawnProjectile(Object.assign(base, { type: 'grenade', grav: w.grav, bounce: w.bounce, fuse: w.fuse }));
  else if (w.key === 'molotov') spawnProjectile(Object.assign(base, { type: 'molotov', grav: w.grav, contact: true, armAt: 0.05 }));
  else if (w.key === 'napalm') spawnProjectile(Object.assign(base, { type: 'napalm', grav: w.grav, contact: true, armAt: 0.05 }));
  else if (w.key === 'cluster') spawnProjectile(Object.assign(base, { type: 'cluster', grav: w.grav, bounce: w.bounce, fuse: w.fuse }));
  else if (w.key === 'axe') spawnProjectile(Object.assign(base, { type: 'axe', grav: w.grav, bounce: w.bounce, stick: true, life: w.life, head: w.head, knock: w.knock }));
  broadcast({ t: 'fx', k: w.key === 'bazooka' ? 'launch' : 'throw', x: sx, y: sy, a: ang });
}

// Railgun: pierces terrain (thin tunnel) and every player on the line; each one pierced softens the hit.
function fireRail(p, w, sx, sy, dx, dy) {
  let ex = sx, ey = sy, mult = 1, lastHole = -99;
  const holes = [], hitIds = new Set(), sh = shieldUsers();
  rail: for (let t = 0; t <= w.range; t += 3) {
    const x = sx + dx * t, y = sy + dy * t;
    ex = x; ey = y;
    if (y > C.WATER_Y || x < -20 || x > C.MAP_W + 20 || y < -200) break;
    for (const q of sh) if (q !== p && Math.hypot(q.x - x, q.y - y) < shieldR(q) && shieldBlocks(q, sx, sy)) { shieldHit(q, x, y, 0.25); break rail; }
    if (terrain.matAt(x, y) === 2 && terrain.solid(x, y)) break; // steel stops it
    if (barrels.length) { const bb = barrelAt(x, y, 2); if (bb) igniteBarrel(bb, p.id, 40); }
    if (sentries.length) { const st = sentryAt(x, y, 1); if (st && !hitIds.has('s' + st.id)) { hitIds.add('s' + st.id); damageSentry(st, w.damage * mult, p.id); } }
    if (terrain.solid(x, y)) { if (!holes.length) mult *= 0.6; if (t - lastHole >= 9 && holes.length < 60) { lastHole = t; holes.push([Math.round(x), Math.round(y)]); } } // through rock it loses punch
    for (const q of players.values()) {
      if (q === p || !q.alive || hitIds.has(q.id)) continue;
      if (Math.hypot(q.x - x, q.y - y) > C.PLAYER_R + 3) continue;
      hitIds.add(q.id);
      const dmg = now() - q.spawnedAt < 1500 ? 0 : Math.round(w.damage * mult);
      mult *= 0.8;
      broadcast({ t: 'boom', x: Math.round(q.x), y: Math.round(q.y), r: 0, k: 4, h: dmg > 0 ? [[q.id, dmg]] : [] });
      impact(q, dx * 160, dy * 160 - 40, dmg, p.id, 'rail');
    }
  }
  for (const [x, y] of holes) { terrain.carve(x, y, w.hole); carves.push([x, y, w.hole]); }
  broadcast({ t: 'fx', k: 'rail', x: Math.round(sx), y: Math.round(sy), ex: Math.round(ex), ey: Math.round(ey), id: p.id, holes, r: w.hole });
  impact(p, -dx * 120, -dy * 90, 0, p.id, 'rail'); // recoil
}

// Tesla: lightning to the nearest enemy in sight, then on to more nearby; misses crackle into the ground.
function fireTesla(p, w, sx, sy, ang) {
  const pts = [[Math.round(sx), Math.round(sy)]], hit = new Set([p.id]);
  let fx = sx, fy = sy, dmg = w.damage, range = w.range;
  for (let n = 0; n <= w.chain; n++) {
    let best = null, bd = range;
    for (const q of players.values()) {
      if (hit.has(q.id) || !q.alive) continue;
      if (S.isTeamMode(mode) && !cfg.ff && q.team === p.team) continue;
      const d = Math.hypot(q.x - fx, q.y - fy);
      if (n === 0) { // the first jump goes roughly where we aim
        let da = Math.abs(Math.atan2(q.y - sy, q.x - sx) - ang); if (da > Math.PI) da = 2 * Math.PI - da;
        if (da > 0.9) continue;
      }
      if (d < bd && !terrain.raycast(fx, fy, q.x, q.y, 4, C.PLAYER_R + 1)) { bd = d; best = q; }
    }
    if (!best) break;
    if (shieldBlocks(best, fx, fy)) { // the arc splashes on the shield
      const d = Math.hypot(best.x - fx, best.y - fy) || 1, r = shieldR(best);
      const hx = best.x - ((best.x - fx) / d) * r, hy = best.y - ((best.y - fy) / d) * r;
      pts.push([Math.round(hx), Math.round(hy)]);
      shieldHit(best, hx, hy, 0.15);
      break;
    }
    hit.add(best.id);
    pts.push([Math.round(best.x), Math.round(best.y)]);
    const d = now() - best.spawnedAt < 1500 ? 0 : Math.round(dmg);
    const ux = (best.x - fx) / (bd || 1), uy = (best.y - fy) / (bd || 1);
    broadcast({ t: 'boom', x: Math.round(best.x), y: Math.round(best.y), r: 0, k: 4, h: d > 0 ? [[best.id, d]] : [] });
    impact(best, ux * 90, uy * 90 - 60, d, p.id, 'tesla');
    fx = best.x; fy = best.y; dmg *= 0.7; range = w.chainRange;
  }
  if (pts.length === 1) { // nobody in reach: arc into whatever is in front
    let ex = sx, ey = sy;
    for (let t = 0; t < 130; t += 3) { ex = sx + Math.cos(ang) * t; ey = sy + Math.sin(ang) * t; if (terrain.solid(ex, ey)) break; }
    pts.push([Math.round(ex), Math.round(ey)]);
  }
  broadcast({ t: 'fx', k: 'tesla', pts, id: p.id });
}

// Teleport to the cursor if there's room there (and it's in range and above the water).
function teleport(p, w, tx, ty) {
  const d = Math.hypot(tx - p.x, ty - p.y);
  if (d > w.range) { tx = p.x + ((tx - p.x) / d) * w.range; ty = p.y + ((ty - p.y) / d) * w.range; }
  if (ty > C.WATER_Y - 12 || tx < 10 || tx > C.MAP_W - 10 || ty < 10) { send(p, { t: 'tp', fail: 1 }); p.lastFire[WEAPONS.indexOf(w)] = 0; return; }
  const free = (x, y) => !terrain.solid(x, y) && DIRS8.every(([a, b]) => !terrain.solid(x + a * (C.PLAYER_R + 1), y + b * (C.PLAYER_R + 1)));
  let ok = free(tx, ty);
  for (let k = 1; !ok && k <= 8; k++) for (const [a, b] of DIRS8) if (!ok && free(tx + a * k * 4, ty + b * k * 4)) { tx += a * k * 4; ty += b * k * 4; ok = true; }
  if (!ok) { send(p, { t: 'tp', fail: 1 }); p.lastFire[WEAPONS.indexOf(w)] = 0; return; }
  broadcast({ t: 'fx', k: 'tp', x: Math.round(p.x), y: Math.round(p.y), ex: Math.round(tx), ey: Math.round(ty), id: p.id });
  p.x = tx; p.y = ty; p.vx = 0; p.vy = 0;
  if (p.bot && p.body) { const b = p.body; b.x = tx; b.y = ty; b.vx = 0; b.vy = 0; Phys.resetRope(b); }
  p.rope = null;
  send(p, { t: 'tp', x: tx, y: ty });
}
