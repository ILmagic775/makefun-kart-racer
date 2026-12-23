// Render the three dossier screenshots in Node with @napi-rs/canvas, using
// the exact same draw(ctx, state, now) the browser runs.
// Usage: node tools/shots.mjs  (expects @napi-rs/canvas in the sibling
// 2026-12-22/tools node_modules, or set NAPI_CANVAS_PATH to its package dir.)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createState } from '../game/src/world.js';
import { stageShot } from '../game/src/shots.js';
import { draw } from '../game/src/render.js';

const here = dirname(fileURLToPath(import.meta.url));
const canvasPkg = process.env.NAPI_CANVAS_PATH
  ?? join(here, '..', '..', '..', '2026-12-22', 'tools', 'node_modules', '@napi-rs', 'canvas', 'index.js');
const { createCanvas } = await import(pathToFileURL(canvasPkg).href);

const SHOTS = [
  { name: '1-start.jpg', scene: 'start' },
  { name: '2-race.jpg', scene: 'race' },
  { name: '3-finish.jpg', scene: 'finish' },
];
mkdirSync(join(here, '..', 'screenshots'), { recursive: true });
for (const shot of SHOTS) {
  const state = stageShot(createState(7), shot.scene);
  const canvas = createCanvas(1280, 720);
  draw(canvas.getContext('2d'), state, 12);
  let quality = 84;
  let buf = await canvas.encode('jpeg', quality);
  while (buf.length > 250 * 1024 && quality > 40) {
    quality -= 7;
    buf = await canvas.encode('jpeg', quality);
  }
  writeFileSync(join(here, '..', 'screenshots', shot.name), buf);
  console.log(`${shot.name}: ${buf.length} bytes (jpeg q${quality})`);
}
