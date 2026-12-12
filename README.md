# The Cartographer's Descent — 3 Floors, 12 Secret Rooms, One Way Out

[![Make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Rank](https://make.fun/badge/best-maze-game-20261212-1200/zynthlabsio/cartographers-descent/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![Reward](https://make.fun/badge/best-maze-game-20261212-1200/zynthlabsio/cartographers-descent/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

You are Ira Voss, cartographer of the deep. Three procedural maze floors stand
between you and the surface: the Sunlit Galleries, the Drowned Stacks, and the
Lantern Deep. Find the Brass Key, open the Sun Gate, and reach the EXIT before
your torch dies. Fog of war hides the maze; your charted minimap fills as you
walk. Patrol wraiths hunt the dark — but they are fair: they back away when
you get close, and a cornered wraith dissolves rather than trap you. Twelve
secret rooms hide on the dead ends, worth 150 points each.

## How to play

- **WASD / arrow keys** — move through the maze
- **E** — open the Sun Gate (stand on the gate cell with a key)
- **P / Esc** — pause
- **M** — mute

Win: reach the EXIT on floor 3 before the torch runs out. Lose: the torch
burns out, or the wraiths take your last heart. Each floor refills your 3 HP
and gives you a fresh par time (3:00 / 3:00 / 3:30). Keys are worth 100,
secrets 150, and clearing a floor pays 500 plus 10 per second left on the
torch.

## Run it locally

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static HTTP server. No build step, no
network requests, no libraries — vanilla JavaScript ES modules, canvas 2D,
and synthesized WebAudio blips.

## Tech

- `game/src/config.js` — field, floors, palette, scores
- `game/src/random.js` — seeded mulberry32 RNG (every run is deterministic)
- `game/src/maze.js` — recursive-backtracker perfect maze, Sun Gate, keys, secrets
- `game/src/world.js` — player walker, fair wraith patrols, fog of war, timer
- `game/src/render.js` — the cockpit: goals, minimap, log, status, gauges
- `game/src/shots.js` — screenshot staging through real autopilot play
- `main.ts` — hands the game in with the make.fun dossier builder

Entry for the make.fun competition
[best-maze-game-20261212-1200](https://make.fun/bounty/best-maze-game-20261212-1200)
— "Make the best maze game".
