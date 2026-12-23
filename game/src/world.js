// Neon Night Market Grand Prix — race world: track spline, kart physics,
// AI rivals, items, laps and standings. Pure logic, no DOM: the browser
// shell (main.js) feeds it input, render.js draws it, and the screenshot
// tool stages it in Node with the exact same code.

export const ROAD_HALF = 104;          // half the drivable road width, world px
export const TOTAL_LAPS = 3;
export const RACERS = [
  { name: 'YOU',    color: '#ff4757', trim: '#ffe66d', helmet: '#ffffff' },
  { name: 'Momo',   color: '#2ed573', trim: '#ffffff', helmet: '#ff6b81' },
  { name: 'Bao',    color: '#ffa502', trim: '#2f3542', helmet: '#ffffff' },
  { name: 'Chili',  color: '#e84118', trim: '#fbc531', helmet: '#2f3542' },
  { name: 'Taro',   color: '#9b59d0', trim: '#f8a5c2', helmet: '#ffffff' },
  { name: 'Suki',   color: '#1e90ff', trim: '#ffffff', helmet: '#ffa502' },
  { name: 'Pepper', color: '#00b8a9', trim: '#ffe66d', helmet: '#e84118' },
  { name: 'Nori',   color: '#f368e0', trim: '#48dbfb', helmet: '#ffffff' },
];
export const ITEMS = {
  chili:       { name: 'Chili Rocket',    blurb: 'a fiery burst of speed' },
  pearl:       { name: 'Pearl Slick',     blurb: 'drop it — rivals spin out' },
  firecracker: { name: 'Homing Firecracker', blurb: 'chases the kart ahead' },
};

// ---------------------------------------------------------------- track ---
// A hand-drawn night-market loop: long lantern straight, a fast right
// sweeper, an S-bend past the food stalls and a tight hairpin home.
const CONTROL = [
  [0, 920], [720, 920], [1330, 900], [1780, 780], [1980, 540], [1880, 310],
  [1520, 270], [1260, 430], [1050, 310], [800, 185], [450, 225], [245, 430],
  [425, 630], [250, 800], [-210, 885],
];
const SAMPLES_PER_SEG = 64;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEG; j++) pts.push(catmull(p0, p1, p2, p3, j / SAMPLES_PER_SEG));
  }
  const m = pts.length;
  const samples = [];
  let length = 0;
  for (let i = 0; i < m; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % m];
    if (i > 0) length += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    const tx = nx - x, ty = ny - y, tl = Math.hypot(tx, ty) || 1;
    samples.push({ x, y, tx: tx / tl, ty: ty / tl, cum: length });
  }
  length += Math.hypot(pts[0][0] - pts[m - 1][0], pts[0][1] - pts[m - 1][1]);
  for (const s of samples) { s.nx = -s.ty; s.ny = s.tx; } // left normal
  // curvature ahead, for AI braking points
  for (let i = 0; i < m; i++) {
    const a = samples[i], b = samples[(i + 42) % m];
    a.curve = Math.abs(Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
  }
  const bounds = { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 };
  for (const s of samples) {
    bounds.minX = Math.min(bounds.minX, s.x); bounds.maxX = Math.max(bounds.maxX, s.x);
    bounds.minY = Math.min(bounds.minY, s.y); bounds.maxY = Math.max(bounds.maxY, s.y);
  }
  return { samples, length, bounds };
}
export const TRACK = buildTrack();

/** Point on the centre line at arc length s (wraps), shifted sideways. */
export function pointAt(s, lateral = 0) {
  const L = TRACK.length, sm = TRACK.samples;
  let w = ((s % L) + L) % L;
  let lo = 0, hi = sm.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (sm[mid].cum <= w) lo = mid; else hi = mid - 1; }
  const a = sm[lo], b = sm[(lo + 1) % sm.length];
  const segLen = ((b.cum - a.cum) + L) % L || 1;
  const t = Math.min(1, (w - a.cum) / segLen);
  const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
  return {
    x: x + a.nx * lateral, y: y + a.ny * lateral,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny, angle: Math.atan2(a.ty, a.tx), index: lo,
  };
}

