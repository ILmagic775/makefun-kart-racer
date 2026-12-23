// Neon Night Market Grand Prix — browser shell: canvas, keyboard + mouse
// input, synthesized sound, fixed-step loop. Game logic lives in world.js,
// drawing in render.js; this file only glues them to the page.

import { createState, resetRace, step, player } from './world.js';
import { draw, UI, W, H } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 7;
const state = createState(seed);
const shot = params.get('shot');
if (shot) stageShot(state, shot);

const input = { up: false, down: false, left: false, right: false, drift: false, useItem: false, mouseSteer: 0 };
const mouse = { x: W / 2, y: H / 2, down: false };

// ------------------------------------------------------------- sound ------
let audio = null;
function ensureAudio() {
  if (audio || state.muted) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);
    const engineOsc = ac.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ac.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 700;
    const engineGain = ac.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(master);
    engineOsc.start();
    audio = { ac, master, engineOsc, engineGain, engineFilter };
  } catch { audio = null; }
}
function beep(freq, dur = 0.14, type = 'square', vol = 0.16, slideTo = 0) {
  if (!audio || state.muted) return;
  const { ac, master } = audio;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  gain.gain.setValueAtTime(vol, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  osc.connect(gain).connect(master);
  osc.start(); osc.stop(ac.currentTime + dur + 0.02);
}
function jingle(notes, stepMs = 95, type = 'triangle') {
  notes.forEach((f, i) => setTimeout(() => beep(f, 0.22, type, 0.18), i * stepMs));
}
function playEvents() {
  for (const ev of state.events) {
    const mine = !ev.kart || ev.kart.isPlayer;
    switch (ev.type) {
      case 'count': beep(ev.n === 0 ? 880 : 440, 0.16); break;
      case 'go': beep(1180, 0.4, 'square', 0.2); break;
      case 'pickup': if (mine) jingle([660, 880, 1100], 60); break;
      case 'itemReady': jingle([880, 1320], 70); break;
      case 'boost': case 'driftBoost': case 'pad':
        if (mine) beep(300, 0.45, 'sawtooth', 0.13, 980); break;
      case 'launch': if (mine) beep(500, 0.4, 'square', 0.12, 1600); break;
      case 'spin': if (mine) beep(700, 0.6, 'square', 0.16, 140); break;
      case 'bump': case 'wall': if (mine) beep(110, 0.12, 'triangle', 0.22, 60); break;
      case 'lap': jingle([784, 1046], 90); break;
      case 'finish':
        if (mine) jingle([523, 659, 784, 1046, 784, 1046], 130);
        break;
      default: break;
    }
  }
  state.events.length = 0;
}
function updateEngine() {
  if (!audio) return;
  const you = player(state);
  const racing = state.phase === 'race' || state.phase === 'finish' || state.phase === 'countdown';
  const speed = Math.abs(you.speedF || 0);
  const rev = state.phase === 'countdown' && input.up ? 0.55 : 0;
  audio.engineOsc.frequency.value = 55 + speed * 0.24 + rev * 130 + (you.boostT > 0 ? 46 : 0);
  audio.engineFilter.frequency.value = 500 + speed * 1.6;
  audio.engineGain.gain.value = state.muted || !racing ? 0 : 0.028 + Math.min(0.05, speed * 0.00007) + rev * 0.03;
}

// ------------------------------------------------------------- input ------
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'drift',
};
function startRace() {
  ensureAudio();
  if (audio && audio.ac.state === 'suspended') audio.ac.resume();
  resetRace(state);
  state.snapCam = true;
  status.textContent = 'Race started. Three laps against seven rivals.';
}
addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) { input[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'KeyE' || e.code === 'Enter') {
    if (state.phase === 'title' || state.phase === 'finish') startRace();
    else input.useItem = true;
  }
  if (e.code === 'KeyR' && state.phase !== 'title') startRace();
  if (e.code === 'KeyP' && (state.phase === 'race' || state.phase === 'countdown')) state.paused = !state.paused;
  if (e.code === 'KeyM') {
    state.muted = !state.muted;
    if (!state.muted) ensureAudio();
    status.textContent = state.muted ? 'Sound off.' : 'Sound on.';
  }
});
addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
});

function toLogical(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * W,
    y: (e.clientY - rect.top) / rect.height * H,
  };
}
function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
canvas.addEventListener('pointermove', (e) => { Object.assign(mouse, toLogical(e)); });
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (audio && audio.ac.state === 'suspended') audio.ac.resume();
  Object.assign(mouse, toLogical(e));
  if (e.button === 2) { input.useItem = true; return; }
  if (state.phase === 'title' && inRect(mouse, UI.startBtn)) { startRace(); return; }
  if (state.phase === 'finish' && inRect(mouse, UI.againBtn)) { startRace(); return; }
  mouse.down = true;
});
addEventListener('pointerup', () => { mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function mouseSteer() {
  if (!mouse.down || state.phase !== 'race') return 0;
  const you = player(state);
  const sx = W / 2 + (you.x - state.cam.x) * state.cam.zoom;
  const sy = H / 2 + (you.y - state.cam.y) * state.cam.zoom;
  const want = Math.atan2(mouse.y - sy, mouse.x - sx);
  let diff = want - you.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return Math.max(-1, Math.min(1, diff * 2.2));
}

// -------------------------------------------------------------- loop ------
function resize() {
  const scale = Math.min(innerWidth / W, innerHeight / H);
  canvas.width = Math.round(W * scale * devicePixelRatio);
  canvas.height = Math.round(H * scale * devicePixelRatio);
  canvas.style.width = `${Math.round(W * scale)}px`;
  canvas.style.height = `${Math.round(H * scale)}px`;
}
addEventListener('resize', resize);
resize();

let last = performance.now();
let acc = 0;
const STEP = 1 / 60;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (!state.paused && !shot) {
    acc += dt;
    input.mouseSteer = mouseSteer();
    while (acc >= STEP) {
      step(state, STEP, input);
      input.useItem = false;
      acc -= STEP;
    }
    playEvents();
    updateEngine();
  }
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  draw(ctx, state, shot ? 12 : now);
}
requestAnimationFrame(frame);
