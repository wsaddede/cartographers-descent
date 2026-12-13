'use strict';
/* render.js — canvas drawing for The Cartographer's Descent: fogged maze view,
   the filling minimap, HUD panel and screens. Reads state, never mutates it. */
window.Render = (function () {
  const W = 1280, H = 720, VIEW = 880, PANEL = W - VIEW;
  const COL = {
    ink: '#2b1c10', parchment: '#e9d8ab', parchmentDim: '#c9b183',
    wall: '#4a3520', wallTop: '#6b4f26', floor: '#d9c48f', floorDim: '#a68d5c',
    gold: '#e8c87a', red: '#b3402e', teal: '#2e7d74', violet: '#5b4a8a',
    panel: '#241a12', panelEdge: '#6b4f26', text: '#e8d9b0', dim: '#b9a06a',
  };

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cellHash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >> 13)) | 0;
    return ((h * 1274126177) >>> 0) / 4294967296;
  }

  /* Camera follows the player, clamped to the maze; returns cell size + origin. */
  function camera(s) {
    const size = s.maze.size;
    const cell = Math.max(26, Math.min(46, Math.floor(VIEW / Math.min(size, 21))));
    const viewCells = VIEW / cell, viewRows = H / cell;
    let cx = s.px + 0.5 - viewCells / 2, cy = s.py + 0.5 - viewRows / 2;
    cx = Math.max(0, Math.min(size - viewCells, cx));
    cy = Math.max(0, Math.min(size - viewRows, cy));
    if (size <= viewCells) cx = (size - viewCells) / 2;
    if (size <= viewRows) cy = (size - viewRows) / 2;
    return { cell, ox: -cx * cell, oy: -cy * cell };
  }

  function drawMaze(ctx, s, t) {
    const m = s.maze, g = m.grid, size = m.size;
    const { cell, ox, oy } = camera(s);
    ctx.fillStyle = '#17100a';
    ctx.fillRect(0, 0, VIEW, H);
    const x0 = Math.max(0, Math.floor(-ox / cell)), x1 = Math.min(size - 1, Math.ceil((VIEW - ox) / cell));
    const y0 = Math.max(0, Math.floor(-oy / cell)), y1 = Math.min(size - 1, Math.ceil((H - oy) / cell));

    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const sx = ox + x * cell, sy = oy + y * cell;
      const seen = s.explored[y * size + x];
      const d = Math.hypot(x - s.px, y - s.py);
      const lit = Math.max(0, 1 - d / s.sight);
      if (!seen && lit <= 0) continue;
      if (g[y][x] === 1) {
        ctx.fillStyle = lit > 0.05 ? COL.wall : '#33241a';
        ctx.fillRect(sx, sy, cell + 1, cell + 1);
        ctx.fillStyle = lit > 0.05 ? COL.wallTop : '#453222';
        ctx.fillRect(sx, sy, cell + 1, Math.max(3, cell * 0.18));
        if (cellHash(x, y) > 0.72) {
          ctx.fillStyle = 'rgba(0,0,0,0.18)';
          ctx.fillRect(sx + cell * 0.15, sy + cell * 0.55, cell * 0.7, 2);
        }
      } else {
        const base = cellHash(x, y) > 0.5 ? COL.floor : '#e2cd97';
        ctx.fillStyle = lit > 0.05 ? base : COL.floorDim;
        ctx.fillRect(sx, sy, cell + 1, cell + 1);
        if (s.trail.has(x + ',' + y)) {
          ctx.fillStyle = 'rgba(90,64,32,0.35)';
          ctx.beginPath();
          ctx.arc(sx + cell / 2, sy + cell / 2, cell * 0.13, 0, 7);
          ctx.fill();
        }
      }
      if (lit <= 0 && seen) {
        ctx.fillStyle = 'rgba(23,16,10,0.45)';
        ctx.fillRect(sx, sy, cell + 1, cell + 1);
      }
    }

    const at = (x, y) => [ox + (x + 0.5) * cell, oy + (y + 0.5) * cell];
    const visible = (x, y) => s.explored[y * size + x] || Math.hypot(x - s.px, y - s.py) < s.sight;

    // Exit beacon: a golden arch, pulsing; a light shaft when compass is active.
    if (visible(m.exit[0], m.exit[1]) || s.compassT > 0) {
      const [ex, ey] = at(m.exit[0], m.exit[1]);
      const pulse = 0.75 + 0.25 * Math.sin(t / 280);
      const grad = ctx.createRadialGradient(ex, ey, 2, ex, ey, cell * 1.6);
      grad.addColorStop(0, 'rgba(255,214,110,' + (0.85 * pulse) + ')');
      grad.addColorStop(1, 'rgba(255,214,110,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(ex - cell * 1.6, ey - cell * 1.6, cell * 3.2, cell * 3.2);
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ex, ey + cell * 0.32, cell * 0.34, Math.PI, 0);
      ctx.lineTo(ex + cell * 0.34, ey + cell * 0.42);
      ctx.moveTo(ex - cell * 0.34, ey + cell * 0.42);
      ctx.lineTo(ex - cell * 0.34, ey + cell * 0.32);
      ctx.stroke();
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath(); ctx.arc(ex, ey - cell * 0.02, cell * 0.1 * pulse + 2, 0, 7); ctx.fill();
      if (s.compassT > 0) {
        const shaft = ctx.createLinearGradient(ex, ey - cell * 3.4, ex, ey);
        shaft.addColorStop(0, 'rgba(255,220,140,0)');
        shaft.addColorStop(1, 'rgba(255,220,140,0.34)');
        ctx.fillStyle = shaft;
        ctx.beginPath();
        ctx.moveTo(ex - cell * 0.16, ey);
        ctx.lineTo(ex - cell * 0.55, ey - cell * 3.4);
        ctx.lineTo(ex + cell * 0.55, ey - cell * 3.4);
        ctx.lineTo(ex + cell * 0.16, ey);
        ctx.closePath(); ctx.fill();
      }
    }

    // Gate + key.
    if (m.gate && !s.gateOpen && visible(m.gate[0], m.gate[1])) {
      const [gx, gy] = at(m.gate[0], m.gate[1]);
      ctx.fillStyle = '#3a2c1c';
      ctx.fillRect(gx - cell * 0.42, gy - cell * 0.42, cell * 0.84, cell * 0.84);
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + i * cell * 0.26, gy - cell * 0.42);
        ctx.lineTo(gx + i * cell * 0.26, gy + cell * 0.42);
        ctx.stroke();
      }
      ctx.fillStyle = COL.gold;
      ctx.beginPath(); ctx.arc(gx, gy, cell * 0.13, 0, 7); ctx.fill();
      ctx.fillStyle = '#3a2c1c';
      ctx.beginPath(); ctx.arc(gx, gy - 2, 3.5, 0, 7); ctx.fill();
      ctx.fillRect(gx - 1.5, gy, 3, cell * 0.16);
    }
    if (m.key && !s.hasKey && visible(m.key[0], m.key[1])) {
      const [kx, ky] = at(m.key[0], m.key[1]);
      const bob = Math.sin(t / 300) * 2;
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(kx - cell * 0.14, ky + bob, cell * 0.15, 0, 7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(kx - cell * 0.02, ky + bob);
      ctx.lineTo(kx + cell * 0.3, ky + bob);
      ctx.moveTo(kx + cell * 0.2, ky + bob);
      ctx.lineTo(kx + cell * 0.2, ky + bob + cell * 0.14);
      ctx.moveTo(kx + cell * 0.3, ky + bob);
      ctx.lineTo(kx + cell * 0.3, ky + bob + cell * 0.18);
      ctx.stroke();
    }

    // Ink wells, compass roses, thorns.
    for (const [x, y] of m.ink) {
      if (s.taken.has('ink' + x + ',' + y) || !visible(x, y)) continue;
      const [ix, iy] = at(x, y);
      ctx.fillStyle = '#26355e';
      ctx.beginPath(); ctx.ellipse(ix, iy + cell * 0.1, cell * 0.2, cell * 0.13, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#7fa6e8';
      ctx.beginPath(); ctx.ellipse(ix - cell * 0.06, iy + cell * 0.05, cell * 0.07, cell * 0.04, -0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ix + cell * 0.05, iy); ctx.lineTo(ix + cell * 0.26, iy - cell * 0.3); ctx.stroke();
    }
    for (const [x, y] of m.compasses) {
      if (s.taken.has('cmp' + x + ',' + y) || !visible(x, y)) continue;
      const [ix, iy] = at(x, y);
      ctx.fillStyle = '#f4e7c3';
      ctx.beginPath(); ctx.arc(ix, iy, cell * 0.24, 0, 7); ctx.fill();
      ctx.strokeStyle = '#8a6a34'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = COL.red;
      ctx.beginPath();
      ctx.moveTo(ix, iy - cell * 0.2); ctx.lineTo(ix + cell * 0.07, iy); ctx.lineTo(ix - cell * 0.07, iy);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = COL.ink;
      ctx.beginPath();
      ctx.moveTo(ix, iy + cell * 0.2); ctx.lineTo(ix + cell * 0.07, iy); ctx.lineTo(ix - cell * 0.07, iy);
      ctx.closePath(); ctx.fill();
    }
    for (const [x, y] of m.thorns) {
      if (!visible(x, y)) continue;
      const [ix, iy] = at(x, y);
      ctx.strokeStyle = '#4d5d2a'; ctx.lineWidth = 2.5;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + cellHash(x, y);
        ctx.beginPath();
        ctx.moveTo(ix, iy + cell * 0.18);
        ctx.quadraticCurveTo(ix + Math.cos(a) * cell * 0.3, iy + Math.sin(a) * cell * 0.1,
          ix + Math.cos(a) * cell * 0.36, iy - cell * 0.22 + Math.sin(a) * cell * 0.12);
        ctx.stroke();
      }
      ctx.fillStyle = COL.red;
      ctx.beginPath(); ctx.arc(ix, iy - cell * 0.05, 3, 0, 7); ctx.fill();
    }

    // Wraiths: drifting ink ghosts.
    for (const wr of s.wraiths) {
      if (!visible(Math.round(wr.x), Math.round(wr.y))) continue;
      const [wx, wy] = at(wr.x, wr.y);
      const wob = Math.sin(t / 240 + wr.phase) * 3;
      const grad = ctx.createRadialGradient(wx, wy + wob, 2, wx, wy + wob, cell * 0.55);
      grad.addColorStop(0, 'rgba(40,32,80,0.95)');
      grad.addColorStop(1, 'rgba(40,32,80,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(wx, wy + wob, cell * 0.55, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfd6ff';
      ctx.beginPath(); ctx.arc(wx - cell * 0.11, wy + wob - 2, 3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(wx + cell * 0.11, wy + wob - 2, 3, 0, 7); ctx.fill();
    }

    // Player: the cartographer with a lantern.
    const [pxx, pyy] = at(s.px, s.py);
    const bob = s.moving ? Math.abs(Math.sin(t / 90)) * 3 : Math.sin(t / 500) * 1.2;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(pxx, pyy + cell * 0.34, cell * 0.26, cell * 0.1, 0, 0, 7); ctx.fill();
    ctx.fillStyle = COL.teal;
    ctx.beginPath();
    ctx.moveTo(pxx, pyy - cell * 0.42 - bob);
    ctx.quadraticCurveTo(pxx + cell * 0.3, pyy - cell * 0.05 - bob, pxx + cell * 0.24, pyy + cell * 0.34 - bob);
    ctx.lineTo(pxx - cell * 0.24, pyy + cell * 0.34 - bob);
    ctx.quadraticCurveTo(pxx - cell * 0.3, pyy - cell * 0.05 - bob, pxx, pyy - cell * 0.42 - bob);
    ctx.fill();
    ctx.fillStyle = '#f2d5a7';
    ctx.beginPath(); ctx.arc(pxx, pyy - cell * 0.3 - bob, cell * 0.17, 0, 7); ctx.fill();
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(pxx, pyy - cell * 0.4 - bob, cell * 0.19, Math.PI, 0); ctx.fill();
    ctx.fillRect(pxx - cell * 0.28, pyy - cell * 0.42 - bob, cell * 0.56, 3.5);
    // Lantern in the facing direction.
    const lx = pxx + s.face[0] * cell * 0.34, ly = pyy + s.face[1] * cell * 0.2 + cell * 0.05 - bob;
    const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * 0.8);
    lg.addColorStop(0, 'rgba(255,220,140,0.9)');
    lg.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - cell * 0.8, ly - cell * 0.8, cell * 1.6, cell * 1.6);
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(lx - 5, ly - 7, 10, 14);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(lx - 3, ly - 4, 6, 8);

    // Compass arrow toward the exit.
    if (s.compassT > 0) {
      const ang = Math.atan2(m.exit[1] - s.py, m.exit[0] - s.px);
      const ax = pxx + Math.cos(ang) * cell * 1.15, ay = pyy + Math.sin(ang) * cell * 1.15;
      ctx.save();
      ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.fillStyle = COL.red;
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(-8, -8); ctx.lineTo(-3, 0); ctx.lineTo(-8, 8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // Particles + floating texts.
    for (const p of s.particles) {
      const [sx2, sy2] = at(p.x, p.y);
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(sx2, sy2, p.r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = 'bold 17px Georgia, serif';
    ctx.textAlign = 'center';
    for (const f of s.floaters) {
      const [sx2, sy2] = at(f.x, f.y);
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx2, sy2 - (1 - f.life) * 34);
    }
    ctx.globalAlpha = 1;

    // Lantern vignette.
    const vg = ctx.createRadialGradient(pxx, pyy, cell * 2.2, pxx, pyy, cell * (s.sight + 1.6));
    vg.addColorStop(0, 'rgba(10,6,3,0)');
    vg.addColorStop(1, 'rgba(10,6,3,0.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW, H);
    if (s.flashT > 0) {
      ctx.fillStyle = 'rgba(179,64,46,' + (0.28 * s.flashT) + ')';
      ctx.fillRect(0, 0, VIEW, H);
    }
    return { cell, ox, oy };
  }

  function drawMinimap(ctx, s, t) {
    const m = s.maze, size = m.size;
    const box = 296, x0 = VIEW + (PANEL - box) / 2, y0 = 268;
    ctx.fillStyle = '#1c130c';
    rr(ctx, x0 - 8, y0 - 30, box + 16, box + 44, 8); ctx.fill();
    ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = COL.dim;
    ctx.font = '13px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText('SURVEY MAP — ' + s.exploredPct + '% charted', x0, y0 - 12);
    const c = box / size;
    ctx.fillStyle = '#2e2114';
    ctx.fillRect(x0, y0, box, box);
    ctx.strokeStyle = 'rgba(185,160,106,0.13)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= size; i += 2) {
      ctx.beginPath(); ctx.moveTo(x0 + i * c, y0); ctx.lineTo(x0 + i * c, y0 + box); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, y0 + i * c); ctx.lineTo(x0 + box, y0 + i * c); ctx.stroke();
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (!s.explored[y * size + x]) continue;
      ctx.fillStyle = m.grid[y][x] === 1 ? '#5a4226' : '#e9d8ab';
      ctx.fillRect(x0 + x * c, y0 + y * c, c + 0.6, c + 0.6);
    }
    const dot = (x, y, color, r) => {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x0 + (x + 0.5) * c, y0 + (y + 0.5) * c, r, 0, 7); ctx.fill();
    };
    if (s.explored[m.exit[1] * size + m.exit[0]] || s.compassT > 0) {
      dot(m.exit[0], m.exit[1], COL.gold, 5 + Math.sin(t / 200) * 1.5);
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x0 + (m.exit[0] + 0.5) * c, y0 + (m.exit[1] + 0.5) * c, 9, 0, 7); ctx.stroke();
    }
    if (m.key && !s.hasKey && s.explored[m.key[1] * size + m.key[0]]) dot(m.key[0], m.key[1], '#ffd98a', 3.5);
    if (m.gate && !s.gateOpen && s.explored[m.gate[1] * size + m.gate[0]]) dot(m.gate[0], m.gate[1], COL.red, 3.5);
    dot(s.px, s.py, COL.teal, 5);
    ctx.strokeStyle = '#fff3cf'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x0 + (s.px + 0.5) * c, y0 + (s.py + 0.5) * c, 7.5, 0, 7); ctx.stroke();
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }

  function drawPanel(ctx, s, t) {
    ctx.fillStyle = COL.panel;
    ctx.fillRect(VIEW, 0, PANEL, H);
    ctx.fillStyle = COL.panelEdge;
    ctx.fillRect(VIEW, 0, 3, H);
    const x = VIEW + 28;
    ctx.textAlign = 'left';
    ctx.fillStyle = COL.gold;
    ctx.font = 'bold 25px Georgia, serif';
    ctx.fillText("The Cartographer's", x, 44);
    ctx.fillText('Descent', x, 74);
    ctx.fillStyle = COL.dim;
    ctx.font = '14px Georgia, serif';
    ctx.fillText('Chart the maze. Beat the candle.', x, 98);

    ctx.fillStyle = COL.text;
    ctx.font = 'bold 19px Georgia, serif';
    ctx.fillText('Depth ' + s.maze.level + '  ·  ' + s.maze.size + '×' + s.maze.size, x, 134);

    // Candle timer bar.
    const frac = Math.max(0, Math.min(1, s.timeLeft / s.timeTotal));
    ctx.fillStyle = '#17100a';
    rr(ctx, x, 148, PANEL - 56, 20, 6); ctx.fill();
    ctx.fillStyle = frac < 0.22 ? COL.red : (frac < 0.45 ? '#d98a3a' : COL.gold);
    if (frac > 0) { rr(ctx, x + 2, 150, (PANEL - 60) * frac, 16, 5); ctx.fill(); }
    ctx.fillStyle = COL.text;
    ctx.font = 'bold 21px Georgia, serif';
    ctx.fillText(fmtTime(s.timeLeft), x, 196);
    ctx.font = '14px Georgia, serif'; ctx.fillStyle = COL.dim;
    ctx.fillText('candle left', x + 74, 196);

    ctx.font = '16px Georgia, serif'; ctx.fillStyle = COL.text;
    ctx.fillText('Moves  ' + s.moves, x, 224);
    ctx.fillText('Score  ' + s.score, x + 150, 224);

    drawMinimap(ctx, s, t);

    const ly = 268 + 296 + 40;
    ctx.font = '16px Georgia, serif'; ctx.fillStyle = COL.text;
    ctx.fillText('Ink wells  ' + s.inkGot + ' / ' + s.maze.ink.length + '   (+5s each)', x, ly + 6);
    ctx.fillText('Compass  ' + '●'.repeat(Math.min(s.compass, 6)) + '○'.repeat(Math.max(0, Math.min(6, 3) - s.compass)) + '  [C]', x, ly + 32);
    if (s.maze.key) ctx.fillText(s.hasKey ? 'Brass key  — in hand' : (s.gateOpen ? 'Gate  — open' : 'Brass key  — not found'), x, ly + 58);
    ctx.fillStyle = COL.dim; ctx.font = '13.5px Georgia, serif';
    ctx.fillText(s.message || '', x, ly + 86);
  }

  function overlay(ctx, title, lines, foot, t) {
    ctx.fillStyle = 'rgba(18,11,6,0.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = COL.gold;
    ctx.font = 'bold 54px Georgia, serif';
    ctx.fillText(title, W / 2, 218);
    ctx.fillStyle = COL.text;
    ctx.font = '20px Georgia, serif';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, 282 + i * 34));
    if (foot) {
      ctx.fillStyle = COL.dim;
      ctx.font = '17px Georgia, serif';
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t / 420);
      ctx.fillText(foot, W / 2, 282 + lines.length * 34 + 56);
      ctx.globalAlpha = 1;
    }
  }

  function draw(ctx, s, t) {
    drawMaze(ctx, s, t);
    drawPanel(ctx, s, t);
    if (s.mode === 'title') {
      overlay(ctx, "The Cartographer's Descent", [
        'You are charting a drowned archive, one maze at a time.',
        'Reach the golden arch before your candle burns out.',
        'Walk with arrow keys or WASD — or click charted ground to pathfind.',
        'Ink wells feed the flame (+5s). A compass [C] points to the exit.',
        'Thorns and ink wraiths steal your light. Gates want brass keys.',
        'Your survey map fills in as you walk — trust it, it is all you have.',
      ], 'Press Enter or click to descend', t);
    } else if (s.mode === 'levelclear') {
      overlay(ctx, 'Depth ' + s.maze.level + ' charted', [
        'Time left  ' + fmtTime(s.timeLeft) + '      Moves  ' + s.moves,
        'Ink  ' + s.inkGot + ' / ' + s.maze.ink.length + '      Map  ' + s.exploredPct + '%',
        'Depth bonus  +' + s.lastBonus + '      Score  ' + s.score,
      ], 'Press Enter to descend deeper', t);
    } else if (s.mode === 'gameover') {
      overlay(ctx, 'The candle drowned', [
        'You reached depth ' + s.maze.level + ' and charted ' + s.exploredPct + '% of it.',
        'Score  ' + s.score + '      Total moves  ' + s.totalMoves,
        'Relighting at this depth costs 200 score.',
      ], 'Enter: relight here    ·    R: new descent from depth 1', t);
    } else if (s.mode === 'paused') {
      overlay(ctx, 'Paused', ['The candle waits with you.'], 'Press P or Enter to continue', t);
    }
  }

  return { draw, camera, fmtTime, W, H, VIEW };
})();
