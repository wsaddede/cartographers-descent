# cartographers-descent

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/wsaddede/cartographers-descent/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/wsaddede/cartographers-descent/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

The Cartographer's Descent is an original maze game for the browser: chart a drowned archive one procedurally generated maze at a time, reach the golden arch before your candle burns out, and watch your survey map fill in as you walk. No build step, no libraries, no network requests — vanilla JavaScript on canvas, with WebAudio-synthesised sound.

## Run it

```sh
python3 -m http.server 8000 --directory game
# then open http://localhost:8000/ in desktop Chrome
```

## How it plays

- **Fog and map:** your lantern lights a few corridors; explored ground
  stays dimly visible, and the survey map on the right fills in cell by
  cell with a charted percentage. The exit arch glows when seen.
- **The candle:** every depth is timed and your moves are counted. Ink
  wells feed the flame (+5s); thorn beds (−3s) and ink wraiths (−5s,
  from depth 3) steal it. A wrong turn costs candle, not just steps.
  If the candle dies, relight at the same depth for a score penalty
  instead of restarting the whole descent.
- **Tools that change the route:** a compass [C] points to the arch and
  lights its shaft for a few seconds; from depth 2 a locked gate bars the
  solution path and the brass key hides in a dead end off it.
- **Depths:** mazes grow from 15×15 upward with more loops, thorns and
  wraiths; score rewards time left, map charted and ink gathered.
- **Controls:** arrows / WASD to walk (hold to keep going), click a
  corridor to pathfind there through charted ground, `C` compass,
  `P` pause, `M` sound.

## Layout

- `game/index.html` — page shell
- `game/src/maze.js` — seeded maze generation, BFS solving, level building
- `game/src/render.js` — canvas drawing: fogged maze, minimap, HUD, screens
- `game/src/main.js` — game state, input, wraiths, rules, screenshot staging
- `game/src/audio.js` — WebAudio sound synthesis
- `game/src/style.css` — parchment frame
- `main.ts` — copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four JPEG renders of the game itself, from the
  `?shot=` scenes (cover, map, deep, title)

Screenshot staging: `index.html?shot=play|map|deep|title` loads a fixed
mid-run scene; `?seed=N` starts a run from a given seed.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=wsaddede&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
