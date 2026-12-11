// Shrapnel server – Digging, and moving projectiles: missiles, bullets, mines, boomerangs, axes, vortexes; weapon heat; health regen.
'use strict';

const DIG_RADIUS = 10;
function updateDigging(dt) {
  for (const p of players.values()) {
    if (!p.bot || !p.alive || !p.digOn) continue; // humans dig client-side and send 'dg'
    const dm = p.mods ? p.mods.dig : 1; // the build's digging speed (0 = can't dig)
    if (dm <= 0) continue;
    p.digT = (p.digT || 0) + dt;
    if (p.digT < 0.07 / dm) continue;
    p.digT = 0;
    const { x, y } = Phys.digPoint(p, p.aim);
    if (terrain.circleHit(x, y, DIG_RADIUS)) carveOnly(x, y, DIG_RADIUS, 3);
  }
}

// Guided missile: turn (rate-limited) toward the owner's cursor while it has fuel.
function steerMissile(pr, dt) {
  if (pr.age >= pr.fuel) { detonate(pr); return; }
  const owner = players.get(pr.owner);
  let ang = Math.atan2(pr.vy, pr.vx);
  if (owner && owner.alive && owner.cursorX !== undefined) {
    const want = Math.atan2(owner.cursorY - pr.y, owner.cursorX - pr.x);
    let diff = want - ang;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const maxTurn = pr.turn * dt;
    ang += Math.max(-maxTurn, Math.min(maxTurn, diff));
  }
  const sp = Math.min(pr.maxSpeed, Math.hypot(pr.vx, pr.vy) + 260 * dt);
  pr.vx = Math.cos(ang) * sp;
  pr.vy = Math.sin(ang) * sp;
}

// A bullet: full damage on a direct hit (no splash), and only chips a tiny hole in rock.
function bulletHit(pr, victim) {
  pr.dead = true;
  const x = Math.round(pr.x), y = Math.round(pr.y);
  if (victim) {
    let dmg = now() - victim.spawnedAt < 1500 ? 0 : pr.damage;
    // sniper headshot: the slug passes above the shoulders
    if (pr.head && dmg > 0 && pr.y < victim.y - 2.5) { dmg = Math.round(dmg * pr.head); broadcast({ t: 'fx', k: 'head', x, y, id: victim.id, by: pr.owner }); }
    broadcast({ t: 'boom', x, y, r: 0, k: 4, h: dmg > 0 ? [[victim.id, dmg]] : [] });
    const sp = Math.hypot(pr.vx, pr.vy) || 1;
    impact(victim, (pr.vx / sp) * 45, (pr.vy / sp) * 45 - 10, dmg, pr.owner, pr.weapon);
  } else {
    terrain.carve(x, y, pr.radius);
    carves.push([x, y, pr.radius]);
    broadcast({ t: 'boom', x, y, r: pr.radius, k: 4 });
  }
}

function updateHeat(dt) {
  for (const p of players.values()) {
    for (const k in p.heat) {
      if (!p.heat[k]) continue;
      p.heatIdle[k] = (p.heatIdle[k] || 0) + dt;
      if (p.heatIdle[k] > 0.25) p.heat[k] = Math.max(0, p.heat[k] - WEAPONS[k].cool * dt);
      if (p.locked[k] && p.heat[k] < 0.3) p.locked[k] = false;
    }
  }
}

// health regeneration (if enabled) a few seconds after the last hit
function updateRegen(dt) {
  if (!cfg.regen) return;
  const t = now();
  for (const p of players.values()) {
    const mx = p.maxHp || C.MAX_HP, rg = cfg.regen + (p.mods ? p.mods.regen : 0);
    if (p.alive && rg > 0 && p.hp < mx && t - (p.lastHurtAt || 0) > 4000) p.hp = Math.min(mx, p.hp + rg * dt);
  }
}

