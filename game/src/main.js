'use strict';
/* main.js — game state, input and rules for The Cartographer's Descent. */
(function () {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const baseSeed = parseInt(params.get('seed') || '20261213', 10) || 20261213;
  const shot = params.get('shot');

  const S = {
    mode: 'title', maze: null, px: 1, py: 1, tx: 1, ty: 1, face: [1, 0], moving: false,
    explored: null, exploredPct: 0, trail: new Set(), taken: new Set(),
    sight: 4.6, timeLeft: 0, timeTotal: 1, moves: 0, totalMoves: 0, score: 0,
    inkGot: 0, compass: 1, compassT: 0, hasKey: false, gateOpen: false,
    wraiths: [], particles: [], floaters: [], flashT: 0, lastBonus: 0,
    message: '', pathQueue: [], hurtCd: 0, tickSec: -1,
    compassUsed: false, hintShown: false,
  };
  window.__game = S;

  function startLevel(level) {
    const m = Maze.buildLevel(level, baseSeed + level * 7919);
    S.maze = m;
    S.px = S.tx = m.start[0]; S.py = S.ty = m.start[1];
    S.face = [1, 0]; S.moving = false; S.pathQueue = [];
    S.explored = new Uint8Array(m.size * m.size);
    S.trail = new Set([m.start.join(',')]);
    S.taken = new Set();
    S.timeTotal = S.timeLeft = m.parSeconds;
    S.moves = 0; S.inkGot = 0; S.hasKey = false; S.gateOpen = false;
    S.compassT = 0; S.hurtCd = 0; S.tickSec = -1; S.hintShown = false;
    S.wraiths = m.wraiths.map(([x, y], i) => ({ x, y, tx: x, ty: y, phase: i * 1.7, stepT: 0 }));
    S.message = level === 1 ? 'Find the golden arch.' :
      (m.gate ? 'A gate bars the way — find the brass key.' : 'Deeper. The candle is shorter here.');
    markExplored();
    S.mode = 'playing';
  }

  function newRun() {
    S.score = 0; S.totalMoves = 0; S.compass = 1; S.compassUsed = false;
    startLevel(1);
    GameAudio.level();
  }

  /* Elastic failure: a drowned candle costs score, not the whole descent.
     Retry the same depth (fresh maze, same size) instead of depth 1. */
  function retryDepth() {
    S.score = Math.max(0, S.score - 200);
    if (S.compass < 1) S.compass = 1;
    startLevel(S.maze.level);
    S.message = 'A new candle, the same depth. Chart it again.';
    GameAudio.level();
  }

  function markExplored() {
    const m = S.maze, size = m.size;
    const cx = Math.round(S.px), cy = Math.round(S.py);
    const r = Math.ceil(S.sight);
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      if (Math.hypot(x - S.px, y - S.py) <= S.sight) S.explored[y * size + x] = 1;
    }
    let n = 0;
    for (let i = 0; i < S.explored.length; i++) n += S.explored[i];
    S.exploredPct = Math.round((n / S.explored.length) * 100);
  }

  function passable(x, y, forWraith) {
    const m = S.maze;
    if (x < 0 || y < 0 || x >= m.size || y >= m.size) return false;
    if (m.grid[y][x] === 1) return false;
    if (m.gate && !S.gateOpen && x === m.gate[0] && y === m.gate[1]) {
      if (!forWraith && S.hasKey) return true;
      return false;
    }
    return true;
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      S.particles.push({
        x, y, vx: (Math.random() - 0.5) * 2.4, vy: (Math.random() - 0.7) * 2.4,
        r: 1.6 + Math.random() * 2.6, life: 0.7 + Math.random() * 0.5, color,
      });
    }
  }
  function floater(x, y, text, color) {
    S.floaters.push({ x, y, text, color, life: 1.15 });
  }

  function hurt(seconds, label) {
    if (S.hurtCd > 0) return;
    S.hurtCd = 1.1;
    S.timeLeft -= seconds;
    S.flashT = 1;
    floater(S.px, S.py, label + ' −' + seconds + 's', '#ff9a7a');
    burst(S.px, S.py, '#b3402e', 12);
  }

  function onEnterCell(x, y) {
    const m = S.maze;
    S.trail.add(x + ',' + y);
    markExplored();
    if (x === m.exit[0] && y === m.exit[1]) { levelClear(); return; }
    if (m.gate && !S.gateOpen && x === m.gate[0] && y === m.gate[1] && S.hasKey) {
      S.gateOpen = true; S.hasKey = false;
      GameAudio.gate();
      floater(x, y, 'Gate open', '#e8c87a');
      burst(x, y, '#e8c87a', 18);
      S.message = 'The gate grinds open.';
    }
    if (m.key && !S.hasKey && !S.gateOpen && x === m.key[0] && y === m.key[1]) {
      S.hasKey = true;
      GameAudio.key();
      floater(x, y, 'Brass key', '#ffd98a');
      burst(x, y, '#ffd98a', 14);
      S.message = 'Key in hand. Now the gate.';
    }
    for (const [ix, iy] of m.ink) {
      const id = 'ink' + ix + ',' + iy;
      if (ix === x && iy === y && !S.taken.has(id)) {
        S.taken.add(id); S.inkGot++;
        S.timeLeft += 5; S.score += 40;
        GameAudio.ink();
        floater(x, y, '+5s ink', '#9fc0ff');
        burst(x, y, '#7fa6e8', 12);
      }
    }
    for (const [ix, iy] of m.compasses) {
      const id = 'cmp' + ix + ',' + iy;
      if (ix === x && iy === y && !S.taken.has(id)) {
        S.taken.add(id); S.compass++;
        S.score += 25;
        GameAudio.compass();
        floater(x, y, 'Compass +1', '#f4e7c3');
        burst(x, y, '#f4e7c3', 12);
      }
    }
    for (const [ix, iy] of m.thorns) {
      if (ix === x && iy === y) { GameAudio.thorn(); hurt(3, 'Thorns'); }
    }
  }

  function levelClear() {
    const timeBonus = Math.round(S.timeLeft) * 5;
    const mapBonus = S.exploredPct * 2;
    S.lastBonus = 200 + timeBonus + mapBonus;
    S.score += S.lastBonus;
    S.compass = Math.min(S.compass + 1, 6);
    burst(S.px, S.py, '#ffd98a', 42);
    GameAudio.win();
    S.mode = 'levelclear';
  }

  function gameOver() {
    S.timeLeft = 0;
    GameAudio.lose();
    S.mode = 'gameover';
  }

  /* One cell step toward (dx,dy). Returns true if the step began. */
  function tryStep(dx, dy) {
    if (S.moving || S.mode !== 'playing') return false;
    S.face = [dx, dy];
    const nx = S.tx + dx, ny = S.ty + dy;
    if (!passable(nx, ny)) {
      if (S.maze.gate && !S.gateOpen && nx === S.maze.gate[0] && ny === S.maze.gate[1]) {
        S.message = 'Locked. The brass key is somewhere in the dark.';
        floater(nx, ny, 'Locked', '#ff9a7a');
      }
      GameAudio.bump();
      return false;
    }
    S.tx = nx; S.ty = ny; S.moving = true;
    S.moves++; S.totalMoves++;
    GameAudio.step();
    return true;
  }

  function pathToCell(cx, cy) {
    const m = S.maze;
    if (!passable(cx, cy)) return;
    const b = Maze.bfs(m.grid, S.tx, S.ty, (x, y) =>
      passable(x, y) && (S.explored[y * m.size + x] || (x === cx && y === cy)));
    const path = Maze.pathTo(b, cx, cy);
    if (path && path.length > 1) { S.pathQueue = path.slice(1); return; }
    /* Clicked into the dark: walk to the charted cell nearest the click
       instead of answering with silence — input must always respond. */
    let bestCell = null, bestD = Math.hypot(cx - S.tx, cy - S.ty);
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) {
      if (!S.explored[y * m.size + x] || b.dist[y * m.size + x] <= 0) continue;
      const d = Math.hypot(cx - x, cy - y);
      if (d < bestD) { bestD = d; bestCell = [x, y]; }
    }
    if (bestCell) {
      const p2 = Maze.pathTo(b, bestCell[0], bestCell[1]);
      if (p2 && p2.length > 1) {
        S.pathQueue = p2.slice(1);
        S.message = 'Uncharted dark — to the edge of your map, then.';
      }
    }
  }

  const keys = {};
  const KEYDIR = {
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
  };

  function useCompass() {
    if (S.mode !== 'playing') return;
    if (S.compass <= 0) { S.message = 'No compass charges left.'; return; }
    S.compass--; S.compassT = 6; S.compassUsed = true;
    GameAudio.compass();
    S.message = 'The needle settles toward the arch.';
  }

  function advance() {
    GameAudio.unlock();
    if (S.mode === 'title') newRun();
    else if (S.mode === 'gameover') retryDepth();
    else if (S.mode === 'levelclear') { startLevel(S.maze.level + 1); GameAudio.level(); }
    else if (S.mode === 'paused') S.mode = 'playing';
  }

  addEventListener('keydown', (e) => {
    if (KEYDIR[e.code]) { keys[e.code] = true; S.pathQueue = []; e.preventDefault(); }
    if (e.code === 'Enter' || e.code === 'Space') { advance(); e.preventDefault(); }
    if (e.code === 'KeyC') useCompass();
    if (e.code === 'KeyR' && S.mode === 'gameover') newRun();
    if (e.code === 'KeyM') S.message = GameAudio.toggleMute() ? 'Sound off.' : 'Sound on.';
    if (e.code === 'KeyP' || e.code === 'Escape') {
      if (S.mode === 'playing') S.mode = 'paused';
      else if (S.mode === 'paused') S.mode = 'playing';
    }
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });

  canvas.addEventListener('click', (e) => {
    GameAudio.unlock();
    if (S.mode !== 'playing') { advance(); return; }
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (Render.W / rect.width);
    const my = (e.clientY - rect.top) * (Render.H / rect.height);
    if (mx >= Render.VIEW) return;
    const { cell, ox, oy } = Render.camera(S);
    const cx = Math.floor((mx - ox) / cell), cy = Math.floor((my - oy) / cell);
    pathToCell(cx, cy);
  });

  function updateWraiths(dt) {
    const m = S.maze;
    for (const wr of S.wraiths) {
      const speed = 2.1 + m.level * 0.12;
      const dx = wr.tx - wr.x, dy = wr.ty - wr.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.02) {
        const step = Math.min(d, speed * dt);
        wr.x += (dx / d) * step; wr.y += (dy / d) * step;
      } else {
        wr.x = wr.tx; wr.y = wr.ty;
        wr.stepT -= dt;
        if (wr.stepT <= 0) {
          wr.stepT = 0.34;
          const distP = Math.hypot(S.tx - wr.x, S.ty - wr.y);
          let next = null;
          if (distP < 7) {
            const b = Maze.bfs(m.grid, Math.round(wr.x), Math.round(wr.y), (x, y) => passable(x, y, true));
            const p = Maze.pathTo(b, S.tx, S.ty);
            if (p && p.length > 1) next = p[1];
          }
          if (!next) {
            const opts = Maze.DIRS.map(([ddx, ddy]) => [wr.tx + ddx, wr.ty + ddy])
              .filter(([x, y]) => passable(x, y, true));
            if (opts.length) next = opts[(Math.random() * opts.length) | 0];
          }
          if (next) { wr.tx = next[0]; wr.ty = next[1]; }
        }
      }
      if (Math.hypot(wr.x - S.px, wr.y - S.py) < 0.55 && S.hurtCd <= 0) {
        GameAudio.wraith();
        hurt(5, 'Wraith');
        wr.tx = Math.round(wr.x); wr.ty = Math.round(wr.y);
      }
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (S.mode === 'playing') {
      S.timeLeft -= dt;
      const sec = Math.ceil(S.timeLeft);
      if (sec !== S.tickSec) { S.tickSec = sec; if (sec <= 10 && sec > 0) GameAudio.tick(); }
      if (S.timeLeft <= 0) gameOver();
      if (S.compassT > 0) S.compassT -= dt;
      /* Adaptive hint (invisible training): only when the candle is low,
         a charge is in hand, and the player has never used one. */
      if (!S.hintShown && !S.compassUsed && S.compass > 0 &&
          S.timeLeft > 0 && S.timeLeft < S.timeTotal * 0.25) {
        S.hintShown = true;
        S.message = 'The candle gutters — press C, the compass points to the arch.';
      }
      if (S.hurtCd > 0) S.hurtCd -= dt;
      if (S.flashT > 0) S.flashT = Math.max(0, S.flashT - dt * 2.2);

      if (!S.moving) {
        let stepped = false;
        for (const code in KEYDIR) {
          if (keys[code]) { stepped = tryStep(KEYDIR[code][0], KEYDIR[code][1]); break; }
        }
        if (!stepped && S.pathQueue.length) {
          const [nx, ny] = S.pathQueue[0];
          if (tryStep(nx - S.tx, ny - S.ty)) S.pathQueue.shift();
          else S.pathQueue = [];
        }
      }
      if (S.moving) {
        const speed = 6.2;
        const dx = S.tx - S.px, dy = S.ty - S.py;
        const d = Math.hypot(dx, dy);
        const step = speed * dt;
        if (d <= step) {
          S.px = S.tx; S.py = S.ty; S.moving = false;
          onEnterCell(S.tx, S.ty);
        } else {
          S.px += (dx / d) * step; S.py += (dy / d) * step;
          markExplored();
        }
      }
      updateWraiths(dt);
    }
    for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt; p.life -= dt; }
    S.particles = S.particles.filter(p => p.life > 0);
    for (const f of S.floaters) f.life -= dt * 0.85;
    S.floaters = S.floaters.filter(f => f.life > 0);
    Render.draw(ctx, S, now);
    requestAnimationFrame(frame);
  }

  /* Staged scenes for screenshots: fixed seed, mid-run state. */
  function stageShot(name) {
    if (name === 'title') { startLevel(1); S.mode = 'title'; return; }
    if (name === 'play') {
      startLevel(2);
      walkSolution(0.8);
      S.compassT = 6; S.message = 'The needle settles toward the arch.';
      return;
    }
    if (name === 'map') {
      startLevel(4);
      walkSolution(0.58);
      S.message = 'Most of the depth is charted.';
      return;
    }
    if (name === 'deep') {
      startLevel(6);
      walkSolution(0.42);
      S.compassT = 6;
      S.message = 'Wraiths drift in the ink-dark.';
      return;
    }
    startLevel(1); S.mode = 'title';
  }

  /* Teleport-walk along the true solution, marking explored/trail as play would. */
  function walkSolution(frac) {
    const m = S.maze;
    const b = Maze.bfs(m.grid, m.start[0], m.start[1]);
    const path = Maze.pathTo(b, m.exit[0], m.exit[1]);
    const n = Math.max(1, Math.floor(path.length * frac));
    for (let i = 0; i < n; i++) {
      const [x, y] = path[i];
      S.px = S.tx = x; S.py = S.ty = y;
      S.trail.add(x + ',' + y);
      markExplored();
      if (m.key && x === m.key[0] && y === m.key[1]) S.hasKey = true;
      if (m.gate && x === m.gate[0] && y === m.gate[1]) { S.gateOpen = true; S.hasKey = false; }
    }
    const [nx, ny] = path[Math.min(n, path.length - 1)];
    S.face = [Math.sign(nx - S.tx) || 1, Math.sign(ny - S.ty)];
    S.moves = n; S.totalMoves = n;
    S.timeLeft = Math.round(S.timeTotal * (1 - frac * 0.8));
    S.score = 340 + m.level * 120;
    S.inkGot = Math.min(2, m.ink.length);
    S.compass = 2;
    // Park wraiths near the player for the deep shot.
    S.wraiths.forEach((wr, i) => {
      const near = path[Math.min(path.length - 1, n + 3 + i * 4)];
      if (near) { wr.x = wr.tx = near[0]; wr.y = wr.ty = near[1]; }
    });
    S.mode = 'playing';
  }

  if (shot) stageShot(shot);
  else { startLevel(1); S.mode = 'title'; }
  requestAnimationFrame(frame);
})();