/** Arc length of the start/finish line (on the lantern straight). */
export const START_S = (() => {
  let best = 0, bd = 1e18;
  TRACK.samples.forEach((s, i) => {
    const d = (s.x - 380) ** 2 + (s.y - 918) ** 2;
    if (d < bd) { bd = d; best = i; }
  });
  return TRACK.samples[best].cum;
})();

function nearestSample(kart) {
  const sm = TRACK.samples, m = sm.length;
  let best = kart.sampleIdx, bd = Infinity;
  for (let o = -70; o <= 70; o += 2) {
    const i = ((kart.sampleIdx + o) % m + m) % m;
    const d = (sm[i].x - kart.x) ** 2 + (sm[i].y - kart.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  for (let o = -2; o <= 2; o++) {
    const i = ((best + o) % m + m) % m;
    const d = (sm[i].x - kart.x) ** 2 + (sm[i].y - kart.y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  kart.sampleIdx = best;
  return sm[best];
}

export function placeKart(kart, s, lateral) {
  const p = pointAt(s, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle;
  kart.vx = 0; kart.vy = 0; kart.sampleIdx = p.index;
  kart.s = ((s % TRACK.length) + TRACK.length) % TRACK.length;
  kart.lateral = lateral;
}

// ------------------------------------------------------------------ rng ---
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------- scenery ----
const STALL_WORDS = ['NOODLES', 'TEA', 'LANTERNS', 'BBQ', 'TOYS', 'DUMPLINGS', 'SWEETS', 'KITES', 'FRUIT', 'GAMES'];
const STALL_COLORS = ['#ff6b81', '#ffa502', '#2ed573', '#1e90ff', '#eccc68', '#ff7f50', '#7bed9f', '#70a1ff', '#f368e0', '#48dbfb'];

function buildScenery(rng) {
  const stalls = [], lanterns = [], strings = [];
  const clearOf = (x, y, min) => TRACK.samples.every((s, i) => i % 4 || (s.x - x) ** 2 + (s.y - y) ** 2 > min * min);
  for (let s = 260; s < TRACK.length; s += 330 + rng() * 260) {
    const side = rng() < 0.5 ? -1 : 1;
    const p = pointAt(START_S + s, side * (ROAD_HALF + 165 + rng() * 70));
    if (clearOf(p.x, p.y, ROAD_HALF + 95)) {
      stalls.push({
        x: p.x, y: p.y, angle: Math.atan2(-p.ny * side, -p.nx * side),
        word: STALL_WORDS[(rng() * STALL_WORDS.length) | 0],
        color: STALL_COLORS[(rng() * STALL_COLORS.length) | 0],
        w: 150 + rng() * 60,
      });
    }
  }
  for (let s = 120; s < TRACK.length; s += 250) {
    for (const side of [-1, 1]) {
      const p = pointAt(START_S + s + (side > 0 ? 125 : 0), side * (ROAD_HALF + 42));
      lanterns.push({ x: p.x, y: p.y, hue: rng() });
    }
  }
  for (const f of [0.06, 0.3, 0.52, 0.74, 0.92]) {
    const a = pointAt(START_S + f * TRACK.length, -(ROAD_HALF + 30));
    const b = pointAt(START_S + f * TRACK.length, ROAD_HALF + 30);
    strings.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, seed: rng() * 10 });
  }
  return { stalls, lanterns, strings };
}

// --------------------------------------------------------------- state ----
export function createState(seed = 7) {
  const rng = mulberry32(seed);
  const state = {
    phase: 'title',           // title | countdown | race | finish
    paused: false,
    time: 0, raceTime: 0, countT: 0, goFlash: 0,
    rng, seed,
    karts: [], boxes: [], pads: [], slicks: [], rockets: [], particles: [],
    events: [], banner: null, finishDelay: 0,
    cam: { x: 880, y: 560, zoom: 0.36 },
    scenery: buildScenery(mulberry32(seed * 31 + 5)),
    muted: false,
  };
  resetRace(state);
  state.phase = 'title';
  return state;
}

export function resetRace(state) {
  const rng = state.rng;
  state.phase = 'countdown';
  state.raceTime = 0; state.countT = 3.6; state.goFlash = 0; state.finishDelay = 0;
  state.slicks = []; state.rockets = []; state.particles = []; state.banner = null;
  // grid: player starts 5th, two abreast behind the line
  const order = [1, 2, 3, 4, 0, 5, 6, 7];
  state.karts = RACERS.map((r, i) => {
    const slot = order.indexOf(i);
    const row = (slot / 2) | 0, col = slot % 2;
    const back = 95 + row * 86, lateral = col === 0 ? -50 : 50;
    const kart = {
      id: i, ...r, isPlayer: i === 0,
      x: 0, y: 0, vx: 0, vy: 0, angle: 0, steerVis: 0,
      sampleIdx: 0, s: 0, lateral: 0, total: -back, lap: 1, rank: slot + 1,
      item: null, roulette: 0, boostT: 0, spinT: 0, spinDir: 1,
      drifting: false, driftCharge: 0, offroad: false, wrongWay: false,
      finished: false, finishTime: 0, lapStart: 0, lastLap: 0, bestLap: 0,
      skill: i === 0 ? 1 : 0.865 + rng() * 0.08,
      lane: (rng() - 0.5) * 90, lanePhase: rng() * 6.28, itemWait: 0,
      bumpCool: 0, wheelSpin: 0,
    };
    placeKart(kart, START_S - back, lateral);
    return kart;
  });
  state.boxes = [];
  for (const f of [0.15, 0.37, 0.57, 0.79]) {
    for (const lat of [-66, -22, 22, 66]) {
      const p = pointAt(START_S + f * TRACK.length, lat);
      state.boxes.push({ x: p.x, y: p.y, active: true, respawn: 0, phase: rng() * 6.28 });
    }
  }
  state.pads = [0.24, 0.47, 0.68, 0.9].map((f, i) => {
    const p = pointAt(START_S + f * TRACK.length, [-38, 34, -30, 40][i]);
    return { x: p.x, y: p.y, angle: p.angle };
  });
  updateRanks(state);
  const you = state.karts[0];
  state.cam = { x: you.x + 130, y: you.y - 40, zoom: 0.66 };
}

export function player(state) { return state.karts[0]; }

export function updateRanks(state) {
  const sorted = [...state.karts].sort((a, b) =>
    (b.finished - a.finished) ||
    (a.finished ? a.finishTime - b.finishTime : b.total - a.total));
  sorted.forEach((k, i) => { k.rank = i + 1; });
  state.standings = sorted;
  return sorted;
}

export function ordinal(n) {
  return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || 'th');
}

function banner(state, text, sub = '', ttl = 2.2) {
  state.banner = { text, sub, ttl, max: ttl };
}

function burst(state, x, y, n, colors, speed, life, size, gravity = 0) {
  for (let i = 0; i < n && state.particles.length < 700; i++) {
    const a = state.rng() * 6.283, v = speed * (0.3 + state.rng() * 0.9);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + state.rng() * 0.8), maxLife: life,
      color: colors[(state.rng() * colors.length) | 0],
      size: size * (0.6 + state.rng() * 0.9), gravity, shape: 'dot', rot: state.rng() * 6.28,
    });
  }
}
export function confetti(state, x, y, n = 130) {
  const colors = ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#f368e0', '#ffe66d', '#48dbfb'];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (state.rng() - 0.5) * 1.7, v = 260 + state.rng() * 420;
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: 1.6 + state.rng() * 1.4, maxLife: 3,
      color: colors[(state.rng() * colors.length) | 0],
      size: 5 + state.rng() * 6, gravity: 340, shape: 'rect', rot: state.rng() * 6.28,
    });
  }
}