function detonate(pr, victim) {
  if (pr.type === 'bullet' || pr.type === 'slug') { bulletHit(pr, victim); return; }
  if (pr.type === 'molotov') { shatterMolotov(pr, victim); return; }
  if (pr.type === 'napalm') { burstNapalm(pr, victim); return; }
  if (pr.type === 'vortex' && !pr.pulling) { // open the vortex instead of exploding
    pr.pulling = true; pr.fuse = 0; pr.vx = 0; pr.vy = 0; pr.grav = 0; pr.pullT = 0; pr.flag = 1;
    broadcast({ t: 'fx', k: 'vortex', x: Math.round(pr.x), y: Math.round(pr.y) });
    return;
  }
  if (pr.type === 'boomerang' || pr.type === 'spike' || pr.type === 'axe') { pr.dead = true; return; }
  if (pr.type === 'mudball') {
    pr.dead = true;
    const x = Math.round(pr.x - pr.vx * 0.01), y = Math.round(pr.y - pr.vy * 0.01), r = WEAPONS[MUD].radius;
    terrain.fill(x, y, r);
    carves.push([x, y, -r]);
    broadcast({ t: 'fx', k: 'mud', x, y, r });
    return;
  }
  if (pr.type === 'ricochet') { bulletHit(pr, victim); return; }
  if (pr.type === 'hopper') { const w = WEAPONS[HOPPER]; pr.dead = true; explode(pr.x, pr.y, w.finalRadius, w.finalDamage, pr.owner, 'hopper', 0); return; }
  pr.dead = true;
  explode(pr.x, pr.y, pr.radius, pr.damage, pr.owner, pr.weapon, pr.type === 'pellet' ? 1 : pr.type === 'mini' ? 6 : 0);
  if (pr.type === 'cluster') {
    const w = WEAPONS[3];
    for (let i = 0; i < w.bomblets; i++) {
      const a = -Math.PI / 2 + rand(-1.1, 1.1);
      const sp = rand(220, 420);
      spawnProjectile({ type: 'bomblet', x: pr.x, y: pr.y - 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, owner: pr.owner, grav: 1, contact: true, radius: w.bombletRadius, damage: w.bombletDamage, weapon: 'cluster', armAt: 0.12 });
    }
  }
}

