// Shrapnel client – Effects for server events: explosions, hits, deaths, pickups.
'use strict';

function fx(m) {
  switch (m.k) {
    case 'shot': {
      sfx.shot(m.x, m.y);
      for (let i = 0; i < 8; i++) {
        const a = m.a + rand(-0.3, 0.3), sp = rand(100, 300);
        particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.15, max: 0.15, size: 2, grav: 0, color: '#ffe08a' });
      }
      particles.push({ type: 'smoke', x: m.x, y: m.y, vx: Math.cos(m.a) * 30, vy: -10, life: 0.6, max: 0.6, size: 5, grav: 0, color: '200,200,200' });
      break;
    }
    case 'launch': sfx.launch(m.x, m.y); break;
    case 'snipe': {
      sfx.snipe(m.x, m.y);
      for (let i = 0; i < 10; i++) { const a = m.a + rand(-0.15, 0.15), sp = rand(150, 420); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.12, max: 0.12, size: 2, grav: 0, color: '#fff3c0' }); }
      particles.push({ type: 'smoke', x: m.x, y: m.y, vx: Math.cos(m.a) * 40, vy: -8, life: 0.9, max: 0.9, size: 4, grav: 0, color: '220,220,220' });
      break;
    }
    case 'rail': {
      sfx.rail(m.x, m.y);
      bolts.push({ pts: [[m.x, m.y], [m.ex, m.ey]], life: 0.35, max: 0.35, color: '#6fb8ff', w: 3 });
      for (const [x, y] of m.holes || []) applyCarve(x, y, m.r, false);
      for (let i = 0; i < 14; i++) { const t = Math.random(); particles.push({ type: 'spark', x: m.x + (m.ex - m.x) * t, y: m.y + (m.ey - m.y) * t, vx: rand(-30, 30), vy: rand(-30, 30), life: 0.5, max: 0.5, size: 1.4, grav: 0, color: '#9fd0ff' }); }
      if (m.id === myId) shake = Math.max(shake, 4);
      break;
    }
    case 'tesla': {
      sfx.tesla(m.pts[0][0], m.pts[0][1], m.pts.length > 2);
      const pts = [];
      for (let i = 0; i + 1 < m.pts.length; i++) { // jagged bolt between each pair
        const [ax, ay] = m.pts[i], [bx, by] = m.pts[i + 1], n = 7;
        for (let k = 0; k <= n; k++) { const t = k / n, j = k === 0 || k === n ? 0 : rand(-9, 9); pts.push([ax + (bx - ax) * t - ((by - ay) / (Math.hypot(bx - ax, by - ay) || 1)) * j, ay + (by - ay) * t + ((bx - ax) / (Math.hypot(bx - ax, by - ay) || 1)) * j]); }
      }
      bolts.push({ pts, life: 0.22, max: 0.22, color: '#9fe8ff', w: 2, jitter: true });
      break;
    }
    case 'tp':
      sfx.tp(m.x, m.y); sfx.tp(m.ex, m.ey);
      for (const [x, y, inw] of [[m.x, m.y, 0], [m.ex, m.ey, 1]]) for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, sp = rand(40, 140); particles.push({ type: 'spark', x: x + (inw ? Math.cos(a) * 20 : 0), y: y + (inw ? Math.sin(a) * 20 : 0), vx: Math.cos(a) * sp * (inw ? -0.5 : 1), vy: Math.sin(a) * sp * (inw ? -0.5 : 1), life: 0.45, max: 0.45, size: 1.6, grav: 0, color: `hsl(${rand(180, 320)},90%,70%)` }); }
      break;
    case 'airstrike':
      sfx.siren(m.x, cam.y + H / zoom / 2);
      strikeMarks.push({ x: m.x, life: 3 });
      break;
    case 'vortex': sfx.vortex(m.x, m.y); break;
    case 'stick': noise(volAt(m.x, m.y) * 0.3, 0.08, 'lowpass', 900, 300, 2); break;
    case 'beep': bell(volAt(m.x, m.y) * 0.08, 1800, 0.08); break;
    case 'catch': if (m.id === myId) noise(0.2, 0.05, 'bandpass', 1200, 800, 3); break;
    case 'bounce': if (Math.random() < 0.7) bell(volAt(m.x, m.y) * 0.05, rand(2400, 3200), 0.06, 0, METAL); break;
    case 'ricochet': noise(volAt(m.x, m.y) * 0.35, 0.12, 'bandpass', 3200, 900, 2); break;
    case 'mud': {
      applyFill(m.x, m.y, m.r);
      thump(volAt(m.x, m.y) * 0.4, 140, 50, 0.25); noise(volAt(m.x, m.y) * 0.3, 0.2, 'lowpass', 700, 150);
      for (let i = 0; i < 16; i++) { const a = Math.random() * TAU, sp = rand(60, 200); particles.push({ type: 'debris', x: m.x + Math.cos(a) * m.r, y: m.y + Math.sin(a) * m.r, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: rand(0.5, 1.2), max: 1.2, size: rand(1.5, 2.8), grav: 1, color: '#6b4a2a' }); }
      break;
    }
    case 'molotov':
      sfx.shatter(m.x, m.y);
      for (let i = 0; i < 10; i++) particles.push({ type: 'spark', x: m.x, y: m.y, vx: rand(-140, 140), vy: rand(-180, 20), life: 0.45, max: 0.45, size: 1.4, grav: 0.8, color: '#bfe6a8' });
      for (let i = 0; i < 14; i++) { const life = rand(0.3, 0.6); particles.push({ type: 'flame', x: m.x + rand(-6, 6), y: m.y + rand(-4, 2), vx: rand(-90, 90), vy: rand(-120, -20), life, max: life, size: 2, grav: 0 }); }
      break;
    case 'napalm': { // a whoomph: a low boom and a big rolling fireball
      const v = volAt(m.x, m.y);
      sfx.shatter(m.x, m.y); thump(v * 0.6, 70, 30, 0.7); noise(v * 0.6, 1.1, 'lowpass', 900, 120, 0.8);
      for (let i = 0; i < 34; i++) { const a = -Math.PI / 2 + rand(-1.4, 1.4), sp = rand(40, 220), life = rand(0.4, 0.9); particles.push({ type: 'flame', x: m.x + rand(-8, 8), y: m.y + rand(-6, 2), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life, max: life, size: 3, grav: 0 }); }
      for (let i = 0; i < 10; i++) particles.push({ type: 'smoke', x: m.x + rand(-14, 14), y: m.y - rand(4, 20), vx: rand(-20, 20), vy: rand(-50, -20), life: 1.6, max: 1.6, size: 6, grav: 0, color: '40,34,30' });
      break;
    }
    case 'spill':
      particles.push({ type: 'text', x: m.x, y: m.y - 30, vx: 0, vy: -25, life: 2, max: 2, text: `◆ ${m.n} up for grabs!`, color: '#ffe08a', grav: 0 });
      bell(volAt(m.x, m.y) * 0.08, 1568, 0.5); bell(volAt(m.x, m.y) * 0.06, 2093, 0.5, 0.08);
      break;
    case 'power': {
      const P = POWER_INFO[m.kind];
      bell(volAt(m.x, m.y) * 0.1, 1046, 0.6); bell(volAt(m.x, m.y) * 0.08, 1568, 0.6, 0.07); bell(volAt(m.x, m.y) * 0.07, 2093, 0.7, 0.14);
      for (let i = 0; i < 20; i++) { const a = Math.random() * TAU, sp = rand(60, 180); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5, max: 0.5, size: 1.8, grav: 0, color: P ? P.col : '#fff' }); }
      if (m.id !== myId && P) { const who = nameOf(m.id); feed.push({ parts: [[who.n, who.c], [' got ', '#9a92b0'], [P.name, P.col]], t: 5 }); }
      break;
    }
    case 'fuse': noise(volAt(m.x, m.y) * 0.3, 0.25, 'highpass', 5000, 2500); break;
    case 'portal': if (m.id !== myId) portalFx(m.x, m.y, m.ex, m.ey); break;
    case 'pad': if (m.id !== myId) padFx(m.x, m.y); break;
    case 'crush': {
      const v = volAt(m.x, m.y);
      thump(v * 0.6, 70, 30, 0.35); noise(v * 0.4, 0.3, 'lowpass', 600, 100);
      particles.push({ type: 'text', x: m.x, y: m.y - 22, vx: 0, vy: -40, life: 1, max: 1, text: 'CRUSH!', color: '#d8c3a5', grav: 0 });
      break;
    }
    case 'thud': {
      const v = volAt(m.x, m.y) * Math.min(1, m.v / 600);
      thump(v * 0.5, 60, 30, 0.25); noise(v * 0.25, 0.25, 'lowpass', 500, 90);
      for (let i = 0; i < 8; i++) particles.push({ type: 'smoke', x: m.x + rand(-10, 10), y: m.y, vx: rand(-60, 60), vy: rand(-30, -5), life: rand(0.4, 0.8), max: 0.8, size: rand(2.5, 4.5), grav: 0, color: '170,150,120' });
      break;
    }
    case 'lockon': {
      const v = m.id === myId ? 0.5 : volAt(m.x, m.y) * 0.5;
      bell(v * 0.18, 1760, 0.08, 0, METAL); bell(v * 0.18, 1760, 0.08, 0.12, METAL);
      break;
    }
    case 'sentrydown':
      for (let i = 0; i < 14; i++) particles.push({ type: 'debris', x: m.x + rand(-6, 6), y: m.y - 8, vx: rand(-160, 160), vy: rand(-260, -60), life: rand(0.6, 1.2), max: 1.2, size: rand(1.5, 3), grav: 1, color: '#59626e' });
      if (m.id === myId) particles.push({ type: 'text', x: m.x, y: m.y - 30, vx: 0, vy: -35, life: 1.6, max: 1.6, text: 'SENTRY DOWN', color: '#ffd59a', grav: 0, big: true });
      break;
    case 'bubble': {
      sfx.bubble(m.x, m.y);
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; particles.push({ type: 'spark', x: m.x + Math.cos(a) * 8, y: m.y + Math.sin(a) * 8, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.3, max: 0.3, size: 1.5, grav: 0, color: '#9fe4ff' }); }
      break;
    }
    case 'ragespent': // our kill used up the kept Berserker bonus
      particles.push({ type: 'text', x: m.x, y: m.y - 30, vx: 0, vy: -35, life: 1.4, max: 1.4, text: 'RAGE SPENT', color: '#ff8a7a', grav: 0, big: true });
      break;
    case 'berserk': {
      sfx.roar(m.x, m.y);
      for (let i = 0; i < 24; i++) { const a = Math.random() * TAU, sp = rand(60, 200); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: rand(0.3, 0.6), max: 0.6, size: rand(1.4, 2.4), grav: 0.3, color: i % 3 ? '#ff3b30' : '#ffb0a0' }); }
      particles.push({ type: 'text', x: m.x, y: m.y - 26, vx: 0, vy: -40, life: 1.3, max: 1.3, text: 'BERSERK!', color: '#ff3b30', grav: 0, big: m.id === myId });
      if (m.id === myId) shake = Math.max(shake, 4);
      break;
    }
    case 'bubble': {
      sfx.bubble(m.x, m.y);
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; particles.push({ type: 'spark', x: m.x + Math.cos(a) * 8, y: m.y + Math.sin(a) * 8, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.3, max: 0.3, size: 1.5, grav: 0, color: '#9fe4ff' }); }
      break;
    }
    case 'lance': {
      sfx.charge(m.x, m.y);
      for (let i = 0; i < 10; i++) particles.push({ type: 'smoke', x: m.x - m.f * 4 + rand(-4, 4), y: m.y + R, vx: -m.f * rand(40, 140), vy: rand(-60, -10), life: rand(0.4, 0.8), max: 0.8, size: rand(2.5, 4), grav: 0, color: '190,170,140' });
      if (m.id === myId) particles.push({ type: 'text', x: m.x, y: m.y - 26, vx: 0, vy: -40, life: 1, max: 1, text: 'CHARGE!', color: '#ffd24a', grav: 0, big: true });
      break;
    }
    case 'chop': { // a thrown axe bites into the ground
      sfx.chop(m.x, m.y);
      for (let i = 0; i < 6; i++) { const a = Math.random() * TAU, sp = rand(30, 110); particles.push({ type: 'debris', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: rand(0.3, 0.6), max: 0.6, size: rand(1, 1.8), grav: 1, color: '#7a5a3a' }); }
      break;
    }
    case 'axehit': {
      sfx.axeHit(m.x, m.y);
      for (let i = 0; i < 10; i++) { const a = (m.f > 0 ? 0 : Math.PI) + rand(-1, 1), sp = rand(60, 200); particles.push({ type: 'debris', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: rand(0.4, 0.8), max: 0.8, size: rand(1.2, 2), grav: 1, color: '#c0182f' }); }
      particles.push({ type: 'text', x: m.x, y: m.y - 18, vx: 0, vy: -45, life: 1, max: 1, text: 'CHOP!', color: '#ffb347', grav: 0, big: m.id === myId });
      break;
    }
    case 'lancehit': {
      sfx.lanceHit(m.x, m.y);
      if (m.id === myId) shake = Math.max(shake, 5);
      for (let i = 0; i < 14; i++) { const a = (m.f > 0 ? 0 : Math.PI) + rand(-0.9, 0.9), sp = rand(80, 260); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: rand(0.2, 0.45), max: 0.45, size: rand(1.2, 2.2), grav: 0.5, color: i % 3 ? '#ffe08a' : '#ffffff' }); }
      particles.push({ type: 'text', x: m.x, y: m.y - 18, vx: 0, vy: -45, life: 1, max: 1, text: 'SKEWERED!', color: '#ff6b4a', grav: 0, big: m.id === myId });
      break;
    }
    case 'shieldhit':
      sfx.shieldHit(m.x, m.y, m.b);
      for (let i = 0; i < 5; i++) particles.push({ type: 'spark', x: m.x, y: m.y, vx: rand(-110, 110), vy: rand(-110, 110), life: 0.22, max: 0.22, size: 1.4, grav: 0, color: m.b ? '#9fe4ff' : '#ffe38a' });
      break;
    case 'deflect':
      particles.push({ type: 'text', x: m.x, y: m.y - 10, vx: 0, vy: -50, life: 0.7, max: 0.7, text: 'DEFLECT', color: '#ffd66b', grav: 0 });
      break;
    case 'clank':
      sfx.clank(m.x, m.y);
      for (let i = 0; i < 6; i++) particles.push({ type: 'spark', x: m.x + rand(-26, 26), y: m.y + rand(-4, 4), vx: rand(-90, 90), vy: rand(-110, 10), life: 0.3, max: 0.3, size: 1.5, grav: 0.6, color: '#ffe2a0' });
      break;
    case 'pod': sfx.pod(m.x, m.y); particles.push({ type: 'smoke', x: m.x, y: m.y, vx: -Math.cos(m.a) * 50, vy: -Math.sin(m.a) * 50 - 10, life: 0.5, max: 0.5, size: 3, grav: 0, color: '230,225,220' }); break;
    case 'head': {
      const mine = m.by === myId, vic = m.id === myId;
      sfx.head(m.x, m.y, mine);
      particles.push({ type: 'text', x: m.x, y: m.y - 22, vx: 0, vy: -40, life: 1.4, max: 1.4, text: 'HEADSHOT!', color: '#ff4a6b', grav: 0, big: true });
      for (let i = 0; i < 14; i++) { const a = Math.random() * TAU, sp = rand(60, 200); particles.push({ type: 'debris', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, life: rand(0.5, 1), max: 1, size: rand(1.2, 2.2), grav: 1, color: '#c0182f' }); }
      if (mine) showAnnounce('HEADSHOT', '#ff4a6b', 1.2);
      if (vic) me.hurtFlash = 1;
      break;
    }
    case 'armor':
      sfx.armor(m.x, m.y);
      particles.push({ type: 'text', x: m.x, y: m.y - 14, vx: 0, vy: -35, life: 1.4, max: 1.4, text: '+50 armor', color: '#9cc8ff', grav: 0 });
      for (let i = 0; i < 12; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, life: 0.45, max: 0.45, size: 2, grav: 0, color: '#bcd8ff' }); }
      break;
    case 'flag': flagFx(m); break;
    case 'hill': // King of the Hill: the hill appeared somewhere (new)
      feed.push({ parts: [['♛ The hill moved', '#ffd34a']], t: 4 });
      sfx.flag('return');
      for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; particles.push({ type: 'spark', x: m.x + Math.cos(a) * 110, y: m.y + Math.sin(a) * 110, vx: -Math.cos(a) * 60, vy: -Math.sin(a) * 60, life: 0.9, max: 0.9, size: 2.5, grav: 0, color: '#ffd34a' }); }
      break;
    case 'dom': { // Domination: a point captured (e 'cap') or lost to neutral (e 'lost')
      const col = TEAM_COLORS[m.team], ours = m.team === me.team;
      if (m.e === 'cap') {
        feed.push({ parts: [[TEAM_NAMES[m.team], col], [' took point ', '#9a92b0'], [m.p, col]], t: 5 });
        sfx.flag(ours ? 'cap' : 'lose');
        if (!announce || announce.t <= 0.3) showAnnounce(ours ? `POINT ${m.p} CAPTURED` : `POINT ${m.p} LOST`, col, 1.6);
        for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, sp = rand(60, 220); particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.8, max: 0.8, size: 2.5, grav: 60, color: col }); }
      } else {
        feed.push({ parts: [[TEAM_NAMES[m.team], col], [' lost point ', '#9a92b0'], [m.p, col]], t: 5 });
        if (ours) sfx.flag('alarm');
      }
      break;
    }
    case 'mg': {
      sfx.mg(m.x, m.y);
      for (let i = 0; i < 3; i++) {
        const a = m.a + rand(-0.25, 0.25), sp = rand(120, 260);
        particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.08, max: 0.08, size: 1.8, grav: 0, color: '#ffe08a' });
      }
      break;
    }
    case 'fdmg': {
      const p = posOf(m.id);
      if (p) particles.push({ type: 'text', x: p.x + rand(-6, 6), y: p.y - 16, vx: 0, vy: -50, life: 0.8, max: 0.8, text: '-' + m.d, color: '#ff9a3c', grav: 0 });
      break;
    }
    case 'ldmg': {
      const p = posOf(m.id);
      if (p) particles.push({ type: 'text', x: p.x + rand(-6, 6), y: p.y - 16, vx: 0, vy: -50, life: 0.8, max: 0.8, text: '-' + m.d, color: '#7ff3ff', grav: 0 });
      break;
    }
    case 'throw': sfx.throw(m.x, m.y); break;
    case 'rope': sfx.rope(m.x, m.y); break;
    case 'hook': if (m.id !== myId) sfx.hook(m.x, m.y); break;
    case 'splash':
      sfx.splash(m.x, m.y);
      for (let i = 0; i < 25; i++) particles.push({ type: 'drop', x: m.x + rand(-6, 6), y: m.y, vx: rand(-90, 90), vy: rand(-320, -90), life: rand(0.5, 1), max: 1, size: rand(1.5, 3), grav: 1, color: theme.splash });
      break;
    case 'gem': {
      // make it obvious who got it: yours is big and bright, others show their name
      const mine = m.id === myId, who = mine ? null : remotes.get(m.id);
      sfx.gem(m.x, m.y, mine);
      if (mine) { me.gemFlash = 1; particles.push({ type: 'text', x: m.x, y: m.y - 14, vx: 0, vy: -45, life: 1.4, max: 1.4, text: '+' + m.v + ' ◆' + (m.air ? ' mid-air!' : ''), color: '#7ff7ff', grav: 0, big: true }); }
      else particles.push({ type: 'text', x: m.x, y: m.y - 12, vx: 0, vy: -35, life: 1.1, max: 1.1, text: (who ? who.name : '?') + ' +' + m.v, color: who ? who.color : '#bbb', grav: 0 });
      for (let i = 0; i < 10; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.4, max: 0.4, size: 1.6, grav: 0, color: '#aef8ff' }); }
      break;
    }
    case 'pickup':
      sfx.pickup(m.x, m.y);
      particles.push({ type: 'text', x: m.x, y: m.y - 14, vx: 0, vy: -35, life: 1.5, max: 1.5, text: '+40', color: '#6bff8a', grav: 0 });
      for (let i = 0; i < 16; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x: m.x, y: m.y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 0.5, max: 0.5, size: 2, grav: 0, color: '#9cffb0' }); }
      break;
  }
}

