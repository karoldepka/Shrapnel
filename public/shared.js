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

  // ---------- terrain (vector) ----------
  // The terrain is a density field sampled on a CELL-px grid. The surface is the 0.5 iso-contour of
  // that field, extracted with marching squares into line segments: collision, rope wrapping and
  // rendering all use that vector outline. Explosions lower the field inside a circle, which keeps
  // craters perfectly round and keeps every client bit-identical (only + - * / and sqrt are used).
  const CELL = 4;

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
    this.cell = CELL;
    this.nw = Math.ceil(this.w / CELL) + 1;
    this.nh = Math.ceil(this.h / CELL) + 1;
    this.f = new Float32Array(this.nw * this.nh);
    this.generate();
  }

  const edgeFalloff = (x, w, width) => {
    const e = Math.min(x, w - 1 - x);
    return e < width ? 1 - e / width : 0;
  };

  // Each generator returns, per column, a function y -> signed "distance" in px (positive = solid).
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
        return (d - 0.55) * 250;
      };
    },
    // mostly solid rock riddled with big chambers and tunnels: lots of ceilings to rope from
    caverns(x, s, w, h) {
      const ef = edgeFalloff(x, w, 120);
      return (y) => {
        const ny = y / h;
        if (y < 40) return 20;
        const chamber = fbm(x / 230, y / 150, s, 4);
        const tunnel = Math.abs(fbm(x / 160, y / 120, s + 999, 3) - 0.5);
        let open = chamber - 0.43 + Math.max(0, 0.06 - tunnel) * 6;
        open += 0.25 * Math.exp(-((ny - 0.45) * (ny - 0.45)) / 0.03); // wider in the middle band
        open -= ef * 0.6;
        if (ny > 0.9) open += (ny - 0.9) * 4; // let the water in at the bottom
        return (0.12 - open) * 250;
      };
    },
    // terraced mesas and tall sandstone pillars with flat caps, ledges and arches
    canyon(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const raw = fbm(x / 380, 1.5, s + 7, 3);
      const terrace = Math.floor(raw * 6) / 6 + (raw * 6 - Math.floor(raw * 6)) * 0.04;
      const ground = 0.92 - terrace * 0.55;
      const pillarN = fbm(x / 75, 0.5, s + 31, 2);
      const pillarTop = 0.18 + fbm(x / 120, 9.5, s + 61, 2) * 0.35;
      const inner = ef < 0.2;
      return (y) => {
        const ny = y / h;
        if (ef > 0.85) return -20;
        const gl = ground - ef * 0.3 + (fbm(x / 60, y / 60, s + 5, 3) - 0.5) * 0.05;
        let m = (ny - gl) * h;
        if (inner) {
          m = Math.max(m, Math.min((pillarN - 0.68) * 250, (ny - pillarTop) * h, (ground - ny) * h + 4));
          m = Math.max(m, Math.min((pillarN - 0.6) * 250, (ny - (pillarTop - 0.02)) * h, (pillarTop + 0.012 - ny) * h));
        }
        if (ef < 0.5 && ny > 0.1 && ny < ground - 0.06) {
          const slab = fbm(x / 170, y / 30, s + 4242, 3);
          m = Math.max(m, Math.min((slab - 0.67) * 150, (ny - 0.12) * h, (ground - 0.08 - ny) * h));
        }
        const arch = Math.min((0.03 - Math.abs(fbm(x / 150, y / 50, s + 77, 2) - 0.5)) * 300, (ny - (ground - 0.25)) * h, (ground - 0.02 - ny) * h);
        return Math.min(m, -arch);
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
        return (d - 0.53) * 250;
      };
    },
    // jagged ridged peaks, floating rocks and a lava sea
    volcano(x, s, w, h) {
      const ef = edgeFalloff(x, w, 200);
      const n = fbm(x / 260, 2.5, s + 77, 4);
      const ridge = 1 - Math.abs(2 * n - 1);
      const ground = 0.95 - ridge * 0.55;
      return (y) => {
        const ny = y / h;
        let d = fbm(x / 120, y / 120, s, 4) * 0.5 + 0.25;
        d += (ny - ground) * 2.2;
        if (ny > 0.08 && ny < ground - 0.08) d += Math.max(0, fbm(x / 130, y / 95, s + 4242, 4) - 0.56) * 3.8;
        d -= ef * ef * 1.2;
        if (y < 70) d -= (70 - y) / 70;
        return (d - 0.55) * 250;
      };
    },
  };

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  Terrain.prototype.generate = function () {
    const nw = this.nw, nh = this.nh, f = this.f;
    const s = this.seed % 1000003;
    const gen = GEN[STYLES[this.style].key];
    for (let i = 0; i < nw; i++) {
      const col = gen(i * CELL, s, this.w, this.h);
      for (let j = 0; j < nh; j++) f[j * nw + i] = clamp01(0.5 + col(j * CELL) / (2 * CELL));
    }
  };

  // Field value at grid node (outside the map: empty, except below the bottom which is solid).
  Terrain.prototype.node = function (i, j) {
    if (i < 0 || i >= this.nw || j < 0) return 0;
    if (j >= this.nh) return 1;
    return this.f[j * this.nw + i];
  };

  // Bilinearly interpolated field value.
  Terrain.prototype.value = function (x, y) {
    const fx = x / CELL, fy = y / CELL;
    const i = Math.floor(fx), j = Math.floor(fy);
    const tx = fx - i, ty = fy - j;
    const nw = this.nw;
    let a, b, c, d;
    if (i >= 0 && j >= 0 && i + 1 < nw && j + 1 < this.nh) {
      const k = j * nw + i, f = this.f;
      a = f[k]; b = f[k + 1]; c = f[k + nw]; d = f[k + nw + 1];
    } else {
      a = this.node(i, j); b = this.node(i + 1, j); c = this.node(i, j + 1); d = this.node(i + 1, j + 1);
    }
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };

  Terrain.prototype.solid = function (x, y) {
    if (x < 0 || x >= this.w || y < 0) return false;
    if (y >= this.h) return true;
    return this.value(x, y) >= 0.5;
  };

  // Cut a round hole. Returns the affected rect [x0, y0, x1, y1] in px.
  Terrain.prototype.carve = function (cx, cy, r) {
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
    const reach = r + 2 * CELL, nw = this.nw, f = this.f;
    const i0 = Math.max(0, Math.floor((cx - reach) / CELL)), i1 = Math.min(nw - 1, Math.ceil((cx + reach) / CELL));
    const j0 = Math.max(0, Math.floor((cy - reach) / CELL)), j1 = Math.min(this.nh - 1, Math.ceil((cy + reach) / CELL));
    for (let j = j0; j <= j1; j++) {
      const dy = j * CELL - cy;
      for (let i = i0; i <= i1; i++) {
        const dx = i * CELL - cx;
        const v = 0.5 + (Math.sqrt(dx * dx + dy * dy) - r) / (2 * CELL);
        const k = j * nw + i;
        if (v < f[k]) f[k] = v < 0 ? 0 : v;
      }
    }
    return [i0 * CELL, j0 * CELL, i1 * CELL, j1 * CELL];
  };

  // ---- marching squares
  // corners: tl=8, tr=4, br=2, bl=1. edges: 0=top(tl-tr) 1=right(tr-br) 2=bottom(bl-br) 3=left(tl-bl)
  const CASE_EDGES = [
    null, [3, 2], [2, 1], [3, 1], [0, 1], null, [0, 2], [0, 3],
    [0, 3], [0, 2], null, [0, 1], [3, 1], [2, 1], [3, 2], null,
  ];
  const SHARED_CORNER = { '0,1': 1, '1,2': 2, '2,3': 3, '0,3': 0 }; // edge pair -> corner index (tl,tr,br,bl)
  const CORNER_BIT = [8, 4, 2, 1];

  // Writes this cell's contour segments into out as x1,y1,x2,y2 (oriented so solid is on the
  // right-hand side, y pointing down). Returns the number of segments (0..2).
  Terrain.prototype.cellSegs = function (i, j, out) {
    let a, b, c, d;
    const nw = this.nw;
    if (i >= 0 && j >= 0 && i + 1 < nw && j + 1 < this.nh) {
      const k = j * nw + i, f = this.f;
      a = f[k]; b = f[k + 1]; c = f[k + nw + 1]; d = f[k + nw];
    } else {
      a = this.node(i, j); b = this.node(i + 1, j); c = this.node(i + 1, j + 1); d = this.node(i, j + 1);
    }
    const cs = (a >= 0.5 ? 8 : 0) | (b >= 0.5 ? 4 : 0) | (c >= 0.5 ? 2 : 0) | (d >= 0.5 ? 1 : 0);
    if (cs === 0 || cs === 15) return 0;
    const x0 = i * CELL, y0 = j * CELL;
    let pairs;
    if (cs === 5 || cs === 10) {
      const center = (a + b + c + d) / 4 >= 0.5;
      // 5: tr+bl solid, 10: tl+br solid
      pairs = (cs === 5) === center ? [[0, 3], [2, 1]] : [[0, 1], [3, 2]];
    } else pairs = [CASE_EDGES[cs]];
    let n = 0;
    for (const [e1, e2] of pairs) {
      let px1, py1, px2, py2;
      for (let q = 0; q < 2; q++) {
        const e = q ? e2 : e1;
        let px, py;
        if (e === 0) { px = x0 + CELL * ((0.5 - a) / (b - a)); py = y0; }
        else if (e === 1) { px = x0 + CELL; py = y0 + CELL * ((0.5 - b) / (c - b)); }
        else if (e === 2) { px = x0 + CELL * ((0.5 - d) / (c - d)); py = y0 + CELL; }
        else { px = x0; py = y0 + CELL * ((0.5 - a) / (d - a)); }
        if (q) { px2 = px; py2 = py; } else { px1 = px; py1 = py; }
      }
      // orient: pick a reference corner and make sure solid ends up on the right
      const key = e1 < e2 ? e1 + ',' + e2 : e2 + ',' + e1;
      const ci = key in SHARED_CORNER ? SHARED_CORNER[key] : 0;
      const cx = x0 + (ci === 1 || ci === 2 ? CELL : 0), cy = y0 + (ci >= 2 ? CELL : 0);
      const cornerSolid = (cs & CORNER_BIT[ci]) !== 0;
      const cross = (px2 - px1) * (cy - py1) - (py2 - py1) * (cx - px1);
      if ((cross > 0) !== cornerSolid) { let t = px1; px1 = px2; px2 = t; t = py1; py1 = py2; py2 = t; }
      out[n * 4] = px1; out[n * 4 + 1] = py1; out[n * 4 + 2] = px2; out[n * 4 + 3] = py2;
      n++;
    }
    return n;
  };

  // Solid polygons of a cell (for rendering), clockwise on screen. Returns an array of point arrays.
  Terrain.prototype.cellPolys = function (i, j) {
    const a = this.node(i, j), b = this.node(i + 1, j), c = this.node(i + 1, j + 1), d = this.node(i, j + 1);
    const v = [a, b, c, d];
    const x0 = i * CELL, y0 = j * CELL;
    const P = [[x0, y0], [x0 + CELL, y0], [x0 + CELL, y0 + CELL], [x0, y0 + CELL]];
    const cut = (k) => { // crossing on the edge from corner k to corner k+1
      const k2 = (k + 1) & 3, t = (0.5 - v[k]) / (v[k2] - v[k]);
      return [P[k][0] + (P[k2][0] - P[k][0]) * t, P[k][1] + (P[k2][1] - P[k][1]) * t];
    };
    const sol = v.map((x) => x >= 0.5);
    const saddle = sol[0] === sol[2] && sol[1] === sol[3] && sol[0] !== sol[1];
    if (saddle && (a + b + c + d) / 4 < 0.5) {
      const polys = [];
      for (let k = 0; k < 4; k++) if (sol[k]) polys.push([cut((k + 3) & 3), P[k], cut(k)]);
      return polys;
    }
    const poly = [];
    for (let k = 0; k < 4; k++) {
      if (sol[k]) poly.push(P[k]);
      if (sol[k] !== sol[(k + 1) & 3]) poly.push(cut(k));
    }
    return poly.length >= 3 ? [poly] : [];
  };

  // Surface normal (pointing out of the terrain) from the field gradient.
  Terrain.prototype.normalAt = function (x, y) {
    for (let h = 1.5; h <= 12; h *= 2) {
      const gx = this.value(x + h, y) - this.value(x - h, y);
      const gy = this.value(x, y + h) - this.value(x, y - h);
      const l = Math.hypot(gx, gy);
      if (l > 1e-6) return { x: -gx / l, y: -gy / l };
    }
    return { x: 0, y: -1 };
  };

  const SEGS = new Float64Array(8);
  // Deepest contact between a circle and the terrain outline:
  // { nx, ny, depth } with the normal pointing out of the terrain, or null if not touching.
  // Distance comes from the vector outline; inside/outside from the field (robust at corners).
  Terrain.prototype.contact = function (x, y, r) {
    const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL);
    const j0 = Math.floor((y - r) / CELL), j1 = Math.floor((y + r) / CELL);
    let best = Infinity, qx = 0, qy = 0;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const n = this.cellSegs(i, j, SEGS);
        for (let s = 0; s < n; s++) {
          const x1 = SEGS[s * 4], y1 = SEGS[s * 4 + 1], dx = SEGS[s * 4 + 2] - x1, dy = SEGS[s * 4 + 3] - y1;
          const l2 = dx * dx + dy * dy;
          let t = l2 > 1e-12 ? ((x - x1) * dx + (y - y1) * dy) / l2 : 0;
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const px = x1 + dx * t, py = y1 + dy * t;
          const d2 = (x - px) * (x - px) + (y - py) * (y - py);
          if (d2 < best) { best = d2; qx = px; qy = py; }
        }
      }
    }
    const inside = this.solid(x, y);
    if (best === Infinity) {
      if (!inside) return null;
      const nn = this.normalAt(x, y); // buried deeper than r: climb out along the gradient
      return { nx: nn.x, ny: nn.y, depth: 2 };
    }
    const d = Math.sqrt(best);
    if (!inside && d >= r) return null;
    let nx, ny;
    if (d < 1) { const nn = this.normalAt(x, y); nx = nn.x; ny = nn.y; }
    else if (inside) { nx = (qx - x) / d; ny = (qy - y) / d; }
    else { nx = (x - qx) / d; ny = (y - qy) / d; }
    return { nx, ny, depth: inside ? r + d : r - d };
  };

  Terrain.prototype.circleHit = function (x, y, r) {
    const c = this.contact(x, y, r);
    return c !== null && c.depth > 0.05;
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

  // Ground contact: touching something below whose surface is walkable (not too steep).
  function groundContact(T, b) {
    const c = T.contact(b.x, b.y + 1.5, R);
    return c && c.ny < -0.5 ? c : null;
  }
  const onGround = (T, b) => !!groundContact(T, b);

  // Push the body out of the terrain along the contact normal and cancel velocity into the surface.
  function resolve(T, b, bounce) {
    let hit = null;
    for (let it = 0; it < 4; it++) {
      const c = T.contact(b.x, b.y, R);
      if (!c || c.depth <= 1e-3) break;
      hit = c;
      b.x += c.nx * c.depth;
      b.y += c.ny * c.depth;
      const vn = b.vx * c.nx + b.vy * c.ny;
      if (vn < 0) {
        const e = -vn > 120 ? bounce : 0;
        b.vx -= (1 + e) * vn * c.nx;
        b.vy -= (1 + e) * vn * c.ny;
      }
    }
    return hit;
  }

  // Move by velocity in <=2px substeps, resolving contacts after each.
  function integrate(T, b, dt, bounce) {
    const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 2));
    const h = dt / steps;
    let hit = null;
    for (let i = 0; i < steps; i++) {
      b.x += b.vx * h;
      b.y += b.vy * h;
      const c = resolve(T, b, bounce);
      if (c) hit = c;
    }
    return hit;
  }

  // Positional move with collision (used by the rope constraint); does not add velocity.
  function moveBody(T, b, dx, dy) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
    const vx = b.vx, vy = b.vy;
    for (let i = 0; i < steps; i++) {
      b.x += dx / steps;
      b.y += dy / steps;
      resolve(T, b, 0);
    }
    b.vx = vx; b.vy = vy;
  }

  // While digging, the body creeps toward the aim point as the tunnel opens in front of it.
  const DIG_SPEED = 70;
  function digMove(T, b, aim, dt) {
    const dx = Math.cos(aim), dy = Math.sin(aim);
    if (dy < -0.3 && b.vy > 0) b.vy = 0; // tunnelling upward: hold against gravity
    moveBody(T, b, dx * DIG_SPEED * dt, dy * DIG_SPEED * dt);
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
      moveBody(T, b, A.x + nx * r.len - b.x, A.y + ny * r.len - b.y);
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
    resolve(T, b, 0); // never start a step inside the terrain
    const g = b.jumpLock <= 0 ? groundContact(T, b) : null;
    b.grounded = !!g;

    if (attached) {
      const maxLen = C.ROPE_MAX - ropeFixedLength(b);
      if (input.up) r.len = Math.max(6, r.len - 210 * dt);
      if (input.down) r.len = Math.min(Math.max(6, maxLen), r.len + 210 * dt);
    }

    if (b.jumpQueued > 0 && !g && b.jumpLock <= 0) {
      // on a steep slope / wedged / against a wall: jump away from the surface
      const c = T.contact(b.x, b.y + 2, R) || T.contact(b.x + 2, b.y, R) || T.contact(b.x - 2, b.y, R);
      if (c && c.ny < 0.3) {
        b.vx = c.nx * 190 + dir * 60;
        b.vy = Math.min(-200, c.ny * 285);
        b.jumpQueued = 0; b.jumpLock = 0.15;
      }
    }

    let walking = false;
    if (g) {
      if (b.jumpQueued > 0) {
        b.vy = -285; b.vx += dir * 50;
        b.jumpQueued = 0; b.jumpLock = 0.12;
      } else {
        // walk along the surface tangent; no gravity while standing, so gentle slopes don't slide
        const tx = -g.ny, ty = g.nx;
        const cur = b.vx * tx + b.vy * ty;
        const nv = cur + (dir * 115 - cur) * Math.min(1, dt * (dir ? 14 : 20));
        b.vx = tx * nv; b.vy = ty * nv;
        walking = true;
        if (dir) b.walkPhase += dt * 14;
      }
    } else if (attached) {
      b.vx += dir * 430 * dt;
    } else if (dir && b.vx * dir < 150) {
      b.vx += dir * 300 * dt;
    }

    if (!walking) b.vy += C.GRAVITY * dt;
    const drag = attached ? 0.06 : 0.015;
    b.vx *= 1 - drag * dt; b.vy *= 1 - drag * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 1100) { b.vx *= 1100 / sp; b.vy *= 1100 / sp; }

    const px = b.x, py = b.y;
    integrate(T, b, dt, attached ? 0.4 : 0.2);

    // stay glued to the ground over bumps and when walking downhill
    if (walking && !groundContact(T, b)) {
      for (let k = 1; k <= 6; k++) {
        if (T.contact(b.x, b.y + k, R)) { b.y += k - 1; resolve(T, b, 0); break; }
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

  const Phys = { newBody, onGround, moveBody, digMove, resetRope, fireRope, stepBody, ropeToNet };

  const Shared = { C, WEAPONS, STYLES, Terrain, Phys, hash2, fbm, valueNoise, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = Shared;
  else root.Shared = Shared;
})(this);
