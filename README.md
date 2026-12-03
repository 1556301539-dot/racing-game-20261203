# Neon Velocity — 霓虹极速

[![best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/1556301539-dot/racing-game-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/1556301539-dot/racing-game-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A complete, original top-down racing game for the [best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000) bounty: outrun seven rivals over 3 laps on a neon night circuit, with a live position, lap counter, speed readout, nitro pads and a finish line that decides the standings.

## Play

Serve `game/` with any static server, or run `node serve.ts` and open http://localhost:8080. No build step, no network request, desktop Chrome.

- **Drive:** Arrow keys / WASD, or hold the mouse button and steer toward the pointer
- **Nitro:** Space (green pads on the road refill the meter)
- **Pause:** P · **Mute:** M · **Restart from the finish screen:** R or click

## The race

- 8 cars on the grid (you start last, number 7, orange), 3 laps, positions 1st–8th
- A closed circuit with a hairpin, S-curves and a sweeper, drawn as one recognisable track: neon cyan/magenta edges, red/white curbs, a checkered start/finish line
- Live HUD: position, lap, score, race time, best lap, speed in km/h, nitro meter, and a minimap with every car
- Rivals brake for corners, dodge each other and overtake; going off the road bogs you down
- Finish screen with the full standings, total time, best lap and score; the best score is kept in the browser

## Sound

All sound is synthesised with WebAudio — engine hum tied to speed, skid, pickup chimes, countdown beeps, contact thuds and a finish fanfare. No audio files.

## Layout

- `main.ts` — the hand-in program (Node 22, stdlib only): copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `game/index.html` + `game/src/` — the game: `config.js` (tuning and theme), `track.js` (the circuit spline), `world.js` (rules, physics, AI), `render.js` (drawing and HUD), `input.js`, `audio.js`, `shots.js` (staged screenshot scenes), `main.js` (boot and loop), `random.js` (seeded RNG)
- `vendor/makefun-game.ts` — copied unchanged from the competition kit
- `screenshots/` — 4 real renders of the game's own code, staged with `?shot=start|play|chase|end&seed=N`
- `shots.json` — the shot each screenshot was taken from

## Screenshots

| Shot | Scene |
| --- | --- |
| `1-race.jpg` | Mid-race, lap 2, chasing the pack |
| `2-start.jpg` | Title screen over the grid on the start line |
| `3-chase.jpg` | A close duel, nitro lit |
| `4-finish.jpg` | The finish screen with full standings |

## License

MIT — see [LICENSE](LICENSE).