// ---------------------------------------------------------------- items ---
function rollItem(state, kart) {
  const r = state.rng();
  if (kart.rank === 1) return r < 0.55 ? 'pearl' : 'chili';
  if (kart.rank >= 6) return r < 0.45 ? 'firecracker' : r < 0.85 ? 'chili' : 'pearl';
  return r < 0.4 ? 'chili' : r < 0.7 ? 'firecracker' : 'pearl';
}

export function useItem(state, kart) {
  if (!kart.item || kart.spinT > 0 || kart.finished) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'chili') {
    kart.boostT = Math.max(kart.boostT, 1.7);
    state.events.push({ type: 'boost', kart });
    if (kart.isPlayer) banner(state, 'CHILI ROCKET!', '', 1.1);
  } else if (item === 'pearl') {
    const bx = kart.x - Math.cos(kart.angle) * 46, by = kart.y - Math.sin(kart.angle) * 46;
    state.slicks.push({ x: bx, y: by, owner: kart.id, age: 0 });
    state.events.push({ type: 'drop', kart });
  } else if (item === 'firecracker') {
    state.rockets.push({
      x: kart.x + Math.cos(kart.angle) * 40, y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, owner: kart.id, life: 4.5, speed: 620,
    });
    state.events.push({ type: 'launch', kart });
    if (kart.isPlayer) banner(state, 'FIRECRACKER AWAY!', '', 1.1);
  }
}

