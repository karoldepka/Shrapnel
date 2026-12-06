// Code shared by the browser client and the Node server.
// Terrain generation must be bit-identical on both sides, so it only uses
// integer hashing and basic float arithmetic (no Math.sin etc.).
(function (root) {
  'use strict';

  const C = {
    MAP_W: 2600,
    MAP_H: 1300,
    WATER_Y: 1225,
    GRAVITY: 640,
    PLAYER_R: 7,
    MAX_HP: 100,
    ROPE_MAX: 460,
    ROPE_SPEED: 1600,
    TICK_HZ: 60,
    SNAP_HZ: 30,
    RESPAWN_MS: 1000,
  };

  const WEAPONS = [
    { key: 'bazooka', name: 'Bazooka', charge: true, minSpeed: 280, maxSpeed: 1000, cooldown: 0.9, radius: 32, damage: 45 },
    { key: 'grenade', name: 'Grenade', charge: true, minSpeed: 200, maxSpeed: 780, cooldown: 1.0, radius: 36, damage: 50, fuse: 2.6 },
    { key: 'shotgun', name: 'Shotgun', charge: false, speed: 1500, pellets: 6, spread: 0.13, cooldown: 0.75, radius: 7, damage: 10 },
    { key: 'cluster', name: 'Cluster Bomb', charge: true, minSpeed: 200, maxSpeed: 740, cooldown: 1.8, radius: 24, damage: 25, fuse: 2.0, bomblets: 6, bombletRadius: 18, bombletDamage: 16 },
    // steers toward the owner's mouse cursor until its fuel runs out
    { key: 'missile', name: 'Guided Missile', charge: false, speed: 240, maxSpeed: 430, turn: 4.2, fuel: 6, cooldown: 3, radius: 30, damage: 42 },
    // continuous beam while the button is held; drains energy (full bar = `duration` s), refills in `recharge` s
    { key: 'laser', name: 'Laser', charge: false, continuous: true, range: 900, dps: 45, duration: 2.2, recharge: 4, cooldown: 0, radius: 4 },
  ];

  // ---------- deterministic noise ----------
  function hash2(x, y, seed) {
    let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function valueNoise(x, y, seed) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
    const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  function fbm(x, y, seed, octaves) {
    let sum = 0, amp = 1, freq = 1, norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * valueNoise(x * freq, y * freq, seed + i * 1013);
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return sum / norm;
  }

  // ---------- terrain ----------
  const RING = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    RING.push(Math.cos(a), Math.sin(a));
  }

  // Map styles. Generation lives here (must match on server and clients);
  // colors/sky for each style live in the client.
  const STYLES = [
    { key: 'meadow', name: 'Sunset Meadows' },
    { key: 'caverns', name: 'Crystal Caverns' },
    { key: 'canyon', name: 'Red Canyon' },
    { key: 'arctic', name: 'Frozen Isles' },
    { key: 'volcano', name: 'Ashen Volcano' },
  ];

  function Terrain(seed, style) {
    this.seed = seed >>> 0;
    this.style = STYLES[style] ? style | 0 : 0;
    this.w = C.MAP_W;
    this.h = C.MAP_H;
    this.data = new Uint8Array(this.w * this.h);
    this.generate();
  }

  const edgeFalloff = (x, w, width) => {
    const e = Math.min(x, w - 1 - x);
    return e < width ? 1 - e / width : 0;
  };

  const GEN = {
    // rolling hills, floating islands, a few tunnels
    meadow(x, s, w, h) {
      const ef = edgeFalloff(x, w, 220);
      const ground = 0.7 + (fbm(x / 420, 3.5, s + 77, 3) - 0.5) * 0.45;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 210, y / 190, s, 5);
        d += (ny - ground) * 1.25;
        if (ny < ground - 0.06 && ny > 0.1) d += Math.max(0, fbm(x / 150, y / 80, s + 4242, 4) - 0.53) * 3.4;
        if (ny > ground - 0.1) d -= Math.max(0, 0.035 - Math.abs(fbm(x / 170, y / 120, s + 999, 3) - 0.5)) * 14;
        d -= ef * ef * 1.1;
        if (y < 90) d -= (90 - y) / 90;
        return d > 0.55;
      };
    },
    // mostly solid rock riddled with big chambers and tunnels: lots of ceilings to rope from
    caverns(x, s, w, h) {
      const ef = edgeFalloff(x, w, 120);
      return (y) => {
        const ny = y / h;
        if (y < 40) return true;
        const chamber = fbm(x / 230, y / 150, s, 4);
        const tunnel = Math.abs(fbm(x / 160, y / 120, s + 999, 3) - 0.5);
        let open = chamber - 0.43 + Math.max(0, 0.06 - tunnel) * 6;
        open += 0.25 * Math.exp(-((ny - 0.45) * (ny - 0.45)) / 0.03); // wider in the middle band
        open -= ef * 0.6;
        if (ny > 0.9) open += (ny - 0.9) * 4; // let the water in at the bottom
        return open < 0.12;
      };
    },
    // terraced mesas and tall sandstone pillars with mushroom caps
    canyon(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const raw = fbm(x / 380, 1.5, s + 7, 3);
      const terrace = Math.floor(raw * 6) / 6 + (raw * 6 - Math.floor(raw * 6)) * 0.04;
      const ground = 0.92 - terrace * 0.55;
      const pillarN = fbm(x / 75, 0.5, s + 31, 2);
      const pillar = pillarN > 0.68 && ef < 0.2;
      const pillarTop = 0.18 + fbm(x / 120, 9.5, s + 61, 2) * 0.35;
      const capN = ef < 0.2 ? fbm(x / 75, 0.5, s + 31, 2) : 0;
      return (y) => {
        const ny = y / h;
        if (ef > 0.85) return false;
        let solid = ny > ground - ef * 0.3 + (fbm(x / 60, y / 60, s + 5, 3) - 0.5) * 0.05;
        if (pillar && ny > pillarTop && ny < ground) solid = true;
        // flat cap slabs on top of pillars / floating ledges
        if (!solid && capN > 0.6 && ny > pillarTop - 0.02 && ny < pillarTop + 0.012) solid = true;
        if (!solid && ny > 0.12 && ny < ground - 0.08) {
          const slab = fbm(x / 170, y / 30, s + 4242, 3);
          if (slab > 0.67 && ef < 0.5) solid = true;
        }
        if (ny < ground - 0.02 && ny > ground - 0.25 && Math.abs(fbm(x / 150, y / 50, s + 77, 2) - 0.5) < 0.03) solid = false; // arches
        return solid;
      };
    },
    // flat ice floes and floating bergs over open water, little ground
    arctic(x, s, w, h) {
      const ef = edgeFalloff(x, w, 160);
      const ground = 0.86 + (fbm(x / 300, 7.5, s + 77, 3) - 0.5) * 0.25;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 260, y / 70, s, 4) * 0.9;
        d += (ny - ground) * 3;
        if (ny > 0.1 && ny < ground - 0.04) d += Math.max(0, fbm(x / 230, y / 38, s + 4242, 4) - 0.44) * 3.6;
        d -= ef * ef * 1.2;
        if (y < 80) d -= (80 - y) / 80;
        return d > 0.53;
      };
    },
    // jagged ridged peaks, hanging rock spires and a lava sea
    volcano(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const n = fbm(x / 260, 2.5, s + 77, 4);
      const ridge = 1 - Math.abs(2 * n - 1);
      const ground = 0.95 - ridge * 0.55;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 120, y / 120, s, 4) * 0.5 + 0.25;
        d += (ny - ground) * 2.2;
        if (ny > 0.08 && ny < ground - 0.08) {
          d += Math.max(0, fbm(x / 130, y / 95, s + 4242, 4) - 0.56) * 3.8;
        }
        d -= ef * ef * 1.2;
        if (y < 70) d -= (70 - y) / 70;
        return d > 0.55;
      };
    },
  };

  Terrain.prototype.generate = function () {
    const w = this.w, h = this.h, data = this.data;
    const s = this.seed % 1000003;
    const gen = GEN[STYLES[this.style].key];
    for (let x = 0; x < w; x++) {
      const col = gen(x, s, w, h);
      for (let y = 0; y < h; y++) data[y * w + x] = col(y) ? 1 : 0;
    }
  };

  Terrain.prototype.solid = function (x, y) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || x >= this.w || y < 0) return false;
    if (y >= this.h) return true;
    return this.data[y * this.w + x] === 1;
  };

  // Carve a circular hole. Returns the affected rect [x0, y0, x1, y1] (inclusive).
  Terrain.prototype.carve = function (cx, cy, r) {
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
    const r2 = r * r, w = this.w;
    const x0 = Math.max(0, cx - r), x1 = Math.min(w - 1, cx + r);
    const y0 = Math.max(0, cy - r), y1 = Math.min(this.h - 1, cy + r);
    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        if (dx * dx + dy * dy <= r2) this.data[y * w + x] = 0;
      }
    }
    return [x0, y0, x1, y1];
  };

  // Exact test: does any solid pixel (by its center) lie inside the circle?
  // (Sparse point sampling lets thin slivers slip between samples and wedge the player.)
  Terrain.prototype.circleHit = function (x, y, r) {
    const w = this.w, h = this.h, data = this.data, r2 = r * r;
    const y0 = Math.floor(y - r), y1 = Math.floor(y + r);
    for (let py = y0; py <= y1; py++) {
      const dy = py + 0.5 - y;
      const rem = r2 - dy * dy;
      if (rem < 0 || py < 0) continue;
      const half = Math.sqrt(rem);
      let x0 = Math.ceil(x - half - 0.5), x1 = Math.floor(x + half - 0.5);
      if (x0 < 0) x0 = 0;
      if (x1 >= w) x1 = w - 1;
      if (x0 > x1) continue;
      if (py >= h) return true;
      const row = py * w;
      for (let px = x0; px <= x1; px++) if (data[row + px]) return true;
    }
    return false;
  };

  // Surface normal pointing away from solid pixels around (x, y).
  Terrain.prototype.normalAt = function (x, y, r) {
    r = r || 4;
    const cx = Math.round(x), cy = Math.round(y);
    let nx = 0, ny = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        if (this.solid(cx + dx, cy + dy)) { nx -= dx; ny -= dy; }
      }
    }
    const l = Math.hypot(nx, ny);
    if (l < 1e-6) return { x: 0, y: -1 };
    return { x: nx / l, y: ny / l };
  };

  // March from (x0,y0) to (x1,y1). Returns first solid point and the last free
  // point before it, or null if the line is clear. `skip` px at the start are ignored.
  Terrain.prototype.raycast = function (x0, y0, x1, y1, skip, skipEnd) {
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return null;
    const step = 0.75;
    const ux = dx / len, uy = dy / len;
    let fx = x0, fy = y0;
    const end = len - (skipEnd || 0);
    for (let t = skip || 0; t <= end; t += step) {
      const px = x0 + ux * t, py = y0 + uy * t;
      if (this.solid(px, py)) return { x: px, y: py, fx: fx, fy: fy, t: t };
      fx = px; fy = py;
    }
    return null;
  };

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- player physics (used by the client for its own player, and by the server for bots) ----------
  const R = C.PLAYER_R;

  function newBody(x, y) {
    return {
      x: x || 0, y: y || 0, vx: 0, vy: 0, grounded: false, jumpQueued: 0, jumpLock: 0, walkPhase: 0,
      rope: { state: 0, hx: 0, hy: 0, hvx: 0, hvy: 0, anchors: [], len: 0 },
    };
  }

  function onGround(T, b) {
    for (let dx = -3; dx <= 3; dx += 1.5) if (T.solid(b.x + dx, b.y + R + 1.5)) return true;
    return false;
  }

  function unstick(T, b) {
    if (!T.circleHit(b.x, b.y, R)) return;
    const n = T.normalAt(b.x, b.y, R + 2);
    for (let i = 0; i < 12 && T.circleHit(b.x, b.y, R); i++) { b.x += n.x; b.y += n.y; }
  }

  // Moves body in <=1px steps. When the direct step is blocked it tries to slide
  // (axis-separated, then diagonally along slopes), and only stops when nothing works.
  // Velocity that is blocked is removed so it can never pile up against a surface.
  function moveBody(T, b, dx, dy, bounce, stepUp) {
    const dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return false;
    const steps = Math.ceil(dist);
    const sx = dx / steps, sy = dy / steps;
    const ax = Math.abs(sx), ay = Math.abs(sy);
    let hit = false;
    for (let i = 0; i < steps; i++) {
      if (!T.circleHit(b.x + sx, b.y + sy, R)) { b.x += sx; b.y += sy; continue; }
      hit = true;
      if (stepUp && ax > 0.2) {
        let ok = false;
        for (let h = 1; h <= 5; h++) if (!T.circleHit(b.x + sx, b.y + sy - h, R)) { b.x += sx; b.y += sy - h; ok = true; break; }
        if (ok) continue;
      }
      // slide alternatives, most-preserving first
      const alts = ay >= ax
        ? [[0, sy], [sx, 0], [sx + ay, sy], [sx - ay, sy]]
        : [[sx, 0], [0, sy], [sx, sy - ax], [sx, sy + ax]];
      let moved = null;
      for (const a of alts) {
        if (Math.abs(a[0]) + Math.abs(a[1]) < 0.05) continue;
        if (a[0] === sx && a[1] === sy) continue;
        if (!T.circleHit(b.x + a[0], b.y + a[1], R)) { moved = a; break; }
      }
      const n = T.normalAt(b.x + sx, b.y + sy, R + 1);
      const vn = b.vx * n.x + b.vy * n.y;
      if (moved) {
        b.x += moved[0]; b.y += moved[1];
        // remove the velocity component that was blocked (no bounce while sliding)
        if (moved[0] === 0 && sx !== 0) b.vx = 0;
        if (moved[1] === 0 && sy !== 0) b.vy = 0;
        if (vn < 0) { b.vx -= vn * n.x * 0.5; b.vy -= vn * n.y * 0.5; }
        continue;
      }
      // fully blocked: bounce off the surface, then drop whatever still points into it
      if (vn < 0) {
        const e = -vn > 90 ? bounce : 0;
        b.vx -= (1 + e) * vn * n.x;
        b.vy -= (1 + e) * vn * n.y;
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 1e-3 && T.circleHit(b.x + b.vx / sp, b.y + b.vy / sp, R)) {
        if (T.circleHit(b.x + Math.sign(b.vx), b.y, R)) b.vx = 0;
        if (T.circleHit(b.x, b.y + Math.sign(b.vy), R)) b.vy = 0;
      }
      return true;
    }
    return hit;
  }

  function resetRope(b) {
    const r = b.rope;
    r.state = 0; r.anchors.length = 0; r.len = 0;
  }

  function fireRope(b, angle) {
    const r = b.rope;
    r.state = 1;
    r.hx = b.x; r.hy = b.y;
    r.hvx = Math.cos(angle) * C.ROPE_SPEED;
    r.hvy = Math.sin(angle) * C.ROPE_SPEED;
  }

  // Advances a flying hook. Returns the anchor point if it attached this step.
  function updateHook(T, b, dt) {
    const r = b.rope;
    const steps = Math.ceil((C.ROPE_SPEED * dt) / 1.5);
    for (let i = 0; i < steps; i++) {
      const nx = r.hx + (r.hvx * dt) / steps, ny = r.hy + (r.hvy * dt) / steps;
      if (T.solid(nx, ny)) {
        const n = T.normalAt(nx, ny, 3);
        let ax = r.hx, ay = r.hy;
        for (let k = 0; k < 4 && T.solid(ax, ay); k++) { ax += n.x; ay += n.y; }
        r.state = 2;
        r.anchors.length = 0;
        r.anchors.push({ x: ax, y: ay, s: 0 });
        r.len = Math.max(6, Math.min(C.ROPE_MAX, Math.hypot(b.x - ax, b.y - ay)));
        return { x: ax, y: ay };
      }
      r.hx = nx; r.hy = ny;
      if (Math.hypot(r.hx - b.x, r.hy - b.y) > C.ROPE_MAX || r.hy > C.WATER_Y || r.hx < -50 || r.hx > C.MAP_W + 50 || r.hy < -400) {
        resetRope(b);
        return null;
      }
    }
    return null;
  }

  function ropeFixedLength(b) {
    const a = b.rope.anchors;
    let s = 0;
    for (let i = 1; i < a.length; i++) s += Math.hypot(a[i].x - a[i - 1].x, a[i].y - a[i - 1].y);
    return s;
  }

  // Bend the rope around terrain corners (and unbend when swinging back).
  function ropeWrap(T, b, px, py) {
    const r = b.rope;
    for (let iter = 0; iter < 4; iter++) {
      const A = r.anchors[r.anchors.length - 1];
      if (!T.raycast(A.x, A.y, b.x, b.y, 2.5, 2)) break;
      let lo = 0, hi = 1;
      for (let k = 0; k < 12; k++) {
        const m = (lo + hi) / 2;
        if (T.raycast(A.x, A.y, px + (b.x - px) * m, py + (b.y - py) * m, 2.5, 2)) hi = m; else lo = m;
      }
      const mx = px + (b.x - px) * hi, my = py + (b.y - py) * hi;
      const h = T.raycast(A.x, A.y, mx, my, 2.5, 2);
      if (!h) break;
      const n = T.normalAt(h.x, h.y, 3);
      let ax = h.fx + n.x * 1.2, ay = h.fy + n.y * 1.2;
      for (let k = 0; k < 4 && T.solid(ax, ay); k++) { ax += n.x; ay += n.y; }
      const seg = Math.hypot(ax - A.x, ay - A.y);
      if (seg < 2.5 || r.anchors.length > 60) break;
      const cr = (ax - A.x) * (b.y - ay) - (ay - A.y) * (b.x - ax);
      r.anchors.push({ x: ax, y: ay, s: Math.sign(cr) || 1 });
      r.len = Math.max(4, r.len - seg);
    }
    while (r.anchors.length > 1) {
      const B = r.anchors[r.anchors.length - 1], A = r.anchors[r.anchors.length - 2];
      const seg = Math.hypot(B.x - A.x, B.y - A.y);
      const cr = (B.x - A.x) * (b.y - B.y) - (B.y - A.y) * (b.x - B.x);
      if ((cr * B.s) / Math.max(seg, 0.001) < -0.4) {
        r.anchors.pop();
        r.len += seg;
      } else break;
    }
  }

  function applyRopeConstraint(T, b) {
    const r = b.rope;
    const A = r.anchors[r.anchors.length - 1];
    const dx = b.x - A.x, dy = b.y - A.y;
    const d = Math.hypot(dx, dy);
    if (d > r.len && d > 1e-3) {
      const nx = dx / d, ny = dy / d;
      const vx = b.vx, vy = b.vy;
      moveBody(T, b, A.x + nx * r.len - b.x, A.y + ny * r.len - b.y, 0, false);
      b.vx = vx; b.vy = vy;
      const vr = b.vx * nx + b.vy * ny;
      if (vr > 0) { b.vx -= vr * nx; b.vy -= vr * ny; }
    }
  }

  // One fixed physics step. input = { dir: -1|0|1, up: bool, down: bool }.
  // Jumps are requested by setting b.jumpQueued > 0. Returns the hook anchor if the rope attached.
  function stepBody(T, b, input, dt) {
    const dir = input.dir || 0;
    const r = b.rope;
    const attached = r.state === 2;

    b.jumpLock = Math.max(0, b.jumpLock - dt);
    b.jumpQueued = Math.max(0, b.jumpQueued - dt);
    const grounded = b.jumpLock <= 0 && onGround(T, b);
    b.grounded = grounded;

    if (attached) {
      const maxLen = C.ROPE_MAX - ropeFixedLength(b);
      if (input.up) r.len = Math.max(6, r.len - 210 * dt);
      if (input.down) r.len = Math.min(Math.max(6, maxLen), r.len + 210 * dt);
    }

    if (b.jumpQueued > 0 && !grounded && b.jumpLock <= 0 && T.circleHit(b.x, b.y + 2, R)) {
      // resting on a steep slope / wedged / against a wall: jump away from the surface
      const n = T.normalAt(b.x, b.y + 1, R + 2);
      b.vx = n.x * 190 + dir * 60;
      b.vy = Math.min(-200, n.y * 285);
      b.jumpQueued = 0; b.jumpLock = 0.15;
    }

    if (grounded) {
      const target = dir * 115;
      b.vx += (target - b.vx) * Math.min(1, dt * (dir ? 14 : 20));
      if (dir) b.walkPhase += dt * 14;
      if (b.jumpQueued > 0) {
        b.vy = -285; b.vx += dir * 50;
        b.jumpQueued = 0; b.jumpLock = 0.12;
      }
    } else if (attached) {
      b.vx += dir * 430 * dt;
    } else if (dir && b.vx * dir < 150) {
      b.vx += dir * 300 * dt;
    }

    b.vy += C.GRAVITY * dt;
    const drag = attached ? 0.06 : 0.015;
    b.vx *= 1 - drag * dt; b.vy *= 1 - drag * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 1100) { b.vx *= 1100 / sp; b.vy *= 1100 / sp; }

    const px = b.x, py = b.y;
    unstick(T, b);
    moveBody(T, b, b.vx * dt, b.vy * dt, attached ? 0.4 : 0.2, grounded);

    // keep feet on the ground when walking downhill
    if (grounded && b.vy >= 0 && b.jumpLock <= 0 && !onGround(T, b)) {
      for (let h = 1; h <= 5; h++) {
        if (T.circleHit(b.x, b.y + h, R)) { b.y += h - 1; b.vy = 0; break; }
      }
    }

    let hooked = null;
    if (r.state === 1) hooked = updateHook(T, b, dt);
    if (r.state === 2) {
      ropeWrap(T, b, px, py);
      applyRopeConstraint(T, b);
    }
    return hooked;
  }

  // Compact rope representation used in network messages.
  function ropeToNet(b) {
    const r = b.rope;
    if (!r.state) return null;
    const q = (v) => Math.round(v * 10) / 10;
    const a = [];
    for (const p of r.anchors) a.push(q(p.x), q(p.y));
    return { s: r.state, hx: q(r.hx), hy: q(r.hy), a };
  }

  const Phys = { newBody, onGround, moveBody, resetRope, fireRope, stepBody, ropeToNet };

  const Shared = { C, WEAPONS, STYLES, Terrain, Phys, hash2, fbm, valueNoise, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Shared;
  else root.Shared = Shared;
})(this);
