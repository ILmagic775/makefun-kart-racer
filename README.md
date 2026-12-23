# Neon Night Market Grand Prix — kart racing under the lanterns

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ILmagic775/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ILmagic775/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

Bounty: https://make.fun/bounty/best-kart-racer-game-20261222-1600

The market is closed, the lanterns are lit, and eight karts are on the grid.
Race **3 laps** through a neon night market — past noodle stalls and tea
stands, under strings of glowing lanterns, around the pond S-bend and the
hairpin home — against seven rivals with names, colours and grudges.

## How to play

- **WASD / arrow keys** — drive. Hold **W** through the countdown for a
  rocket start.
- **Shift / Space** — drift through corners; release to fire the mini-turbo
  (blue → orange → pink the longer you hold the slide).
- **E / right-click** — use your item. **Hold the mouse** to steer toward
  the cursor; click the big buttons to start and re-race.
- **P** pause · **R** restart · **M** sound on/off.

## The race

- **Lantern boxes** spin on the track in rows of four. Grab one and the item
  roulette rolls: a **Chili Rocket** boost, a **Pearl Slick** to drop behind
  you (rivals spin out on the glossy pearls), or a **Homing Firecracker**
  that hunts the kart ahead. Leaders get defensive items; tail-enders get
  the good stuff.
- **Cyan chevron pads** sling you forward; the plaza off the racing line is
  slow and dusty, and the lantern-pole barrier is not your friend.
- Live HUD: position, lap counter, race clock and best lap, full standings,
  a minimap with every kart, an item slot, a speedometer and a drift meter.
- Seven AI rivals brake for corners, wander their lines, dodge slicks, use
  their items and rubber-band just enough to keep the pack honest.
- Synthesized sound: engine note that climbs with speed, countdown beeps,
  pickup jingles, boost whooshes and a finish fanfare. No audio files.

## Run it

Static files, no build step, no network: serve `game/` with any static HTTP
server (or `node serve.ts` if present) and open it in desktop Chrome.
`main.ts` hands the entry in: it copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the vendored make.fun
library (`MAKEFUN_OUTPUT_DIR` stands in for `/output` locally).
