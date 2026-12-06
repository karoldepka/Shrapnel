// Server-side AI players. Bots use the exact same movement/rope physics as humans
// (Shared.Phys) and fire through the same server weapon code.
'use strict';

const S = require('./public/shared.js');
const { C, WEAPONS, Phys } = S;
const R = C.PLAYER_R;

const NAMES = ['Kenji', 'Hanzo', 'Mei', 'Akira', 'Yuki', 'Ronin', 'Kage', 'Sora', 'Riku', 'Nami', 'Taro', 'Hoshi'];
const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ecf0f1'];
const DIFFICULTY = {
  easy: { aimErr: 0.11, powErr: 0.1, react: [1.6, 2.6], accept: 1.4 },
  normal: { aimErr: 0.05, powErr: 0.05, react: [0.9, 1.6], accept: 1 },
  hard: { aimErr: 0.018, powErr: 0.02, react: [0.45, 0.9], accept: 0.8 },
};
const MAX_BOTS = 8;

const rand = (a, b) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

// Mirror of the server's projectile motion. Returns where it explodes and how close that is to the target.
function simShot(T, ox, oy, ang, speed, w, tgt, self) {
  const contact = w.key === 'bazooka';
  let x = ox + Math.cos(ang) * (R + 4), y = oy + Math.sin(ang) * (R + 4);
  if (T.solid(x, y)) return null;
  let vx = Math.cos(ang) * speed, vy = Math.sin(ang) * speed;
  const dt = 1 / 60, maxT = w.fuse || 3;
  for (let t = 0; t < maxT; t += dt) {
    vy += C.GRAVITY * dt;
    const steps = Math.max(1, Math.ceil((Math.hypot(vx, vy) * dt) / 3));
    for (let i = 0; i < steps; i++) {
      const nx = x + (vx * dt) / steps, ny = y + (vy * dt) / steps;
      if (contact) {
        if (Math.hypot(nx - tgt.x, ny - tgt.y) < R + 3) return { x: nx, y: ny, d: 0 };
        if (t > 0.25 && Math.hypot(nx - self.x, ny - self.y) < R + 3) return null;
      }
      if (T.solid(nx, ny)) {
        if (contact) return { x: nx, y: ny, d: Math.hypot(nx - tgt.x, ny - tgt.y) };
        const n = T.normalAt(nx, ny, 4);
        const vn = vx * n.x + vy * n.y;
        if (vn < 0) { vx -= 1.45 * vn * n.x; vy -= 1.45 * vn * n.y; vx *= 0.85; vy *= 0.85; }
        break;
      }
      x = nx; y = ny;
    }
    if (y > C.WATER_Y || x < -300 || x > C.MAP_W + 300) return null;
  }
  if (contact) return null;
  return { x, y, d: Math.hypot(x - tgt.x, y - tgt.y) };
}