function updateProjectiles(dt) {
  const shields = shieldUsers();
  for (const pr of projectiles) {
    if (pr.dead) continue;
    pr.age += dt;
    if (pr.fuse && pr.age >= pr.fuse) { detonate(pr); continue; }
    if (pr.life && pr.age >= pr.life) { if (pr.type === 'drill' || pr.type === 'hopper') detonate(pr); else pr.dead = true; continue; }
    if (pr.type === 'missile') { steerMissile(pr, dt); if (pr.dead) continue; }
    if (pr.pulling) { updateVortex(pr, dt); continue; }
    if (pr.type === 'mine' && pr.stuck && pr.age > WEAPONS[MINE].arm) {
      pr.flag = 2; // armed
      for (const q of players.values()) {
        if (!q.alive || q.id === pr.owner || (S.isTeamMode(mode) && !cfg.ff && players.get(pr.owner)?.team === q.team)) continue;
        if (Math.hypot(q.x - pr.x, q.y - pr.y) < WEAPONS[MINE].trigger) { broadcast({ t: 'fx', k: 'beep', x: pr.x, y: pr.y }); detonate(pr); break; }
      }
      if (pr.dead) continue;
    }
    if (pr.att) { // stuck to a player
      const q = players.get(pr.att);
      if (q && q.alive) { pr.x = q.x + pr.ax; pr.y = q.y + pr.ay; pr.vx = q.vx; pr.vy = q.vy; continue; }
      pr.att = 0; pr.flag = 0; pr.stuck = false;
    }
    if (pr.stuck) {
      if (terrain.circleHit(pr.x, pr.y, 5)) { pr.vx = 0; pr.vy = 0; continue; }
      pr.stuck = false; // the ground went away: fall again
      if (pr.type === 'axe') { pr.spent = true; pr.flag = 0; }
    }
    if (pr.type === 'boomerang') steerBoomerang(pr, dt);
    if (pr.dead) continue;
    pr.vy += C.GRAVITY * pr.grav * dt;
    if (pr.grav >= 0.9) pr.vx += wind * dt; // wind pushes everything thrown or lobbed
    const dist = Math.hypot(pr.vx, pr.vy) * dt;
    const steps = Math.max(1, Math.ceil(dist / 2));
    const sx = (pr.vx * dt) / steps, sy = (pr.vy * dt) / steps;
    for (let i = 0; i < steps; i++) {
      const nx = pr.x + sx, ny = pr.y + sy;
      if (shields.length && shieldProjectile(pr, nx, ny, shields)) break;
      if (sentries.length && pr.age > 0.02 && (pr.contact || pr.type === 'ricochet' || (pr.type === 'axe' && !pr.spent))) {
        const st = sentryAt(nx, ny, 1);
        if (st && st.id !== pr.sentry) {
          pr.x = nx; pr.y = ny;
          if (pr.type === 'bullet' || pr.type === 'slug' || pr.type === 'ricochet' || pr.type === 'axe') damageSentry(st, pr.damage, pr.owner);
          if (pr.type === 'axe') { axeGlance(pr); broadcast({ t: 'fx', k: 'bounce', x: Math.round(nx), y: Math.round(ny) }); break; }
          detonate(pr); break;
        }
      }
      if (barrels.length && pr.type !== 'spike' && pr.age > 0.05) { // shooting a barrel sets it off
        const bb = barrelAt(nx, ny, 1);
        if (bb) {
          igniteBarrel(bb, pr.owner, 60);
          if (pr.contact || pr.type === 'ricochet') { pr.x = nx; pr.y = ny; detonate(pr); break; }
        }
      }
      if (pr.stickPlayers && pr.age > 0.12) {
        for (const q of players.values()) {
          if (!q.alive || (q.id === pr.owner && pr.age < 0.4)) continue;
          if (Math.hypot(q.x - nx, q.y - ny) < C.PLAYER_R + 3) { pr.att = q.id; pr.ax = nx - q.x; pr.ay = ny - q.y; pr.flag = 3; broadcast({ t: 'fx', k: 'stick', x: nx, y: ny }); break; }
        }
        if (pr.att) break;
      }
      if (pr.type === 'ricochet' || pr.type === 'spike') { // hits players (the owner too, after a moment)
        let victim = null;
        for (const q of players.values()) {
          if (!q.alive || (q.id === pr.owner && pr.age < (pr.type === 'spike' ? 0.8 : 0.15))) continue;
          if (Math.hypot(q.x - nx, q.y - ny) < C.PLAYER_R + (pr.type === 'spike' ? 2 : 2.5)) { victim = q; break; }
        }
        if (victim) {
          pr.x = nx; pr.y = ny;
          if (pr.type === 'spike') {
            pr.dead = true;
            const dmg = now() - victim.spawnedAt < 1500 || (S.isTeamMode(mode) && !cfg.ff && players.get(pr.owner)?.team === victim.team && victim.id !== pr.owner) ? 0 : pr.damage;
            broadcast({ t: 'boom', x: Math.round(nx), y: Math.round(ny), r: 0, k: 4, h: dmg > 0 ? [[victim.id, dmg]] : [] });
            impact(victim, 0, -90, dmg, pr.owner, 'caltrops');
          } else detonate(pr, victim);
          break;
        }
      }
      if (pr.type === 'boomerang') {
        for (const q of players.values()) {
          if (!q.alive || q.id === pr.owner || pr.hit.has(q.id)) continue;
          if (Math.hypot(q.x - nx, q.y - ny) > C.PLAYER_R + 5) continue;
          pr.hit.add(q.id);
          const dmg = now() - q.spawnedAt < 1500 ? 0 : pr.damage, sp = Math.hypot(pr.vx, pr.vy) || 1;
          broadcast({ t: 'boom', x: Math.round(q.x), y: Math.round(q.y), r: 0, k: 4, h: dmg > 0 ? [[q.id, dmg]] : [] });
          impact(q, (pr.vx / sp) * 120, (pr.vy / sp) * 120 - 50, dmg, pr.owner, 'boomerang');
        }
      }
      if (pr.type === 'axe' && !pr.spent) {
        const own = players.get(pr.owner);
        let victim = null;
        for (const q of players.values()) {
          if (!q.alive || (q.id === pr.owner && pr.age < 0.4)) continue;
          if (q.id !== pr.owner && own && S.isTeamMode(mode) && !cfg.ff && q.team === own.team) continue; // flies past teammates
          if (Math.hypot(q.x - nx, q.y - ny) < C.PLAYER_R + 4) { victim = q; break; }
        }
        if (victim) { pr.x = nx; pr.y = ny; axeHit(pr, victim); break; }
      }
      if (pr.type === 'drill' && terrain.solid(nx, ny) && terrain.matAt(nx, ny) < 2) { // bore on through soil and stone
        pr.drillT += dt / steps; pr.carveAcc += Math.hypot(sx, sy);
        if (pr.carveAcc >= 7) { pr.carveAcc = 0; carveOnly(nx, ny, 9, 3); }
        if (pr.drillT >= WEAPONS[DRILL].drill) { pr.x = nx; pr.y = ny; detonate(pr); break; }
        pr.x = nx; pr.y = ny; continue;
      }
      if (pr.contact && pr.age > (pr.armAt || 0)) {
        let hitPlayer = null;
        for (const p of players.values()) {
          if (!p.alive) continue;
          if (p.id === pr.owner && pr.age < 0.25) continue;
          if (Math.hypot(p.x - nx, p.y - ny) < C.PLAYER_R + (pr.type === 'slug' ? 2 : 3)) { hitPlayer = p; break; }
        }
        if (hitPlayer) { pr.x = nx; pr.y = ny; detonate(pr, hitPlayer); break; }
      }
      if (terrain.solid(nx, ny)) {
        if (pr.contact && pr.bouncesLeft > 0) { // set to bounce off the terrain a few times before it goes off
          pr.bouncesLeft--;
          const n = terrain.normalAt(nx, ny, 4), vn = pr.vx * n.x + pr.vy * n.y, e = pr.bounce ?? 0.5;
          if (vn < 0) { pr.vx -= (1 + e) * vn * n.x; pr.vy -= (1 + e) * vn * n.y; }
          for (let k = 0; k < 6 && terrain.solid(pr.x, pr.y); k++) { pr.x += n.x * 2; pr.y += n.y * 2; }
          broadcast({ t: 'fx', k: 'bounce', x: Math.round(nx), y: Math.round(ny) });
          break;
        }
        if (pr.contact) { pr.x = nx; pr.y = ny; detonate(pr); break; }
        if (pr.type === 'ricochet' || pr.type === 'hopper') {
          const n = terrain.normalAt(nx, ny, 4);
          if (pr.type === 'ricochet') {
            if (++pr.bounces > WEAPONS[RICOCHET].bounces) { pr.x = nx; pr.y = ny; detonate(pr); break; }
            const vn = pr.vx * n.x + pr.vy * n.y;
            if (vn < 0) { const e = pr.bounce ?? 1; pr.vx -= (1 + e) * vn * n.x; pr.vy -= (1 + e) * vn * n.y; }
            broadcast({ t: 'fx', k: 'bounce', x: Math.round(nx), y: Math.round(ny) });
          } else {
            const w = WEAPONS[HOPPER];
            explode(nx, ny, w.radius, w.damage, pr.owner, 'hopper', 1);
            if (++pr.hops >= w.hops) { pr.x = nx; pr.y = ny; detonate(pr); break; }
            const dir = pr.vx >= 0 ? 1 : -1;
            pr.vx = dir * rand(140, 200) + n.x * 60; pr.vy = -rand(330, 400);
          }
          for (let k = 0; k < 6 && terrain.solid(pr.x, pr.y); k++) { pr.x += n.x * 2; pr.y += n.y * 2; }
          break;
        }
        if (pr.type === 'axe' && !pr.spent && terrain.matAt(nx, ny) < 2) { // bites in, blade first
          pr.stuck = true; pr.flag = 1; pr.rot = Math.atan2(pr.vy, pr.vx); pr.vx = 0; pr.vy = 0;
          broadcast({ t: 'fx', k: 'chop', x: Math.round(nx), y: Math.round(ny) });
          break;
        }
        if (pr.stick && pr.type !== 'axe') { pr.stuck = true; pr.vx = 0; pr.vy = 0; pr.flag = pr.flag || 1; if (pr.type === 'sticky') broadcast({ t: 'fx', k: 'stick', x: pr.x, y: pr.y }); break; }
        // bounce
        const n = terrain.normalAt(nx, ny, 4);
        const vn = pr.vx * n.x + pr.vy * n.y;
        if (vn < 0) {
          pr.vx -= (1 + pr.bounce) * vn * n.x;
          pr.vy -= (1 + pr.bounce) * vn * n.y;
          pr.vx *= C.PROJ_BOUNCE_KEEP; pr.vy *= C.PROJ_BOUNCE_KEEP;
        }
        if ((pr.type === 'spike' || pr.type === 'mine') && Math.hypot(pr.vx, pr.vy) < 70) { pr.stuck = true; pr.vx = 0; pr.vy = 0; pr.flag = pr.flag || 1; }
        if (pr.type === 'axe') {
          if (!pr.spent) { pr.spent = true; broadcast({ t: 'fx', k: 'bounce', x: Math.round(nx), y: Math.round(ny) }); } // glanced off steel
          if (Math.hypot(pr.vx, pr.vy) < 90) { pr.stuck = true; pr.vx = 0; pr.vy = 0; pr.flag = 2; pr.rot = 0; } // lies on the ground
        }
        // nudge out of terrain
        for (let k = 0; k < 4 && terrain.solid(pr.x, pr.y); k++) { pr.x += n.x; pr.y += n.y; }
        break;
      }
      pr.x = nx; pr.y = ny;
    }
    if (pr.dead) continue;
    // through a portal: out of the other end, same speed and heading
    if (terrain.portals.length) {
      if (pr.portalT > 0) pr.portalT -= dt;
      else {
        const pt = terrain.portalAt(pr.x, pr.y, 12);
        if (pt) {
          const sp = Math.hypot(pr.vx, pr.vy) || 1;
          pr.x = pt[2] + (pr.vx / sp) * 14; pr.y = pt[3] + (pr.vy / sp) * 14; pr.portalT = 0.4;
          broadcast({ t: 'fx', k: 'portal', x: Math.round(pt[0]), y: Math.round(pt[1]), ex: Math.round(pt[2]), ey: Math.round(pt[3]), id: 0 });
        }
      }
    }
    if (pr.type === 'mini' && pr.age < 0.5) { pr.vx *= 1 + dt * 0.8; pr.vy *= 1 + dt * 0.8; } // little boosters
    if (pr.y > C.WATER_Y + 6) {
      pr.dead = true;
      broadcast({ t: 'fx', k: 'splash', x: pr.x, y: C.WATER_Y });
    } else if (pr.x < -300 || pr.x > C.MAP_W + 300) pr.dead = true;
  }
  for (let i = projectiles.length - 1; i >= 0; i--) if (projectiles[i].dead) projectiles.splice(i, 1);
}

