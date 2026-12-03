[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Ldz177/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Ldz177/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sunset Ridge Grand Prix — make.fun bounty entry

Build the best racing game, 3 December 2026.
Bounty: https://make.fun/bounty/best-racing-game-20261202-2000

## The game

A top-down circuit racer that plays offline in a desktop browser from static
files — no network, no build step. You drive the orange car around the Sunset
Ridge circuit for 3 laps against three AI rivals (Azure, Goldie, Violet).

- **Driving:** Arrow keys or WASD, with braking, drifting, off-track slowdown
  and wall scrapes. P pauses, R restarts, M mutes.
- **Race:** 3-2-1-GO countdown start, lap counter, live position, race clock,
  current/last/best lap times, speedometer and a minimap with every car on it.
- **The field:** rivals follow the racing line, brake for corners, lift off
  rather than rear-end you, and run at slightly different paces, so the pack
  stays close for the whole race. Bumping is allowed — lean on them.
- **The track:** a hand-built loop with a main straight, a hairpin, S-curves
  and a sweeper, kerbs on the corners, tyre stacks, trees, a grandstand and a
  chequered start/finish line.
- **Sound:** everything is synthesised with WebAudio — engine hum that follows
  speed, skid hiss, countdown beeps and a finish fanfare. No audio files.
- **Finish:** a results table with every car's time when you take the flag,
  and your best race saved in the browser.
- **Fair laps:** lap progress counts only the metres actually driven along
  the circuit, so cutting a corner chord across the infield banks nothing —
  a shortcut cannot teleport you ahead. The rivals run at real racing pace,
  so a clean 3-lap win is a fight, not a procession.
- **Camera:** follows the player with a look-ahead along its velocity, so the
  road ahead is visible sooner; the sunset vignette and autumn trees give the
  ridge its late-afternoon light.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

or open `game/index.html` in a desktop browser (served over HTTP is the
reliable route for ES modules).

## Shots

`screenshots/` holds 4 frames rendered by the game's own code
(`game/src/shots.js` drives the real rules forward with an autopilot, so each
frame is what a real race looks like): the title over the grid, lap 2 on the
main straight, the pack bunched through the hairpin, and the results screen.

## Layout

| Path | What it is |
|---|---|
| `main.ts` | Node 22 entry: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` |
| `vendor/makefun-game.ts` | The kit's library, copied unchanged |
| `game/index.html` | The page; loads `src/main.js` as a module |
| `game/src/config.js` | Tunables: track points, physics, drivers, palette |
| `game/src/track.js` | The Sunset Ridge circuit (Catmull-Rom loop, sampled) |
| `game/src/car.js` | Car physics and the AI driver |
| `game/src/world.js` | Race state: countdown, laps, timing, positions, bumps |
| `game/src/render.js` | Canvas painting: track, cars, HUD, screens |
| `game/src/input.js` | Keyboard and mouse |
| `game/src/audio.js` | Synthesised WebAudio sounds |
| `game/src/shots.js` | Staged screenshot scenes (real gameplay, autopilot) |
| `game/src/main.js` | Boot, game loop, `?shot=` screenshot mode |
| `game/src/random.js` | Seeded RNG for decorations and rival pace |
| `screenshots/` | 4 real renders of the game |
| `shots.json` | The 4 screenshot scenes and their seeds |

Everything in the game — the name, the track, the art, the sounds — is
original, made for this bounty.
