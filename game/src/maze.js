'use strict';
/* maze.js — seeded maze generation, solving and placement for The Cartographer's Descent.
   A maze is a grid of cells: 1 = wall, 0 = floor. Odd coordinates are rooms. */
window.Maze = (function () {

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  /* Recursive-backtracker maze, then braid: knock out extra walls so loops
     exist and a wrong turn is a detour, not always a dead end. */
  function generate(w, h, rng, braid) {
    const g = [];
    for (let y = 0; y < h; y++) g.push(new Array(w).fill(1));
    const stack = [[1, 1]];
    g[1][1] = 0;
    while (stack.length) {
      const [x, y] = stack[stack.length - 1];
      const opts = [];
      for (const [dx, dy] of DIRS) {
        const nx = x + dx * 2, ny = y + dy * 2;
        if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && g[ny][nx] === 1) opts.push([nx, ny, dx, dy]);
      }
      if (!opts.length) { stack.pop(); continue; }
      const [nx, ny, dx, dy] = opts[(rng() * opts.length) | 0];
      g[y + dy][x + dx] = 0;
      g[ny][nx] = 0;
      stack.push([nx, ny]);
    }
    let knock = Math.floor(w * h * braid);
    let guard = knock * 30;
    while (knock > 0 && guard-- > 0) {
      const x = 1 + ((rng() * (w - 2)) | 0), y = 1 + ((rng() * (h - 2)) | 0);
      if (g[y][x] !== 1) continue;
      const horiz = g[y][x - 1] === 0 && g[y][x + 1] === 0;
      const vert = g[y - 1][x] === 0 && g[y + 1][x] === 0;
      if (horiz !== vert) { g[y][x] = 0; knock--; }
    }
    return g;
  }

  /* BFS distances + parent map from a floor cell. `pass(x,y)` may veto cells. */
  function bfs(g, sx, sy, pass) {
    const h = g.length, w = g[0].length;
    const dist = new Int32Array(w * h).fill(-1);
    const prev = new Int32Array(w * h).fill(-1);
    const q = [sy * w + sx];
    dist[sy * w + sx] = 0;
    for (let head = 0; head < q.length; head++) {
      const cur = q[head], cx = cur % w, cy = (cur / w) | 0;
      for (const [dx, dy] of DIRS) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        if (g[ny][nx] === 1 || dist[ny * w + nx] !== -1) continue;
        if (pass && !pass(nx, ny)) continue;
        dist[ny * w + nx] = dist[cur] + 1;
        prev[ny * w + nx] = cur;
        q.push(ny * w + nx);
      }
    }
    return { dist, prev, w };
  }

  function pathTo(b, tx, ty) {
    const w = b.w;
    if (b.dist[ty * w + tx] < 0) return null;
    const path = [];
    let cur = ty * w + tx;
    while (cur !== -1) { path.push([cur % w, (cur / w) | 0]); cur = b.prev[cur]; }
    return path.reverse();
  }

  function floorCells(g) {
    const out = [];
    for (let y = 0; y < g.length; y++)
      for (let x = 0; x < g[0].length; x++)
        if (g[y][x] === 0) out.push([x, y]);
    return out;
  }

  function deadEnds(g) {
    return floorCells(g).filter(([x, y]) =>
      DIRS.filter(([dx, dy]) => g[y + dy] && g[y + dy][x + dx] === 0).length === 1);
  }

  /* Build one level: maze, far exit, key+gate, ink, thorns, wraith spawns. */
  function buildLevel(level, seed) {
    const rng = mulberry32(seed);
    const size = Math.min(15 + (level - 1) * 4, 39);
    const braid = Math.min(0.02 + level * 0.008, 0.07);
    const g = generate(size, size, rng, braid);
    const start = [1, 1];
    const fromStart = bfs(g, start[0], start[1]);
    // Exit: among the farthest reachable cells, prefer a dead end.
    let best = -1; const far = [];
    for (const [x, y] of floorCells(g)) {
      const d = fromStart.dist[y * size + x];
      if (d > best) { best = d; far.length = 0; far.push([x, y]); }
      else if (d === best) far.push([x, y]);
    }
    const exit = far[(rng() * far.length) | 0];
    const solution = pathTo(fromStart, exit[0], exit[1]);

    const used = new Set([start.join(','), exit.join(',')]);
    const take = (cells) => {
      const pool = cells.filter(c => !used.has(c.join(',')));
      if (!pool.length) return null;
      const c = pool[(rng() * pool.length) | 0];
      used.add(c.join(','));
      return c;
    };
    const ends = deadEnds(g);
    const farEnds = ends.filter(([x, y]) => fromStart.dist[y * size + x] > best * 0.35);
    const midCells = floorCells(g).filter(([x, y]) => {
      const d = fromStart.dist[y * size + x];
      return d > best * 0.25 && d < best * 0.85;
    });

    // Gate on the solution path (level 2+), key off the path in a dead end.
    let gate = null, key = null;
    if (level >= 2 && solution.length > 14) {
      const at = Math.floor(solution.length * (0.55 + rng() * 0.2));
      gate = solution[at];
      used.add(gate.join(','));
      key = take(farEnds.length ? farEnds : ends);
      if (!key) { used.delete(gate.join(',')); gate = null; }
    }

    const ink = [];
    const inkCount = 3 + Math.min(level, 6);
    for (let i = 0; i < inkCount; i++) { const c = take(ends.concat(midCells)); if (c) ink.push(c); }
    const compasses = [];
    for (let i = 0; i < 2; i++) { const c = take(midCells); if (c) compasses.push(c); }
    const thorns = [];
    const thornCount = level >= 2 ? 2 + level : 0;
    for (let i = 0; i < thornCount; i++) { const c = take(midCells); if (c) thorns.push(c); }
    const wraiths = [];
    const wraithCount = level >= 3 ? Math.min(1 + ((level / 2) | 0), 4) : 0;
    for (let i = 0; i < wraithCount; i++) { const c = take(midCells); if (c) wraiths.push(c); }

    return {
      level, size, grid: g, start, exit, gate, key, ink, compasses, thorns, wraiths,
      solutionLength: solution.length,
      parSeconds: Math.round(solution.length * 0.62) + 30,
    };
  }

  return { mulberry32, generate, bfs, pathTo, floorCells, deadEnds, buildLevel, DIRS };
})();