const MINE = WEAPONS.findIndex((w) => w.key === 'mine');
const MUD = WEAPONS.findIndex((w) => w.key === 'mudball');
const RICOCHET = WEAPONS.findIndex((w) => w.key === 'ricochet');
const HOPPER = WEAPONS.findIndex((w) => w.key === 'hopper');
const DRILL = WEAPONS.findIndex((w) => w.key === 'drill');
const VORTEX = WEAPONS.findIndex((w) => w.key === 'vortex');
const BOOMERANG = WEAPONS.findIndex((w) => w.key === 'boomerang');

// Throwing axe: a direct hit (more above the shoulders), then the axe glances off and drops.
function axeHit(pr, victim) {
  const x = Math.round(pr.x), y = Math.round(pr.y);
  let dmg = now() - victim.spawnedAt < 1500 ? 0 : pr.damage;
  if (dmg > 0 && pr.head && pr.y < victim.y - 2.5) { dmg = Math.round(dmg * pr.head); broadcast({ t: 'fx', k: 'head', x, y, id: victim.id, by: pr.owner }); }
  const sp = Math.hypot(pr.vx, pr.vy) || 1, ux = pr.vx / sp, uy = pr.vy / sp;
  broadcast({ t: 'boom', x, y, r: 0, k: 4, h: dmg > 0 ? [[victim.id, dmg]] : [] });
  broadcast({ t: 'fx', k: 'axehit', x, y, id: pr.owner, f: ux >= 0 ? 1 : -1 });
  impact(victim, ux * pr.knock, uy * pr.knock * 0.5 - 120, dmg, pr.owner, 'axe');
  axeGlance(pr);
}
// knocked back off whatever it hit; harmless from now on
function axeGlance(pr) {
  pr.spent = true;
  pr.vx *= -0.2; pr.vy = -Math.abs(pr.vy) * 0.2 - 120;
}