module.exports = function createBots(api) {
  let wanted = 0;
  let difficulty = 'normal';

  const bots = () => [...api.players.values()].filter((p) => p.bot);
  const humans = () => [...api.players.values()].filter((p) => !p.bot && p.joined).length;
  const cdReady = (p, wi) => Date.now() - (p.lastFire[wi] || 0) > WEAPONS[wi].cooldown * 1000;

  function makeBot() {
    const used = new Set([...api.players.values()].map((p) => p.name));
    const free = NAMES.filter((n) => !used.has('Bot ' + n));
    const name = 'Bot ' + (free.length ? free[(Math.random() * free.length) | 0] : 'Ninja');
    const p = api.addPlayer({ bot: true, name, color: COLORS[(Math.random() * COLORS.length) | 0] });
    p.ai = { thinkT: 0, aimT: rand(1, 2), pending: null, ropeT: 0, ropeCd: 0, stuckT: 0, lastX: 0, goal: null, target: 0, wander: null, wanderT: 0 };
  }

  function maintain() {
    const want = humans() > 0 ? wanted : 0;
    let list = bots();
    while (list.length < want) { makeBot(); list = bots(); }
    while (list.length > want) api.removePlayer(list.pop());
  }

  function setCount(n, diff) {
    wanted = Math.max(0, Math.min(MAX_BOTS, n | 0));
    if (diff && DIFFICULTY[diff]) difficulty = diff;
    maintain();
  }

  // ------------------------------------------------------------ shooting
  function planShot(T, p, b, tgt) {
    const D = DIFFICULTY[difficulty];
    const dx = tgt.x - b.x, dy = tgt.y - b.y;
    const dist = Math.hypot(dx, dy);
    const los = !T.raycast(b.x, b.y, tgt.x, tgt.y, R + 3, R + 1);
    const direct = Math.atan2(dy, dx);
    if (dist < 200 && los && cdReady(p, 2)) return { w: 2, angle: direct + gauss() * D.aimErr, power: 1 };
    if (los && dist < 850 && p.laserEnergy > 0.6 && Math.random() < 0.5) return { w: 5, angle: direct, power: 1, hold: rand(0.5, 1.3), aimOff: gauss() * D.aimErr };
    if (los && dist > 250 && cdReady(p, 4) && Math.random() < 0.35) return { w: 4, angle: direct, power: 1 };
    if (dist > 1100) return null;

    const order = Math.random() < 0.25 ? [3, 0, 1] : Math.random() < 0.5 ? [0, 1, 3] : [1, 0, 3];
    for (const wi of order) {
      if (!cdReady(p, wi)) continue;
      const w = WEAPONS[wi];
      const evalShot = (ang, pw) => {
        const r = simShot(T, b.x, b.y, ang, w.minSpeed + (w.maxSpeed - w.minSpeed) * pw, w, tgt, b);
        if (!r) return null;
        if (Math.hypot(r.x - b.x, r.y - b.y) < w.radius * 1.6) return null; // would hurt itself
        return r.d + pw * 3;
      };
      let best = null;
      const N = 40;
      for (let i = 0; i < N; i++) {
        const ang = -Math.PI + ((i + 0.5) * 2 * Math.PI) / N;
        for (const pw of [0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
          const s = evalShot(ang, pw);
          if (s !== null && (!best || s < best.s)) best = { s, ang, pw };
        }
      }
      if (!best) continue;
      // refine around the best coarse solution
      const da = Math.PI / N;
      for (let ia = -2; ia <= 2; ia++) {
        for (let ip = -2; ip <= 2; ip++) {
          const ang = best.ang + (ia * da) / 2, pw = Math.max(0, Math.min(1, best.pw + ip * 0.04));
          const s = evalShot(ang, pw);
          if (s !== null && s < best.s) best = { s, ang, pw };
        }
      }
      const ok = (wi === 0 ? w.radius * 0.7 : w.radius * 0.8) * D.accept + 3;
      if (best.s < ok) {
        return { w: wi, angle: best.ang + gauss() * D.aimErr, power: Math.max(0, Math.min(1, best.pw + gauss() * D.powErr)) };
      }
    }
    return null;
  }

  // ------------------------------------------------------------ movement helpers
  // True if falling from here would land in the water.
  function deadlyBelow(T, x, y) {
    for (let yy = y + R; yy < C.WATER_Y; yy += 3) if (T.solid(x, yy)) return false;
    return true;
  }
  function cliffAhead(T, b, dir) {
    const x = b.x + dir * (R + 6);
    for (let yy = b.y; yy < Math.min(C.WATER_Y, b.y + 220); yy += 2) if (T.solid(x, yy)) return false;
    return true;
  }
  function tryRope(T, p, b, dir, emergency) {
    const ai = p.ai;
    if (ai.ropeCd > 0 || b.rope.state !== 0) return false;
    const degs = emergency ? [-90, -70, -110, -55, -125, -40, -140, -20, -160] : [-60, -45, -75, -32, -88, -105, -20];
    for (const d of degs) {
      let ang = (d * Math.PI) / 180;
      if (dir < 0) ang = Math.PI - ang;
      const ex = b.x + Math.cos(ang) * C.ROPE_MAX * 0.95, ey = b.y + Math.sin(ang) * C.ROPE_MAX * 0.95;
      const h = T.raycast(b.x, b.y, ex, ey, R + 2, 0);
      if (h && h.t > 45) {
        Phys.fireRope(b, ang);
        ai.ropeCd = 0.4;
        ai.ropeT = 0;
        return true;
      }
    }
    ai.ropeCd = 0.25;
    return false;
  }

  // ------------------------------------------------------------ brain
  function think(p, dt) {
    const T = api.terrain();
    const b = p.body;
    const ai = p.ai;
    const D = DIFFICULTY[difficulty];
    ai.thinkT -= dt; ai.aimT -= dt; ai.ropeCd -= dt; ai.wanderT -= dt;

    if (ai.thinkT <= 0) {
      ai.thinkT = rand(0.3, 0.5);
      let best = null, bs = 1e9;
      for (const q of api.players.values()) {
        if (q === p || !q.alive || !q.joined) continue;
        const d = Math.hypot(q.x - b.x, q.y - b.y);
        const vis = !T.raycast(b.x, b.y, q.x, q.y, R + 2, R + 2);
        const s = d * (vis ? 1 : 1.5) * (q.bot ? 1.15 : 1);
        if (s < bs) { bs = s; best = q; }
      }
      ai.target = best ? best.id : 0;
      ai.goal = null;
      ai.gem = null;
      // Harvester: dig for crystals unless an enemy is close and in sight
      if (api.mode() === 'harvest') {
        const fight = best && Math.hypot(best.x - b.x, best.y - b.y) < 360 && !T.raycast(b.x, b.y, best.x, best.y, R + 2, R + 2);
        if (!fight) {
          let gs = 1e9;
          for (const g of api.gems()) {
            if (g.dead || g.y > C.WATER_Y - 10) continue;
            const s = Math.hypot(g.x - b.x, g.y - b.y) * (g.embedded ? 1 : 0.45) * (g.v >= 3 ? 0.7 : 1);
            if (s < gs) { gs = s; ai.gem = g; }
          }
          if (ai.gem) {
            ai.target = 0;
            const d = Math.hypot(ai.gem.x - b.x, ai.gem.y - b.y);
            // walk to loose gems; for buried ones get close enough to blast or dig
            if (!ai.gem.embedded || d > 260 || d < 140) ai.goal = { x: ai.gem.x, y: ai.gem.y };
          }
        }
      }
      if (p.hp < 55) {
        let cd = 1e9;
        for (const c of api.crates()) {
          const d = Math.hypot(c.x - b.x, c.y - b.y);
          if (c.landed && d < 900 && d < cd) { cd = d; ai.goal = { x: c.x, y: c.y }; }
        }
      }
      if (!ai.goal && best && !ai.gem) {
        const d = Math.hypot(best.x - b.x, best.y - b.y);
        if (d > 450) ai.goal = { x: best.x, y: best.y };
        else if (d < 90) ai.goal = { x: b.x + Math.sign(b.x - best.x || 1) * 150, y: b.y };
      }
      if (!ai.goal && !best && !ai.gem) {
        if (!ai.wander || ai.wanderT <= 0 || Math.abs(ai.wander.x - b.x) < 40) {
          ai.wander = { x: rand(300, C.MAP_W - 300), y: b.y };
          ai.wanderT = rand(6, 12);
        }
        ai.goal = ai.wander;
      }
    }

    const tgt = api.players.get(ai.target);
    // the guided missile follows the "cursor": bots point it at their target
    if (tgt && tgt.alive) { p.cursorX = tgt.x; p.cursorY = tgt.y; }

    // ---- weapons
    p.digOn = false;
    if (ai.pending && ai.pending.w === 5) {
      // continuous laser: sweep the beam over the target with a drifting aim error
      const pend = ai.pending;
      p.weapon = 5;
      pend.hold -= dt;
      if (tgt && tgt.alive) {
        pend.aimOff = pend.aimOff * Math.pow(0.3, dt) + gauss() * D.aimErr * dt * 4;
        p.aim = Math.atan2(tgt.y - b.y, tgt.x - b.x) + pend.aimOff;
      }
      p.laserOn = pend.hold > 0 && p.laserEnergy > 0 && !!tgt && tgt.alive;
      if (!p.laserOn) { ai.pending = null; ai.aimT = rand(D.react[0], D.react[1]); }
    } else if (ai.pending) {
      const pend = ai.pending;
      p.aim = pend.angle;
      p.weapon = pend.w;
      const charged = !WEAPONS[pend.w].charge || p.charge >= pend.power - 1e-3;
      if (charged) {
        api.fire(p, { w: pend.w, a: pend.angle, p: pend.power, x: b.x, y: b.y });
        ai.pending = null;
        p.charge = 0;
        ai.aimT = rand(D.react[0], D.react[1]);
      } else p.charge = Math.min(1, p.charge + dt / 1.1);
    } else {
      p.charge = 0;
      if (ai.gem && ai.gem.dead) ai.gem = null;
      // shoot at the enemy, or blast open a buried crystal that is in range
      const gemD = ai.gem ? Math.hypot(ai.gem.x - b.x, ai.gem.y - b.y) : 1e9;
      // close to a buried crystal: dig to it instead of shooting
      p.digOn = !tgt && !!ai.gem && ai.gem.embedded && gemD < 140;
      if (p.digOn) p.aim = Math.atan2(ai.gem.y - b.y, ai.gem.x - b.x);
      const shootAt = tgt && tgt.alive ? tgt
        : ai.gem && ai.gem.embedded && gemD < 480 && gemD >= 140 ? ai.gem : null;
      if (shootAt) {
        p.aim = Math.atan2(shootAt.y - b.y, shootAt.x - b.x);
        if (ai.aimT <= 0 && b.rope.state !== 1) {
          const plan = planShot(T, p, b, shootAt);
          if (plan) { ai.pending = plan; p.weapon = plan.w; }
          else ai.aimT = rand(0.3, 0.6);
        }
      }
    }

    // ---- movement
    const r = b.rope;
    const goal = ai.goal;
    const gdx = goal ? goal.x - b.x : 0;
    const want = goal && Math.abs(gdx) > 30 ? Math.sign(gdx) : 0;
    let dir = 0, up = false;

    if (r.state === 2) {
      ai.ropeT += dt;
      dir = want || (b.vx >= 0 ? 1 : -1);
      up = r.len > 80;
      const goodLaunch = ai.ropeT > 0.5 && dir * b.vx > 200 && b.vy < 60;
      const arrived = goal && Math.abs(gdx) < 70;
      if ((goodLaunch || arrived || ai.ropeT > 3.5) && !(deadlyBelow(T, b.x, b.y) && ai.ropeT < 6)) {
        Phys.resetRope(b);
        ai.ropeCd = 0.3;
      }
    } else if (r.state === 0) {
      if (b.grounded) {
        dir = ai.pending ? 0 : want;
        if (dir && cliffAhead(T, b, dir)) {
          dir = 0;
          tryRope(T, p, b, want, false);
        }
        if (dir) {
          ai.stuckT = Math.abs(b.x - ai.lastX) < 0.4 ? ai.stuckT + dt : 0;
          if (ai.stuckT > 0.2) b.jumpQueued = 0.15;
          // still blocked after jumping: tunnel through, and if that doesn't help, rope over
          if (ai.stuckT > 0.45 && !ai.digT) { ai.digT = 1.2; ai.digDir = dir; }
          if (ai.stuckT > 1.8) { tryRope(T, p, b, dir, false); ai.stuckT = 0; }
        }
        if (want && Math.abs(gdx) > 500 && Math.random() < dt * 0.8) tryRope(T, p, b, want, false);
      } else {
        dir = want;
        if (b.vy > 100 && deadlyBelow(T, b.x, b.y + 20)) tryRope(T, p, b, want || (b.vx >= 0 ? 1 : -1), true);
      }
    }
    ai.lastX = b.x;
    if (ai.digT > 0) {
      ai.digT = Math.max(0, ai.digT - dt);
      if (!ai.pending) {
        p.digOn = true;
        p.aim = ai.digDir > 0 ? -0.2 : Math.PI + 0.2; // slightly upward so the tunnel stays walkable
        dir = ai.digDir;
      }
    }

    const input = { dir, up, down: false };
    Phys.stepBody(T, b, input, dt / 2);
    Phys.stepBody(T, b, input, dt / 2);
    if (p.digOn) Phys.digMove(T, b, p.aim, dt);

    p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy;
    p.facing = Math.cos(p.aim) >= 0 ? 1 : -1;
    p.rope = Phys.ropeToNet(b);
    if (b.y > C.WATER_Y + 4) api.drown(p);
  }

  function update(dt) {
    for (const p of api.players.values()) if (p.bot && p.alive && p.body) think(p, dt);
  }

  return { update, setCount, maintain, get count() { return wanted; }, get difficulty() { return difficulty; }, MAX_BOTS };
};
