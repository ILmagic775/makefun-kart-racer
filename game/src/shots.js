// Deterministic screenshot staging: ?shot=start|race|finish in the browser,
// or tools/shots.mjs in Node. Each scene is the real game state, driven by
// the real step() with autopilot where motion is needed — never composited.

import { TRACK, START_S, placeKart, pointAt, step, updateRanks, confetti, player } from './world.js';

const DT = 1 / 60;

function drive(state, seconds) {
  for (let t = 0; t < seconds; t += DT) step(state, DT, { autopilot: true, up: true });
  state.events.length = 0;
}

export function stageShot(state, scene) {
  const you = player(state);
  if (scene === 'start') {
    // On the grid under the gantry, countdown showing 3, engines revving.
    state.phase = 'countdown';
    state.countT = 3.35;
    drive(state, 0.9); // rev puffs only; phase stays countdown
    state.countT = 3.35;
    state.snapCam = true;
  } else if (scene === 'race') {
    // Lap 2, player 2nd and boosting past the lantern boxes with a
    // firecracker in hand; a rival drifts ahead, a slick waits behind.
    state.phase = 'race';
    const base = START_S + TRACK.length * 1.30; // lap 2, approaching box row
    const spots = [
      { id: 3, ahead: 350, lat: -34 },   // Chili leads
      { id: 0, ahead: 160, lat: 30 },    // player chasing
      { id: 1, ahead: -70, lat: -56 },
      { id: 5, ahead: -220, lat: 44 },
      { id: 2, ahead: -210, lat: -20 },
      { id: 4, ahead: -330, lat: 52 },
      { id: 6, ahead: -470, lat: -44 },
      { id: 7, ahead: -610, lat: 18 },
    ];
    for (const spot of spots) {
      const kart = state.karts[spot.id];
      placeKart(kart, base + spot.ahead, spot.lat);
      kart.total = (base - START_S) + spot.ahead;
      kart.lap = 2;
      kart.vx = Math.cos(kart.angle) * 470;
      kart.vy = Math.sin(kart.angle) * 470;
    }
    state.raceTime = 33.8;
    you.bestLap = 16.2;
    drive(state, 0.85);
    you.item = 'firecracker';
    you.roulette = 0;
    you.boostT = 1.4;
    you.vx = Math.cos(you.angle) * 715;
    you.vy = Math.sin(you.angle) * 715;
    you.speedF = 715;
    you.lap = 2;
    state.karts[3].drifting = true;
    state.karts[3].driftCharge = 0.9;
    const slickAt = pointAt(base - 30, -58);
    state.slicks.push({ x: slickAt.x, y: slickAt.y, owner: 3, age: 2 });
    state.banner = { text: 'LAP 2', sub: 'Chili is just ahead — firecracker ready!', ttl: 2, max: 2 };
    updateRanks(state);
    state.snapCam = true;
  } else if (scene === 'finish') {
    // Player crosses the line first under confetti; full standings shown.
    state.phase = 'race';
    const order = [0, 3, 1, 5, 2, 6, 4, 7];
    order.forEach((id, i) => {
      const kart = state.karts[id];
      const behind = i === 0 ? 26 : -60 - i * 95;
      placeKart(kart, START_S + behind, [8, -46, 48, -30, 40, -54, 22, -14][i]);
      kart.total = 3 * TRACK.length + behind;
      kart.lap = 3;
      kart.vx = Math.cos(kart.angle) * (i === 0 ? 430 : 390);
      kart.vy = Math.sin(kart.angle) * (i === 0 ? 430 : 390);
      kart.finished = true;
      kart.finishTime = 51.6 + i * (1.1 + i * 0.4);
      kart.bestLap = 16.4 + i * 0.5;
    });
    state.raceTime = 51.6;
    you.item = null;
    updateRanks(state);
    confetti(state, you.x, you.y - 40, 200);
    confetti(state, you.x - 260, you.y - 120, 90);
    drive(state, 0.55);
    state.phase = 'finish';
    state.banner = null;
    updateRanks(state);
    state.snapCam = true;
  }
  return state;
}