// The boomerang curves round and homes back to its thrower after a moment; caught = gone.
function steerBoomerang(pr, dt) {
  const o = players.get(pr.owner);
  if (!o || !o.alive) { pr.grav = 1; return; }
  const sp = Math.hypot(pr.vx, pr.vy) || 1;
  // sideways curve early on, then pull home
  const k = pr.age < 0.45 ? 3.2 * pr.spin : 0;
  pr.vx += (-pr.vy / sp) * k * sp * dt * -1; pr.vy += (pr.vx / sp) * k * sp * dt * -1;
  if (pr.age > 0.35) {
    const dx = o.x - pr.x, dy = o.y - pr.y, d = Math.hypot(dx, dy) || 1;
    pr.vx += (dx / d) * 1500 * dt; pr.vy += (dy / d) * 1500 * dt;
    const s = Math.hypot(pr.vx, pr.vy); if (s > 700) { pr.vx *= 700 / s; pr.vy *= 700 / s; }
    if (d < C.PLAYER_R + 8) { pr.dead = true; broadcast({ t: 'fx', k: 'catch', x: o.x, y: o.y, id: o.id }); }
  }
}

// An open vortex: pulls players (in pulses) and loose crystals, then implodes.
function updateVortex(pr, dt) {
  const w = WEAPONS[VORTEX];
  pr.pullT += dt;
  pr.pulse = (pr.pulse || 0) + dt;
  if (pr.pulse >= 0.1) {
    pr.pulse = 0;
    for (const q of players.values()) {
      if (!q.alive) continue;
      const dx = pr.x - q.x, dy = pr.y - q.y, d = Math.hypot(dx, dy);
      if (d > w.reach || d < 4) continue;
      const f = (1 - d / w.reach) * 150 + 25;
      impact(q, (dx / d) * f, (dy / d) * f - 12, 0, pr.owner, 'vortex');
    }
  }
  for (const g of gems) {
    if (g.embedded) continue;
    const dx = pr.x - g.x, dy = pr.y - g.y, d = Math.hypot(dx, dy);
    if (d < w.reach && d > 6) { g.vx += (dx / d) * 700 * dt; g.vy += (dy / d) * 700 * dt - C.GRAVITY * dt; }
  }
  if (pr.pullT >= w.pull) { pr.pulling = false; pr.type = 'vortexDone'; detonate(pr); }
}
