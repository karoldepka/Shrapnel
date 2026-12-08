// Shrapnel client – HUD: health, weapon bar, scores, timers, minimap, kill feed, announcements and help.
'use strict';

// an arrow at the screen edge pointing at something off-screen (world coordinates)
function edgeArrow(x, y, col, label) {
  const sxp = (x - cam.x) * zoom, syp = (y - cam.y) * zoom;
  if (sxp > 0 && sxp < W && syp > 0 && syp < H) return;
  const ang = Math.atan2(syp - H / 2, sxp - W / 2);
  const ex = clamp(W / 2 + Math.cos(ang) * W, 30, W - 30), ey = clamp(H / 2 + Math.sin(ang) * H, 30, H - 30);
  ctx.save(); ctx.translate(ex, ey);
  if (label) { ctx.fillStyle = col; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, -Math.cos(ang) * 16, -Math.sin(ang) * 16 + 4); }
  ctx.rotate(ang);
  ctx.fillStyle = col; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -9); ctx.lineTo(-2, 0); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawHud() {
  // hurt vignette
  if (me.hurtFlash > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(255,0,0,0)');
    g.addColorStop(1, `rgba(200,0,0,${me.hurtFlash * 0.6})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (me.alive && me.hp <= 30) { // low health: pulsing red edges
    const p = (0.5 + 0.5 * Math.sin(time * (4 + (30 - me.hp) / 6))) * (1 - me.hp / 40);
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(120,0,0,0)'); g.addColorStop(1, `rgba(150,0,0,${0.25 + p * 0.35})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // crosshair
  const cx = mouse.x, cy = mouse.y;
  ctx.strokeStyle = me.rope.state === 2 ? '#ffd59a' : '#fff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, TAU);
  ctx.moveTo(cx - 13, cy); ctx.lineTo(cx - 4, cy);
  ctx.moveTo(cx + 4, cy); ctx.lineTo(cx + 13, cy);
  ctx.moveTo(cx, cy - 13); ctx.lineTo(cx, cy - 4);
  ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy + 13);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(cx - 1, cy - 1, 2, 2);
  if (hitMark > 0) { // hit marker
    const a = hitMark, k = 5 + (1 - a) * 4;
    ctx.strokeStyle = hitKill ? `rgba(255,70,70,${a})` : `rgba(255,255,255,${a})`; ctx.lineWidth = hitKill ? 2.5 : 2;
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { ctx.moveTo(cx + sx * k, cy + sy * k); ctx.lineTo(cx + sx * (k + 6), cy + sy * (k + 6)); }
    ctx.stroke();
  }

  // rope range hint: dim crosshair if target beyond rope reach
  if (me.alive && me.rope.state === 0) {
    const wx = cam.x + mouse.x / zoom, wy = cam.y + mouse.y / zoom;
    if (Math.hypot(wx - me.x, wy - me.y) > Phys.ropeMax(me)) {
      ctx.fillStyle = 'rgba(255,120,100,0.8)';
      ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText('out of rope range', cx + 14, cy + 16);
    }
  }

  // HP + weapons panel (bottom-left)
  // weapon grid: one column per number key (pressing it again goes down the column)
  const rows = Math.ceil(WEAPONS.length / 10), SW = 44, SH = 30, panelH = Math.max(70, rows * (SH + 3) + 14);
  const px = 16, py = H - panelH - 16;
  ctx.fillStyle = 'rgba(12,10,26,0.7)';
  roundRect(px, py, 170 + 10 * (SW + 3) + 6, panelH, 10); ctx.fill();
  ctx.fillStyle = '#ffd59a'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'left';
  if (panelH > 80) {
    ctx.fillText(WEAPONS[me.weapon].name, px + 12, py + 78);
    const tip = WEAPON_TIPS[WEAPONS[me.weapon].key];
    if (tip) { // wrapped into the space left of the grid
      ctx.save(); ctx.font = '9px system-ui, sans-serif'; ctx.fillStyle = '#9a92b0';
      let line = '', ly = py + 91;
      for (const word of tip.split(' ')) {
        if (line && ctx.measureText(line + ' ' + word).width > 150) { ctx.fillText(line, px + 12, ly); ly += 11; line = word; } else line = line ? line + ' ' + word : word;
      }
      if (line) ctx.fillText(line, px + 12, ly);
      ctx.restore();
    }
  }
  ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = me.color; ctx.fillText(me.name, px + 12, py + 20);
  const hpw = 130, hp = me.alive ? me.hp : 0, mhp = me.maxHp || C.MAX_HP, fr = hp / mhp;
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 12, py + 30, hpw, 10);
  ctx.fillStyle = fr > 0.5 ? '#5fe07a' : fr > 0.25 ? '#ffc94a' : '#ff5b4a';
  ctx.fillRect(px + 12, py + 30, hpw * Math.min(1, fr), 10);
  if (fr > 1) { ctx.fillStyle = '#b48cff'; ctx.fillRect(px + 12, py + 30, hpw * Math.min(1, fr - 1), 4); } // over the max (starting health)
  if (me.armor > 0) { ctx.fillStyle = '#8fc0ff'; ctx.fillRect(px + 12, py + 42, (hpw * me.armor) / 100, 4); }
  ctx.fillStyle = '#fff'; ctx.font = '11px system-ui, sans-serif';
  ctx.fillText(`${Math.round(hp)} HP` + (me.armor > 0 ? ` · ${Math.round(me.armor)} armor` : ''), px + 12, py + 58);
  // jetpack fuel (vertical gauge)
  const jf = me.alive ? me.jetFuel ?? 1 : 0;
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(px + 148, py + 28, 6, 32);
  ctx.fillStyle = jf > 0.25 ? '#7fd6ff' : '#ff8a4a';
  ctx.fillRect(px + 148, py + 28 + 32 * (1 - jf), 6, 32 * jf);
  ctx.fillStyle = '#b8afcf'; ctx.textAlign = 'right';
  ctx.fillText(`K ${me.kills}  D ${me.deaths}`, px + 152, py + 20); ctx.textAlign = 'left';
  for (let i = 0; i < WEAPONS.length; i++) {
    const bx = px + 166 + (i % 10) * (SW + 3), by = py + 7 + Math.floor(i / 10) * (SH + 3);
    const sel = i === me.weapon;
    if (wOff[i]) { // switched off in the match settings: a dim, crossed-out slot
      ctx.fillStyle = 'rgba(255,255,255,0.025)'; roundRect(bx, by, SW, SH, 5); ctx.fill();
      ctx.globalAlpha = 0.25; ctx.save(); ctx.translate(bx + 14, by + 13); ctx.scale(1.15, 1.15); drawWeapon(i, 0, 1); ctx.restore(); ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,90,74,0.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx + 4, by + SH - 4); ctx.lineTo(bx + SW - 4, by + 4); ctx.stroke();
      ctx.fillStyle = '#5d5670'; ctx.font = '8px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(WEAPONS[i].short || WEAPONS[i].name, bx + SW / 2, by + SH - 3); ctx.textAlign = 'left';
      continue;
    }
    ctx.fillStyle = sel ? 'rgba(255,179,71,0.25)' : 'rgba(255,255,255,0.06)';
    roundRect(bx, by, SW, SH, 5); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.save();
    ctx.translate(bx + 14, by + 13);
    ctx.scale(1.15, 1.15);
    drawWeapon(i, 0, 1);
    ctx.restore();
    ctx.fillStyle = sel ? '#ffd59a' : '#9a92b0';
    ctx.font = '8px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(WEAPONS[i].short || WEAPONS[i].name, bx + SW / 2, by + SH - 3);
    if (i < 10) { ctx.textAlign = 'left'; ctx.fillText(String((i + 1) % 10), bx + 3, by + 8); }
    const bar = (f, col) => { ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(bx + 3, by + SH - 2, SW - 6, 2); ctx.fillStyle = col; ctx.fillRect(bx + 3, by + SH - 2, (SW - 6) * f, 2); };
    if (WEAPONS[i].stream) bar(me.fuel ?? 1, (me.fuel ?? 1) < 0.1 ? '#ff5b4a' : '#ff9a3c');
    if (WEAPONS[i].mag) { const [h, lock] = heatOf(i); bar(h, lock ? (Math.floor(time * 8) % 2 ? '#ff5b4a' : '#7a1a12') : `rgb(255,${Math.round(210 - 150 * h)},${Math.round(90 - 60 * h)})`); }
    if (WEAPONS[i].continuous) bar(me.laserEnergy, me.laserEnergy < 0.1 ? '#ff5b4a' : '#5ff0ff');
    if (WEAPONS[i].hold) bar(me.defEnergy ?? 1, (me.defEnergy ?? 1) < 0.1 ? '#ff5b4a' : '#ffd66b');
    if (WEAPONS[i].key === 'bubble' && me.bubble) bar(me.bubble / WEAPONS[i].dur, '#9fe4ff');
    if (WEAPONS[i].key === 'berserk' && me.bz) bar(me.bz / WEAPONS[i].dur, '#ff3b30');
    const cdf = WEAPONS[i].cooldown ? me.cd[i] / WEAPONS[i].cooldown : 0;
    if (cdf > 0) { ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(bx, by + SH * (1 - cdf), SW, SH * cdf); }
  }

  // wind: streaks drifting across the screen and an arrow at the top
  if (Math.abs(windNow) > 6) {
    const n = Math.min(40, Math.abs(windNow) / 3), sp = windNow * 6;
    ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const x = (((i * 977 + time * sp * (0.7 + (i % 5) * 0.12)) % (W + 120)) + W + 120) % (W + 120) - 60, y = (i * 211) % H + Math.sin(time * 2 + i) * 6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.sign(windNow) * (10 + Math.abs(windNow) * 0.15), y); ctx.stroke();
    }
  }
  if (windNow) {
    const cxw = 12 + 114, wy = 136, s = Math.min(1, Math.abs(windNow) / 200), len = 14 + s * 60, d = Math.sign(windNow); // under the minimap
    ctx.fillStyle = 'rgba(12,10,26,0.55)'; roundRect(12, wy, 228, 22, 8); ctx.fill();
    ctx.strokeStyle = s > 0.6 ? '#ff9a6a' : '#bfe8ff'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cxw - (d * len) / 2, wy + 11); ctx.lineTo(cxw + (d * len) / 2, wy + 11); ctx.lineTo(cxw + (d * len) / 2 - d * 6, wy + 6); ctx.moveTo(cxw + (d * len) / 2, wy + 11); ctx.lineTo(cxw + (d * len) / 2 - d * 6, wy + 16); ctx.stroke();
    ctx.fillStyle = '#9a92b0'; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('wind', 20, wy + 14);
  }
  // bonus stats: everything currently boosting you (Berserker, Overdrive)
  if (me.alive && (me.bz > 0 || me.bd > 0 || me.pw === 'od')) {
    const py0 = (windNow ? 162 : 136) + (me.pw && POWER_INFO[me.pw] ? 40 : 0);
    const dmg = Math.round(((1 + (me.bd || 0) / 100) * (me.pw === 'od' ? 2 : 1) - 1) * 100);
    const parts = [];
    if (me.bz > 0) parts.push(`+${WEAPONS[BERSERK_W].regen} HP/s`);
    parts.push(`+${dmg}% damage`);
    ctx.fillStyle = 'rgba(12,10,26,0.7)'; roundRect(12, py0, 228, 34, 8); ctx.fill();
    if (me.bz <= 0 && me.bd > 0) parts.push('until your next kill');
    ctx.fillStyle = '#ff4a3a'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(me.bz > 0 ? `BONUS STATS · Berserk ${Math.ceil(me.bz)}s` : me.bd > 0 ? 'BONUS STATS · Rage kept' : 'BONUS STATS', 126, py0 + 14);
    ctx.fillStyle = '#ffd0c8'; ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(parts.join('   '), 126, py0 + 27);
  }
  if (me.alive && me.pw && POWER_INFO[me.pw]) { // active power-up with its timer
    const P = POWER_INFO[me.pw], py0 = windNow ? 162 : 136;
    ctx.fillStyle = 'rgba(12,10,26,0.7)'; roundRect(12, py0, 228, 34, 8); ctx.fill();
    ctx.fillStyle = P.col; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${P.name}  ${Math.ceil(me.pt || 0)}s`, 126, py0 + 14);
    ctx.fillStyle = '#c9c0dd'; ctx.font = '9px system-ui, sans-serif';
    ctx.fillText(P.desc, 126, py0 + 27);
  }

  // scoreboard (top-right)
  // an extra column: crystals carried (Harvester modes) or seconds on the hill (King of the Hill)
  const koth = gameMode === 'koth', harvest = hasGems(gameMode) || koth, teams = isTeamMode(gameMode);
  const colOf = (g, h) => (koth ? Math.floor(h || 0) : g || 0);
  let all = [{ name: me.name, color: me.color, k: me.kills, d: me.deaths, g: colOf(me.gems, me.hill), self: true, team: me.team }];
  for (const r of remotes.values()) all.push({ name: r.name, color: r.color, k: r.kills, d: r.deaths, g: colOf(r.gems, r.hill), team: r.team });
  all.sort((a, b) => (teams ? a.team - b.team : 0) || (harvest ? b.g - a.g : 0) || b.k - a.k || a.d - b.d);
  if (all.length > 12) { // lots of bots: top 11 + you
    const mine = all.findIndex((e) => e.self), more = all.length - 11;
    all = all.slice(0, 11).concat(mine >= 11 ? [all[mine]] : [all[11]]).concat([{ name: `… ${more - 1} more`, color: '#7d7495', k: '', d: '', g: '', more: true }]);
  }
  const sw = harvest ? 230 : 190, sx = W - sw - 16;
  let sy = 16;
  ctx.fillStyle = 'rgba(12,10,26,0.65)';
  roundRect(sx, sy, sw, 26 + all.length * 18, 8); ctx.fill();
  ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = '#9a92b0'; ctx.textAlign = 'left';
  ctx.fillText('PLAYER', sx + 10, sy + 17);
  ctx.textAlign = 'right';
  if (harvest) { ctx.fillStyle = koth ? '#ffd34a' : '#7ff7ff'; ctx.fillText(koth ? `♛ s/${curCfg.hold}` : `◆/${harvestTarget}`, sx + sw - 62, sy + 17); ctx.fillStyle = '#9a92b0'; }
  ctx.fillText('K / D', sx + sw - 10, sy + 17);
  for (let i = 0; i < all.length; i++) {
    const e = all[i], y = sy + 36 + i * 18;
    ctx.textAlign = 'left'; ctx.fillStyle = e.color;
    ctx.font = (e.self ? 'bold ' : '') + '12px system-ui, sans-serif';
    ctx.fillText((e.self ? '▸ ' : '') + e.name, sx + 10, y);
    ctx.textAlign = 'right';
    if (e.more) continue;
    if (harvest) { ctx.fillStyle = koth ? '#ffd34a' : '#7ff7ff'; ctx.fillText(String(e.g), sx + sw - 62, y); }
    ctx.fillStyle = '#eee';
    ctx.fillText(`${e.k} / ${e.d}`, sx + sw - 10, y);
  }
  sy += 36 + all.length * 18;

  // kill feed
  ctx.font = '12px system-ui, sans-serif';
  for (let i = 0; i < feed.length; i++) {
    const f = feed[i];
    const total = f.parts.reduce((s, p) => s + ctx.measureText(p[0]).width, 0);
    let x = W - 16 - total - 10;
    const y = sy + i * 22;
    ctx.globalAlpha = Math.min(1, f.t);
    ctx.fillStyle = 'rgba(12,10,26,0.6)';
    roundRect(x - 8, y, total + 16, 18, 5); ctx.fill();
    ctx.textAlign = 'left';
    for (const [text, color] of f.parts) { ctx.fillStyle = color; ctx.fillText(text, x, y + 13); x += ctx.measureText(text).width; }
    ctx.globalAlpha = 1;
  }

  // minimap (top-left)
  const mmW = 220, mmH = (mmW * MH) / MW, mx = 16, my = 16;
  ctx.fillStyle = 'rgba(12,10,26,0.6)';
  roundRect(mx - 4, my - 4, mmW + 8, mmH + 8, 6); ctx.fill();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(minimapCanvas(), mx, my, mmW, mmH);
  const k = mmW / MW;
  ctx.fillStyle = theme.liquid[0];
  ctx.fillRect(mx, my + C.WATER_Y * k, mmW, mmH - C.WATER_Y * k);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(mx + cam.x * k, my + cam.y * k, (W / zoom) * k, (H / zoom) * k);
  ctx.fillStyle = '#ff6b6b';
  for (const c of crates.values()) ctx.fillRect(mx + c.x * k - 1.5, my + c.y * k - 1.5, 3, 3);
  ctx.fillStyle = '#9aa4b2';
  for (const m of terrain.movers) ctx.fillRect(mx + (m.x - m.w) * k, my + m.y * k - 1, m.w * 2 * k, 2);
  ctx.fillStyle = '#8fc0ff';
  for (const a of armors.values()) ctx.fillRect(mx + a.x * k - 1.5, my + a.y * k - 1.5, 3, 3);
  for (const a of powerups.values()) { ctx.fillStyle = (POWER_INFO[a.kind] || POWER_INFO.od).col; ctx.fillRect(mx + a.x * k - 2, my + a.y * k - 2, 4, 4); }
  for (const z of hillZone ? [hillZone] : domPts) { // the hill / control points: a ring in the holder's colour
    const zc = z.name ? (z.owner >= 0 ? TEAM_COLORS[z.owner] : '#d8d2ea') : z.contested ? '#ff6b5a' : '#ffd34a';
    ctx.beginPath(); ctx.arc(mx + z.x * k, my + z.y * k, Math.max(4, z.r * k), 0, TAU);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = zc; ctx.lineWidth = 2; ctx.stroke();
    if (z.name) { ctx.fillStyle = zc; ctx.font = 'bold 8px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(z.name, mx + z.x * k, my + z.y * k + 3); }
  }
  for (const f of flags) {
    const p = f.carrier ? posOf(f.carrier) || f : f, fx = mx + p.x * k, fy = my + p.y * k;
    ctx.fillStyle = '#000'; ctx.fillRect(fx - 1, fy - 8, 7, 9);
    ctx.fillStyle = '#fff'; ctx.fillRect(fx, fy - 7, 1, 8);
    ctx.fillStyle = TEAM_COLORS[f.team]; ctx.fillRect(fx + 1, fy - 7, 4, 4);
  }
  // crystals: the same shapes as in the game (small: a tall rhombus, big: a cut gem with a flat top),
  // bright with a thick black outline so they stand out on any terrain
  ctx.lineJoin = 'round';
  for (const g of gems.values()) {
    const gx = mx + g.x * k, gy = my + g.y * k, big = g.v >= 3, s = big ? 4.6 : 3.6;
    const O = big
      ? [[-s * 0.5, -s * 0.8], [s * 0.5, -s * 0.8], [s, -s * 0.15], [0, s * 0.95], [-s, -s * 0.15]]
      : [[0, -s], [s * 0.7, 0], [0, s], [-s * 0.7, 0]];
    ctx.beginPath(); O.forEach(([x, y], i) => (i ? ctx.lineTo(gx + x, gy + y) : ctx.moveTo(gx + x, gy + y))); ctx.closePath();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = big ? '#ff8cf7' : '#6ff4ff'; ctx.fill();
  }
  // players on top: a colour square in a black outline (you: a white ring inside it)
  if (!(curEvent && curEvent.k === 'dark')) for (const r of remotes.values()) if (r.alive && r.pw !== 'gh') { // not in a blackout, nor Ghosts
    const px = Math.round(mx + r.x * k), py = Math.round(my + r.y * k);
    ctx.fillStyle = '#000'; ctx.fillRect(px - 3.5, py - 3.5, 7, 7);
    ctx.fillStyle = r.color; ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }
  if (me.alive) {
    const px = Math.round(mx + me.x * k), py = Math.round(my + me.y * k);
    ctx.fillStyle = '#000'; ctx.fillRect(px - 5, py - 5, 10, 10);
    ctx.fillStyle = '#fff'; ctx.fillRect(px - 4, py - 4, 8, 8);
    ctx.fillStyle = me.color; ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
  }

  if (winBanner) {
    winBanner.t -= 1 / 60;
    ctx.textAlign = 'center';
    ctx.font = 'bold 38px system-ui, sans-serif';
    const hv = winBanner.mode === 'harvest', kh = winBanner.mode === 'koth', tw = winBanner.team >= 0;
    const txt = tw ? (winBanner.team === me.team ? `YOUR TEAM WINS! (${TEAM_NAMES[winBanner.team]})` : `${TEAM_NAMES[winBanner.team]} team wins!`)
      : winBanner.none ? "Time's up: nobody scored" : winBanner.me ? (hv ? 'YOU WIN THE HARVEST!' : kh ? 'KING OF THE HILL!' : 'YOU WIN!')
      : `${winBanner.name} wins${hv ? ' the harvest' : kh ? ' the hill' : ''}!`;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(txt, W / 2 + 2, H * 0.3 + 2);
    ctx.fillStyle = tw ? TEAM_COLORS[winBanner.team] : hv ? '#7ff7ff' : '#ffd24a'; ctx.fillText(txt, W / 2, H * 0.3);
    const sub = (winBanner.reason === 'time' && !winBanner.none ? "Time's up · " : '') + 'New map starting…';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillText(sub, W / 2 + 1.5, H * 0.3 + 29.5);
    ctx.fillStyle = '#eee'; ctx.fillText(sub, W / 2, H * 0.3 + 28);
  }
  // random event: name, what it does, time left (top centre, under the timer / CTF score)
  if (curEvent) {
    const E = EVENT_INFO[curEvent.k], left = Math.max(0, curEvent.until - time);
    const y0 = (roundEndAt ? 48 : 10) + (isTeamMode(gameMode) || gameMode === 'koth' ? 40 : 0);
    ctx.fillStyle = 'rgba(12,10,26,0.7)'; roundRect(W / 2 - 150, y0, 300, 36, 8); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillStyle = E.col;
    ctx.fillText(`${E.name}  ${Math.ceil(left)}s`, W / 2, y0 + 15);
    ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = '#c9c0dd'; ctx.fillText(E.desc, W / 2, y0 + 29);
    ctx.fillStyle = E.col; ctx.fillRect(W / 2 - 140, y0 + 33, 280 * Math.min(1, left / 22), 1.5);
  }
  // round timer (top centre)
  if (roundEndAt) {
    const left = Math.max(0, roundEndAt - Date.now()) / 1000;
    const txt = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    ctx.textAlign = 'center'; ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(12,10,26,0.6)'; roundRect(W / 2 - 42, 10, 84, 32, 8); ctx.fill();
    ctx.fillStyle = left < 30 && Math.floor(left * 2) % 2 === 0 ? '#ff6b6b' : left < 30 ? '#ffb3b3' : '#f4ecdf';
    ctx.fillText(txt, W / 2, 34);
  }
  if (hasGems(gameMode) && me.alive) {
    const fl = me.gemFlash || 0; me.gemFlash = Math.max(0, fl - 1 / 40);
    ctx.textAlign = 'left'; ctx.font = `bold ${16 + Math.round(fl * 8)}px system-ui, sans-serif`;
    ctx.fillStyle = fl > 0 ? `rgb(${Math.round(127 + 128 * fl)},247,255)` : '#7ff7ff';
    ctx.fillText(`◆ ${me.gems || 0} / ${harvestTarget}`, 16 + 12, H - Math.max(70, Math.ceil(WEAPONS.length / 10) * 33 + 14) - 26);
  }
  if (gameMode === 'koth') { // who's on the hill, and your time
    const y0 = roundEndAt ? 48 : 10, hz = hillZone;
    ctx.fillStyle = 'rgba(12,10,26,0.65)'; roundRect(W / 2 - 130, y0, 260, 34, 8); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui, sans-serif';
    const holder = hz && hz.holder ? (hz.holder === myId ? { n: 'YOU', c: me.color } : nameOf(hz.holder)) : null;
    ctx.fillStyle = hz && hz.contested ? '#ff6b5a' : holder ? holder.c : '#9a92b0';
    ctx.fillText(hz && hz.contested ? '♛ Hill contested!' : holder ? `♛ ${holder.n} ${holder.n === 'YOU' ? 'hold' : 'holds'} the hill` : '♛ The hill is free', W / 2, y0 + 14);
    ctx.font = '10px system-ui, sans-serif'; ctx.fillStyle = '#c9c0dd';
    ctx.fillText(`your time ${Math.floor(me.hill || 0)} / ${curCfg.hold} s`, W / 2, y0 + 28);
    if (hz) edgeArrow(hz.x, hz.y, '#ffd34a');
  }
  if (gameMode === 'dom') for (const z of domPts) edgeArrow(z.x, z.y, z.owner >= 0 ? TEAM_COLORS[z.owner] : '#d8d2ea', z.name);
  if (isTeamMode(gameMode)) {
    const y0 = roundEndAt ? 48 : 10, ctf = gameMode === 'ctf';
    ctx.fillStyle = 'rgba(12,10,26,0.65)'; roundRect(W / 2 - 110, y0, 220, 34, 8); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillStyle = TEAM_COLORS[0]; ctx.fillText(String(teamScore[0]), W / 2 - 30, y0 + 25);
    ctx.fillStyle = '#aaa'; ctx.fillText(':', W / 2, y0 + 24);
    ctx.fillStyle = TEAM_COLORS[1]; ctx.fillText(String(teamScore[1]), W / 2 + 30, y0 + 25);
    ctx.font = 'bold 10px system-ui, sans-serif';
    if (!ctf) { // crystals or points to win, and (Domination) the points each team holds
      for (const t of [0, 1]) {
        const sx2 = W / 2 + (t ? 76 : -76);
        ctx.fillStyle = TEAM_COLORS[t];
        ctx.fillText(gameMode === 'dom' ? domPts.filter((z) => z.owner === t).map((z) => z.name).join(' ') || '–' : '◆', sx2, y0 + 15);
        ctx.fillStyle = '#9a92b0'; ctx.fillText(`to ${gameMode === 'dom' ? curCfg.domwin : harvestTarget}`, sx2, y0 + 28);
      }
    }
    for (const f of flags) { // flag status under each score
      const sx2 = W / 2 + (f.team ? 76 : -76);
      ctx.fillStyle = TEAM_COLORS[f.team];
      ctx.fillText(f.home ? 'HOME' : f.carrier ? 'TAKEN' : 'DROPPED', sx2, y0 + 15);
      ctx.fillStyle = '#9a92b0'; ctx.fillText(`to ${curCfg.caps}`, sx2, y0 + 28);
    }
    if (me.team >= 0) ctx.fillText('', 0, 0);
    // arrows at the screen edge pointing at off-screen flags
    for (const f of flags) {
      const p = f.carrier ? posOf(f.carrier) || f : f;
      if (f.carrier === myId) continue;
      const sxp = (p.x - cam.x) * zoom, syp = (p.y - cam.y) * zoom;
      if (sxp > 0 && sxp < W && syp > 0 && syp < H) continue;
      const ang = Math.atan2(syp - H / 2, sxp - W / 2);
      const ex = clamp(W / 2 + Math.cos(ang) * W, 30, W - 30), ey = clamp(H / 2 + Math.sin(ang) * H, 30, H - 30);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
      ctx.fillStyle = TEAM_COLORS[f.team]; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -9); ctx.lineTo(-2, 0); ctx.lineTo(-6, 9); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (flags.some((f) => f.carrier === myId)) {
      ctx.font = 'bold 14px system-ui, sans-serif'; ctx.fillStyle = '#ffd24a';
      ctx.fillText('You have the flag: bring it to your base!', W / 2, y0 + 52);
    }
  }
  if (announce) {
    const a = announce, k = a.t / a.max, sc = 1 + Math.max(0, k - 0.85) * 3;
    ctx.save(); ctx.translate(W / 2, H * 0.22); ctx.scale(sc, sc);
    ctx.globalAlpha = Math.min(1, a.t * 2);
    ctx.textAlign = 'center'; ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(a.text, 2, 2);
    ctx.fillStyle = a.color; ctx.fillText(a.text, 0, 0);
    if (a.sub) {
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(a.sub, 1, 25);
      ctx.fillStyle = '#f4ecdf'; ctx.fillText(a.sub, 0, 24);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  // respawn notice
  if (!me.alive && myId) {
    const left = Math.max(0, C.RESPAWN_MS / 1000 - (time - me.deadAt));
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText('SPLAT!', W / 2 + 2, H / 2 - 18);
    ctx.fillStyle = '#ffb347'; ctx.fillText('SPLAT!', W / 2, H / 2 - 20);
    ctx.font = '15px system-ui, sans-serif'; ctx.fillStyle = '#eee';
    ctx.fillText(`Respawning in ${left.toFixed(1)}s`, W / 2, H / 2 + 8);
  }

  if (captureMouse && !mouseLocked() && !paused) { // mouse capture is on but the mouse is free
    ctx.textAlign = 'center'; ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText('Click to capture the mouse', W / 2 + 1, 59);
    ctx.fillStyle = '#ffd59a'; ctx.fillText('Click to capture the mouse', W / 2, 58);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(8,6,20,0.55)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText('PAUSED', W / 2 + 2, H * 0.42 + 2);
    ctx.fillStyle = '#ffb347'; ctx.fillText('PAUSED', W / 2, H * 0.42);
    ctx.font = '600 15px system-ui, sans-serif';
    const sub = `by ${paused} · press ${keyLabel('pause')} to resume (anyone can)`;
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(sub, W / 2 + 1.5, H * 0.42 + 31.5);
    ctx.fillStyle = '#f4ecdf'; ctx.fillText(sub, W / 2, H * 0.42 + 30);
  }
  // help
  if (showHelp) {
    const k = keyLabel;
    const lines = ['Mouse: aim', 'LMB: fire (hold = power)', 'RMB: shoot / release rope', `${k('left')} ${k('right')}: walk · swing`, `${k('up')} ${k('down')}: climb rope · jump`, `${k('jump')}: jump / let go`, `${k('jet')} (hold): jetpack`, `${k('dig')} / middle mouse: dig`, `${k('prev')} ${k('next')}, wheel: weapon`, '1…0 (press again): next row of weapons', `${k('botAdd')} ${k('botDel')}: add / remove bot`, `${k('keys')} / Esc: menu`, `${k('pause')}: pause (everyone)`, `${k('fullscreen')}: fullscreen`, `${k('restart')} / ${k('nextmap')}: restart / next map`, `${k('help')}: hide help`];
    const hw = 215, hh = lines.length * 16 + 14, hx = W - hw - 16, hy = H - hh - 16;
    ctx.globalAlpha = clamp(helpTimer, 0, 1);
    ctx.fillStyle = 'rgba(12,10,26,0.6)';
    roundRect(hx, hy, hw, hh, 8); ctx.fill();
    ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = '#c9c0dd';
    lines.forEach((l, i) => ctx.fillText(l, hx + 10, hy + 20 + i * 16));
    // pickups legend in a second box to the left (walk close to things in game for the details)
    const legend = [['Pickups & things', '#ffb347'], ['2× Overdrive: double damage', POWER_INFO.od.col], ['» Haste: move 1.5× faster', POWER_INFO.ha.col], ['◌ Ghost: nearly invisible', POWER_INFO.gh.col],
      ['Armor: +50 armor', THING_TIPS.armor[2]], ['Crate: +40 HP', THING_TIPS.crate[2]], ['Jump pad · portal rings', THING_TIPS.portal[2]], ['Barrel: explodes · sentry: shoots', THING_TIPS.barrel[2]], ['Walk close to anything for info', '#9a92b0']];
    const lw = 190, lh = legend.length * 16 + 14, lx = hx - lw - 8, ly = H - lh - 16;
    if (lx > 16 + 170 + 10 * 47 + 14) { // only if it doesn't run into the weapon panel
      ctx.fillStyle = 'rgba(12,10,26,0.6)'; roundRect(lx, ly, lw, lh, 8); ctx.fill();
      legend.forEach(([t, c], i) => { ctx.fillStyle = c; ctx.font = i === 0 ? 'bold 11px system-ui, sans-serif' : '11px system-ui, sans-serif'; ctx.fillText(t, lx + 10, ly + 20 + i * 16); });
    }
    ctx.globalAlpha = 1;
  }
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