function spinOut(state, kart, cause) {
  if (kart.spinT > 0 || kart.finished) return;
  kart.spinT = 1.15;
  kart.spinDir = state.rng() < 0.5 ? -1 : 1;
  kart.boostT = 0; kart.drifting = false; kart.driftCharge = 0;
  burst(state, kart.x, kart.y, 16, ['#ffe66d', '#ffffff', '#ffa502'], 190, 0.7, 5);
  state.events.push({ type: 'spin', kart, cause });
  if (kart.isPlayer) banner(state, cause === 'pearl' ? 'PEARL SLICK!' : 'FIRECRACKER HIT!', 'you spin out!', 1.4);
}

// ------------------------------------------------------------------- AI ---
function aiInput(state, kart, dt) {
  const look = 130 + Math.hypot(kart.vx, kart.vy) * 0.42;
  const laneWander = Math.sin(state.time * 0.35 + kart.lanePhase) * 34;
  let target = pointAt(kart.s + look, kart.lane + laneWander);
  // shy away from pearl slicks just ahead
  for (const slick of state.slicks) {
    const dx = slick.x - kart.x, dy = slick.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    if (ahead > 0 && ahead < 150 && Math.abs(dx * -Math.sin(kart.angle) + dy * Math.cos(kart.angle)) < 46) {
      target = pointAt(kart.s + look, kart.lane > 0 ? -58 : 58);
    }
  }
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));
  const curve = TRACK.samples[(kart.sampleIdx + 46) % TRACK.samples.length].curve;
  const cornerSpeed = 525 - Math.min(295, curve * 430);
  const speed = Math.hypot(kart.vx, kart.vy);
  const input = {
    up: speed < cornerSpeed + 60, down: speed > cornerSpeed + 130,
    steer, drift: Math.abs(diff) > 0.62 && speed > 330,
  };
  // item brain
  if (kart.item && state.phase === 'race') {
    kart.itemWait -= dt;
    if (kart.itemWait <= 0) {
      const ahead = state.karts.some((o) => o !== kart && o.total > kart.total && o.total - kart.total < 620);
      if (kart.item === 'chili' && Math.abs(diff) < 0.25) useItem(state, kart);
      else if (kart.item === 'pearl' && kart.rank <= 5) useItem(state, kart);
      else if (kart.item === 'firecracker' && ahead) useItem(state, kart);
      else kart.itemWait = 0.4;
    }
  }
  return input;
}