function explosionFx(x, y, r, small, mini) {
  if (mini) { // rocket pod: a sharp little blast
    sfx.miniboom(x, y);
    shake = Math.max(shake, 2.5 * clamp(1 - Math.hypot(x - (cam.x + W / zoom / 2), y - (cam.y + H / zoom / 2)) / 700, 0, 1));
    particles.push({ type: 'flash', x, y, life: 0.15, max: 0.15, size: r * 1.6, grav: 0, vx: 0, vy: 0 });
    for (let i = 0; i < 10; i++) { const a = Math.random() * TAU, sp = rand(60, 260); particles.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.15, 0.4), max: 0.4, size: 1.6, grav: 0.5, color: Math.random() < 0.5 ? '#ffd27a' : '#ff8a3d' }); }
    for (let i = 0; i < 3; i++) particles.push({ type: 'smoke', x: x + rand(-4, 4), y: y + rand(-4, 4), vx: rand(-20, 20), vy: rand(-30, -5), life: rand(0.6, 1.1), max: 1.1, size: rand(4, 7), grav: 0, color: '70,64,66' });
    return;
  }
  sfx.boom(x, y, !small);
  const d = Math.hypot(x - (cam.x + W / zoom / 2), y - (cam.y + H / zoom / 2));
  shake = Math.max(shake, (small ? 2 : r * 0.35) * clamp(1 - d / 900, 0, 1));
  particles.push({ type: 'flash', x, y, life: small ? 0.12 : 0.25, max: small ? 0.12 : 0.25, size: r * 1.3, grav: 0, vx: 0, vy: 0 });
  if (small) {
    for (let i = 0; i < 6; i++) { const a = Math.random() * TAU; particles.push({ type: 'spark', x, y, vx: Math.cos(a) * 150, vy: Math.sin(a) * 150, life: 0.2, max: 0.2, size: 1.5, grav: 0.3, color: '#ffd27a' }); }
    return;
  }
  particles.push({ type: 'ring', x, y, life: 0.35, max: 0.35, size: r * 1.9, grav: 0, vx: 0, vy: 0 });
  for (let i = 0; i < r; i++) {
    const a = Math.random() * TAU, sp = rand(80, 420);
    particles.push({ type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rand(0.2, 0.6), max: 0.6, size: rand(1.5, 2.5), grav: 0.6, color: Math.random() < 0.5 ? '#ffd27a' : '#ff8a3d' });
  }
  for (let i = 0; i < r * 0.5; i++) {
    const a = Math.random() * TAU, sp = rand(10, 70);
    particles.push({ type: 'smoke', x: x + Math.cos(a) * r * 0.4, y: y + Math.sin(a) * r * 0.4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, life: rand(0.8, 1.8), max: 1.8, size: rand(6, 13), grav: 0, color: Math.random() < 0.3 ? '90,80,80' : '60,55,60' });
  }
}

function deathFx(x, y, color) {
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * TAU, sp = rand(60, 260);
    particles.push({ type: 'debris', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, life: rand(0.8, 1.6), max: 1.6, size: rand(1.5, 3), grav: 1, color });
  }
}