// --------------------------------------------------------------- physics --
function driveKart(state, kart, input, dt) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let vf = kart.vx * fx + kart.vy * fy;
  let vl = kart.vx * -fy + kart.vy * fx;

  if (kart.spinT > 0) {
    kart.spinT -= dt;
    kart.angle += kart.spinDir * 9.5 * dt * Math.min(1, kart.spinT + 0.25);
    vf *= Math.exp(-2.6 * dt); vl *= Math.exp(-2.6 * dt);
  } else {
    const steer = input.steer || 0;
    kart.steerVis += (steer - kart.steerVis) * Math.min(1, dt * 14);
    const wantDrift = input.drift && steer !== 0 && vf > 250;
    if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftCharge = 0; }
    if (kart.drifting && (!input.drift || vf < 170)) {
      if (kart.driftCharge > 0.55) {
        kart.boostT = Math.max(kart.boostT, Math.min(1.5, 0.45 + kart.driftCharge * 0.55));
        state.events.push({ type: 'driftBoost', kart, charge: kart.driftCharge });
        if (kart.isPlayer && kart.driftCharge > 1.15) banner(state, 'SUPER MINI-TURBO!', '', 1.0);
      }
      kart.drifting = false; kart.driftCharge = 0;
    }
    if (kart.drifting) {
      kart.driftCharge += dt;
      if (state.rng() < 0.75) {
        const tier = kart.driftCharge > 1.15 ? '#f368e0' : kart.driftCharge > 0.55 ? '#ffa502' : '#48dbfb';
        state.particles.push({
          x: kart.x - fx * 26 + (state.rng() - 0.5) * 30, y: kart.y - fy * 26 + (state.rng() - 0.5) * 30,
          vx: -kart.vx * 0.25 + (state.rng() - 0.5) * 130, vy: -kart.vy * 0.25 + (state.rng() - 0.5) * 130,
          life: 0.4, maxLife: 0.4, color: tier, size: 4.5, gravity: 0, shape: 'dot', rot: 0,
        });
      }
    }
    const turnBase = kart.drifting ? 3.55 : 2.75;
    const gripTurn = Math.min(1, Math.abs(vf) / 240);
    kart.angle += steer * turnBase * gripTurn * dt * (vf < -5 ? -1 : 1);

    // engine
    let top = 545 * (kart.isPlayer ? 1 : kart.skill);
    if (!kart.isPlayer) { // gentle rubber-banding keeps the pack honest
      const gap = player(state).total - kart.total;
      top *= gap > 700 ? 1.06 : gap < -700 ? 0.96 : 1;
    }
    if (kart.boostT > 0) { top = 770; kart.boostT -= dt; }
    if (kart.offroad) top = Math.min(top, 300);
    if (input.up) vf += (kart.boostT > 0 ? 880 : 455) * dt;
    if (input.down) vf -= (vf > 30 ? 640 : 300) * dt;
    if (vf > top) vf = Math.max(top, vf - 520 * dt);
    if (vf < -185) vf = -185;
    vf *= Math.exp(-(input.up ? 0.12 : 0.55) * dt);
    const grip = kart.drifting ? 2.1 : kart.offroad ? 5.5 : 9.5;
    vl *= Math.exp(-grip * dt);
  }

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * vf - nfy * vl;
  kart.vy = nfy * vf + nfx * vl;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += vf * dt * 0.09;
  kart.speedF = vf;

  // boost flames + exhaust puffs
  if (kart.boostT > 0 && state.rng() < 0.9) {
    state.particles.push({
      x: kart.x - nfx * 34, y: kart.y - nfy * 34,
      vx: -nfx * 260 + (state.rng() - 0.5) * 70, vy: -nfy * 260 + (state.rng() - 0.5) * 70,
      life: 0.34, maxLife: 0.34, color: state.rng() < 0.5 ? '#ffa502' : '#ff4757',
      size: 11 + state.rng() * 9, gravity: 0, shape: 'dot', rot: 0,
    });
  }
  if (kart.offroad && Math.abs(vf) > 160 && state.rng() < 0.6) {
    state.particles.push({
      x: kart.x - nfx * 24 + (state.rng() - 0.5) * 34, y: kart.y - nfy * 24 + (state.rng() - 0.5) * 34,
      vx: (state.rng() - 0.5) * 90, vy: (state.rng() - 0.5) * 90,
      life: 0.55, maxLife: 0.55, color: '#8d86b8', size: 8, gravity: 0, shape: 'dot', rot: 0,
    });
  }
}

function trackKart(state, kart) {
  const c = nearestSample(kart);
  const sNew = c.cum;
  let delta = sNew - kart.s;
  const L = TRACK.length;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  const before = kart.total;
  kart.total += delta;
  kart.s = sNew;
  kart.lateral = (kart.x - c.x) * c.nx + (kart.y - c.y) * c.ny;
  kart.offroad = Math.abs(kart.lateral) > ROAD_HALF - 6;
  kart.wrongWay = (Math.cos(kart.angle) * c.tx + Math.sin(kart.angle) * c.ty) < -0.45
    && Math.hypot(kart.vx, kart.vy) > 90 && state.phase === 'race';

  // soft barrier at the lantern poles
  const limit = ROAD_HALF + 78;
  if (Math.abs(kart.lateral) > limit) {
    const push = Math.abs(kart.lateral) - limit;
    const sign = Math.sign(kart.lateral);
    kart.x -= c.nx * sign * push;
    kart.y -= c.ny * sign * push;
    const vn = kart.vx * c.nx + kart.vy * c.ny;
    if (vn * sign > 0) { kart.vx -= c.nx * vn * 1.4; kart.vy -= c.ny * vn * 1.4; }
    kart.vx *= 0.86; kart.vy *= 0.86;
    if (kart.bumpCool <= 0) { state.events.push({ type: 'wall', kart }); kart.bumpCool = 0.4; }
  }

  // lap bookkeeping (total counts from just behind the start line)
  const lapNow = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(kart.total / L) + 1));
  if (state.phase === 'race' && lapNow > kart.lap && !kart.finished) {
    const lapTime = state.raceTime - kart.lapStart;
    kart.lastLap = lapTime;
    if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    kart.lapStart = state.raceTime;
    if (kart.isPlayer) {
      banner(state, lapNow === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${lapNow}`,
        `last lap ${formatTime(lapTime)}`, 2.0);
      state.events.push({ type: 'lap', kart });
    }
  }
  kart.lap = lapNow;
  if (!kart.finished && before < TOTAL_LAPS * L && kart.total >= TOTAL_LAPS * L && state.phase === 'race') {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    const lapTime = state.raceTime - kart.lapStart;
    kart.lastLap = lapTime;
    if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
    updateRanks(state);
    state.events.push({ type: 'finish', kart });
    if (kart.isPlayer) {
      banner(state, 'FINISH!', `you take ${ordinal(kart.rank)} place`, 3.2);
      confetti(state, kart.x, kart.y - 30, 170);
      state.finishDelay = 1.6;
    }
  }
}

export function formatTime(t) {
  if (!t && t !== 0) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// ------------------------------------------------------------------ step --
export function step(state, dt, input = {}) {
  state.time += dt;
  if (state.banner) { state.banner.ttl -= dt; if (state.banner.ttl <= 0) state.banner = null; }
  for (const p of state.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += (p.gravity || 0) * dt; p.rot += dt * 7;
    if (p.shape === 'rect') { p.vx *= Math.exp(-1.4 * dt); p.vy = Math.min(p.vy, 190); }
  }
  state.particles = state.particles.filter((p) => p.life > 0);

  if (state.phase === 'title') return;
  if (state.phase === 'countdown') {
    const before = Math.ceil(state.countT - 0.6);
    state.countT -= dt;
    const after = Math.ceil(state.countT - 0.6);
    if (after !== before && after >= 0) state.events.push({ type: 'count', n: after });
    // revving puffs while the grid waits
    for (const k of state.karts) {
      if (state.rng() < 0.25) {
        state.particles.push({
          x: k.x - Math.cos(k.angle) * 34, y: k.y - Math.sin(k.angle) * 34,
          vx: -Math.cos(k.angle) * 90 + (state.rng() - 0.5) * 40,
          vy: -Math.sin(k.angle) * 90 + (state.rng() - 0.5) * 40,
          life: 0.5, maxLife: 0.5, color: '#aab2e8', size: 7, gravity: 0, shape: 'dot', rot: 0,
        });
      }
    }
    if (state.countT <= 0.6) {
      state.phase = 'race';
      state.goFlash = 0.9;
      for (const k of state.karts) k.lapStart = 0;
      if (input.up) { player(state).boostT = 0.85; banner(state, 'ROCKET START!', '', 1.2); }
      else banner(state, 'GO!', '', 0.9);
      state.events.push({ type: 'go' });
    }
    return;
  }

  // race / finish: everyone keeps driving
  state.raceTime += dt;
  if (state.goFlash > 0) state.goFlash -= dt;
  if (state.finishDelay > 0) {
    state.finishDelay -= dt;
    if (state.finishDelay <= 0 && player(state).finished) state.phase = 'finish';
  }

  for (const kart of state.karts) {
    kart.bumpCool -= dt;
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      if (kart.roulette <= 0) {
        kart.item = rollItem(state, kart);
        kart.itemWait = 0.8 + state.rng() * 2.6;
        if (kart.isPlayer) {
          banner(state, ITEMS[kart.item].name.toUpperCase(), ITEMS[kart.item].blurb, 1.5);
          state.events.push({ type: 'itemReady', kart });
        }
      }
    }
    let inp;
    if (kart.isPlayer && !input.autopilot && !kart.finished) {
      inp = {
        up: !!input.up, down: !!input.down,
        steer: (input.right ? 1 : 0) - (input.left ? 1 : 0) + (input.mouseSteer || 0),
        drift: !!input.drift,
      };
      inp.steer = Math.max(-1, Math.min(1, inp.steer));
      if (input.useItem) useItem(state, kart);
    } else {
      inp = aiInput(state, kart, dt);
    }
    driveKart(state, kart, inp, dt);
    trackKart(state, kart);
  }

  // kart-vs-kart bumps
  for (let i = 0; i < state.karts.length; i++) {
    for (let j = i + 1; j < state.karts.length; j++) {
      const a = state.karts[i], b = state.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > 0.01 && d2 < 46 * 46) {
        const d = Math.sqrt(d2), push = (46 - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const closing = rvx * ux + rvy * uy;
        if (closing < 0) {
          a.vx += ux * closing * 0.42; a.vy += uy * closing * 0.42;
          b.vx -= ux * closing * 0.42; b.vy -= uy * closing * 0.42;
          if ((a.isPlayer || b.isPlayer) && a.bumpCool <= 0) {
            state.events.push({ type: 'bump', kart: a.isPlayer ? a : b });
            a.bumpCool = b.bumpCool = 0.35;
          }
        }
      }
    }
  }

  // item boxes + boost pads
  for (const box of state.boxes) {
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of state.karts) {
      if (!kart.item && kart.roulette <= 0 && !kart.finished
        && (kart.x - box.x) ** 2 + (kart.y - box.y) ** 2 < 42 * 42) {
        box.active = false; box.respawn = 6;
        kart.roulette = 0.9;
        burst(state, box.x, box.y, 14, ['#ffe66d', '#ff6b81', '#ffffff'], 170, 0.55, 5);
        state.events.push({ type: 'pickup', kart });
        break;
      }
    }
  }
  for (const pad of state.pads) {
    for (const kart of state.karts) {
      if ((kart.x - pad.x) ** 2 + (kart.y - pad.y) ** 2 < 52 * 52 && kart.boostT < 0.55) {
        kart.boostT = 0.95;
        state.events.push({ type: 'pad', kart });
      }
    }
  }

  // pearl slicks
  for (const slick of state.slicks) {
    slick.age += dt;
    for (const kart of state.karts) {
      if ((slick.owner !== kart.id || slick.age > 1.2)
        && (kart.x - slick.x) ** 2 + (kart.y - slick.y) ** 2 < 34 * 34) {
        spinOut(state, kart, 'pearl');
        slick.age = 999;
      }
    }
  }
  state.slicks = state.slicks.filter((s) => s.age < 26);

  // homing firecrackers
  for (const rocket of state.rockets) {
    rocket.life -= dt;
    const owner = state.karts[rocket.owner];
    let target = null, bestGap = 1500;
    for (const kart of state.karts) {
      if (kart.id === rocket.owner || kart.finished) continue;
      const gap = kart.total - owner.total;
      if (gap > -60 && gap < bestGap) { bestGap = gap; target = kart; }
    }
    if (target) {
      const want = Math.atan2(target.y - rocket.y, target.x - rocket.x);
      let diff = want - rocket.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      rocket.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
    }
    rocket.speed = Math.min(820, rocket.speed + 420 * dt);
    rocket.x += Math.cos(rocket.angle) * rocket.speed * dt;
    rocket.y += Math.sin(rocket.angle) * rocket.speed * dt;
    state.particles.push({
      x: rocket.x, y: rocket.y, vx: (state.rng() - 0.5) * 60, vy: (state.rng() - 0.5) * 60,
      life: 0.4, maxLife: 0.4, color: state.rng() < 0.6 ? '#ffe66d' : '#ff7f50',
      size: 5, gravity: 0, shape: 'dot', rot: 0,
    });
    for (const kart of state.karts) {
      if (kart.id !== rocket.owner
        && (kart.x - rocket.x) ** 2 + (kart.y - rocket.y) ** 2 < 38 * 38) {
        spinOut(state, kart, 'firecracker');
        burst(state, rocket.x, rocket.y, 26, ['#ff4757', '#ffe66d', '#ffffff'], 280, 0.7, 6);
        rocket.life = 0;
        break;
      }
    }
  }
  state.rockets = state.rockets.filter((r) => r.life > 0);

  updateRanks(state);
}
