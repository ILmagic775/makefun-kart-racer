// Neon Night Market Grand Prix — all drawing. One draw(ctx, state, now)
// renders the whole 1280x720 frame: lantern-lit market, track, karts,
// items, particles and the full race HUD. The browser and the Node
// screenshot tool run this exact code.

import { TRACK, START_S, ROAD_HALF, TOTAL_LAPS, ITEMS, pointAt, player, ordinal, formatTime } from './world.js';

export const W = 1280, H = 720;
export const UI = {
  startBtn: { x: W / 2 - 170, y: 512, w: 340, h: 68 },
  againBtn: { x: W / 2 + 20, y: 596, w: 300, h: 58 },
};
const FONT = "'Arial Black', Arial, sans-serif";
const LANTERN_COLORS = ['#ff6b81', '#ffa502', '#ffe66d', '#2ed573', '#48dbfb', '#f368e0'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(13,16,42,${alpha})`;
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,109,0.55)';
  ctx.lineWidth = 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 900) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function glowDot(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
  g.addColorStop(0, color);
  g.addColorStop(0.35, color + 'aa');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff8e1';
  ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 6.283); ctx.fill();
}

// ------------------------------------------------------------------ world -
function drawGround(ctx, view) {
  ctx.fillStyle = '#171c40';
  ctx.fillRect(view.x, view.y, view.w, view.h);
  // plaza paving
  ctx.strokeStyle = 'rgba(120,130,220,0.13)';
  ctx.lineWidth = 2;
  const step = 130;
  ctx.beginPath();
  for (let x = Math.floor(view.x / step) * step; x < view.x + view.w; x += step) {
    ctx.moveTo(x, view.y); ctx.lineTo(x, view.y + view.h);
  }
  for (let y = Math.floor(view.y / step) * step; y < view.y + view.h; y += step) {
    ctx.moveTo(view.x, y); ctx.lineTo(view.x + view.w, y);
  }
  ctx.stroke();
  // park blobs + a pond inside the loop
  const blobs = [
    [900, 560, 420, 210, '#1d2b52'], [430, 470, 190, 130, '#1c3050'],
    [1560, 560, 260, 150, '#1d2b52'], [880, 560, 230, 105, '#14405e'],
    [1180, 640, 150, 80, '#1c3050'], [640, 380, 170, 95, '#1d2b52'],
  ];
  for (const [x, y, rx, ry, c] of blobs) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0.2, 0, 6.283); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(72,219,251,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(880, 560, 230, 105, 0.2, 0, 6.283); ctx.stroke();
  // scattered festival dots (deterministic hash pattern)
  for (let gx = Math.floor(view.x / 97); gx < (view.x + view.w) / 97; gx++) {
    for (let gy = Math.floor(view.y / 97); gy < (view.y + view.h) / 97; gy++) {
      const hsh = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
      const frac = hsh - Math.floor(hsh);
      if (frac < 0.55) continue;
      const x = gx * 97 + frac * 70, y = gy * 97 + ((frac * 13) % 1) * 70;
      ctx.fillStyle = LANTERN_COLORS[Math.floor(frac * 40) % 6] + '55';
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 6.283); ctx.fill();
    }
  }
}

function trackPath(ctx, lateral = 0) {
  const sm = TRACK.samples;
  ctx.beginPath();
  for (let i = 0; i < sm.length; i += 3) {
    const s = sm[i];
    const x = s.x + s.nx * lateral, y = s.y + s.ny * lateral;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawTrack(ctx, state, now) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // sidewalk apron
  trackPath(ctx);
  ctx.strokeStyle = '#232a5c'; ctx.lineWidth = ROAD_HALF * 2 + 64; ctx.stroke();
  // red/white kerbs
  trackPath(ctx);
  ctx.strokeStyle = '#f1f2f6'; ctx.lineWidth = ROAD_HALF * 2 + 26; ctx.stroke();
  ctx.setLineDash([52, 52]);
  trackPath(ctx);
  ctx.strokeStyle = '#e84118'; ctx.lineWidth = ROAD_HALF * 2 + 26; ctx.stroke();
  ctx.setLineDash([]);
  // asphalt
  trackPath(ctx);
  ctx.strokeStyle = '#3a4170'; ctx.lineWidth = ROAD_HALF * 2; ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(96,110,190,0.35)'; ctx.lineWidth = ROAD_HALF * 2 - 44; ctx.stroke();
  // edge lines
  for (const lat of [-(ROAD_HALF - 10), ROAD_HALF - 10]) {
    trackPath(ctx, lat);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5; ctx.stroke();
  }
  // centre dashes
  ctx.setLineDash([38, 46]);
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(255,230,109,0.55)'; ctx.lineWidth = 7; ctx.stroke();
  ctx.setLineDash([]);

  // start/finish checkerboard + grid slots
  const sp = pointAt(START_S, 0);
  ctx.save();
  ctx.translate(sp.x, sp.y); ctx.rotate(sp.angle);
  const cols = 12, cw = (ROAD_HALF * 2) / cols;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14172e' : '#ffffff';
      ctx.fillRect(-19 + r * 19, -ROAD_HALF + c * cw, 19, cw);
    }
  }
  ctx.restore();
  for (let slot = 0; slot < 8; slot++) {
    const back = 95 + ((slot / 2) | 0) * 86, lat = slot % 2 ? 50 : -50;
    const p = pointAt(START_S - back, lat);
    ctx.save();
    ctx.translate(p.x, p.y); ctx.rotate(p.angle);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4;
    ctx.strokeRect(-34, -30, 68, 60);
    ctx.restore();
  }

  // boost pads: glowing chevrons
  for (const pad of state.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.65 + 0.35 * Math.sin(now * 6 + pad.x * 0.01);
    ctx.fillStyle = `rgba(0,210,255,${0.24 * pulse})`;
    rr(ctx, -46, -44, 92, 88, 12); ctx.fill();
    ctx.strokeStyle = `rgba(72,219,251,${pulse})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const ox of [-26, 2, 30]) {
      ctx.beginPath();
      ctx.moveTo(ox - 12, -26); ctx.lineTo(ox + 12, 0); ctx.lineTo(ox - 12, 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawGantry(ctx, sp);
}

function drawGantry(ctx, sp) {
  ctx.save();
  ctx.translate(sp.x, sp.y); ctx.rotate(sp.angle);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#2f3542';
    ctx.fillRect(-8, side * (ROAD_HALF + 34) - 8, 16, 16);
    glowDot(ctx, 0, side * (ROAD_HALF + 34), 13, '#ffe66d');
  }
  const grad = ctx.createLinearGradient(0, -ROAD_HALF - 30, 0, ROAD_HALF + 30);
  grad.addColorStop(0, '#ff4757'); grad.addColorStop(0.5, '#e84118'); grad.addColorStop(1, '#ff6b81');
  ctx.fillStyle = grad;
  rr(ctx, -30, -ROAD_HALF - 30, 60, (ROAD_HALF + 30) * 2, 12); ctx.fill();
  ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 4;
  rr(ctx, -30, -ROAD_HALF - 30, 60, (ROAD_HALF + 30) * 2, 12); ctx.stroke();
  ctx.save();
  ctx.rotate(Math.PI / 2);
  text(ctx, 'NEON NIGHT MARKET GP', 0, 1, 30, '#ffffff', 'center');
  ctx.restore();
  for (let i = -4; i <= 4; i++) {
    glowDot(ctx, -30, i * 52, 7, LANTERN_COLORS[((i % 6) + 6) % 6]);
    glowDot(ctx, 30, i * 52, 7, LANTERN_COLORS[(((i + 3) % 6) + 6) % 6]);
  }
  ctx.restore();
}

function drawStall(ctx, stall) {
  ctx.save();
  ctx.translate(stall.x, stall.y); ctx.rotate(stall.angle);
  const w = stall.w, h = 92;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, -w / 2 + 7, -h / 2 + 10, w, h, 10); ctx.fill();
  // counter + goods
  ctx.fillStyle = '#5b3a29';
  rr(ctx, -w / 2, -h / 2 + 26, w, h - 26, 8); ctx.fill();
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = LANTERN_COLORS[i % 6];
    ctx.beginPath();
    ctx.arc(-w / 2 + 18 + i * ((w - 36) / 6), 12 + (i % 2) * 22, 9, 0, 6.283);
    ctx.fill();
  }
  // striped awning
  ctx.save();
  rr(ctx, -w / 2 - 8, -h / 2 - 8, w + 16, 52, 10); ctx.clip();
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : stall.color;
    ctx.fillRect(-w / 2 - 8 + i * ((w + 16) / 9), -h / 2 - 8, (w + 16) / 9 + 1, 52);
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 3;
  rr(ctx, -w / 2 - 8, -h / 2 - 8, w + 16, 52, 10); ctx.stroke();
  // neon sign
  ctx.fillStyle = '#14172e';
  rr(ctx, -w / 2 + 6, -h / 2 + 46, w - 12, 26, 7); ctx.fill();
  text(ctx, stall.word, 0, -h / 2 + 60, 19, '#ffe66d', 'center');
  glowDot(ctx, -w / 2 - 4, -h / 2 + 30, 8, '#ff6b81');
  glowDot(ctx, w / 2 + 4, -h / 2 + 30, 8, '#48dbfb');
  ctx.restore();
}

function drawScenery(ctx, state, view, now) {
  for (const stall of state.scenery.stalls) {
    if (stall.x < view.x - 220 || stall.x > view.x + view.w + 220
      || stall.y < view.y - 220 || stall.y > view.y + view.h + 220) continue;
    drawStall(ctx, stall);
  }
  // lantern strings arcing over the road
  for (const str of state.scenery.strings) {
    const mx = (str.ax + str.bx) / 2, my = (str.ay + str.by) / 2;
    if (mx < view.x - 320 || mx > view.x + view.w + 320 || my < view.y - 320 || my > view.y + view.h + 320) continue;
    ctx.strokeStyle = 'rgba(20,22,46,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(str.ax, str.ay);
    ctx.quadraticCurveTo(mx, my + 26, str.bx, str.by);
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const t = i / 10, u = 1 - t;
      const x = u * u * str.ax + 2 * u * t * mx + t * t * str.bx;
      const y = u * u * str.ay + 2 * u * t * (my + 26) + t * t * str.by;
      const sway = Math.sin(now * 2 + str.seed + i) * 2;
      glowDot(ctx, x, y + 9 + sway, 8.5, LANTERN_COLORS[i % 6]);
    }
    for (const [px, py] of [[str.ax, str.ay], [str.bx, str.by]]) {
      ctx.fillStyle = '#2f3542';
      ctx.beginPath(); ctx.arc(px, py, 9, 0, 6.283); ctx.fill();
    }
  }
  // roadside lantern poles
  for (const l of state.scenery.lanterns) {
    if (l.x < view.x - 90 || l.x > view.x + view.w + 90 || l.y < view.y - 90 || l.y > view.y + view.h + 90) continue;
    ctx.fillStyle = '#23263f';
    ctx.beginPath(); ctx.arc(l.x, l.y, 6, 0, 6.283); ctx.fill();
    glowDot(ctx, l.x, l.y, 10, LANTERN_COLORS[Math.floor(l.hue * 6) % 6]);
  }
}

function drawItemBox(ctx, box, now) {
  if (!box.active) return;
  const bob = Math.sin(now * 3.4 + box.phase) * 5;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(now * 2.2 + box.phase) * 0.16);
  glowDot(ctx, 0, 0, 26, '#ff9f43');
  const g = ctx.createLinearGradient(-24, -24, 24, 24);
  g.addColorStop(0, '#ff6b81'); g.addColorStop(0.55, '#ffa502'); g.addColorStop(1, '#ffe66d');
  ctx.fillStyle = g;
  rr(ctx, -25, -25, 50, 50, 12); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
  rr(ctx, -25, -25, 50, 50, 12); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-25, 0); ctx.lineTo(25, 0); ctx.stroke();
  text(ctx, '?', 0, 2, 36, '#ffffff', 'center');
  ctx.restore();
  // ground ring so it reads as pick-up-able
  ctx.strokeStyle = 'rgba(255,230,109,0.8)'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(box.x, box.y + 30, 30 + Math.sin(now * 4 + box.phase) * 4, 11, 0, 0, 6.283);
  ctx.stroke();
}

function drawSlick(ctx, slick) {
  ctx.save();
  ctx.translate(slick.x, slick.y);
  ctx.fillStyle = 'rgba(20,10,40,0.4)';
  ctx.beginPath(); ctx.ellipse(2, 5, 30, 19, 0.4, 0, 6.283); ctx.fill();
  const pearls = [[-15, 4, 12], [2, -8, 14], [16, 6, 11], [-2, 10, 10], [12, -12, 8]];
  for (const [x, y, r] of pearls) {
    const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, 1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#f8c8e8'); g.addColorStop(1, '#b983d6');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
  }
  ctx.restore();
}

function drawRocket(ctx, rocket) {
  ctx.save();
  ctx.translate(rocket.x, rocket.y); ctx.rotate(rocket.angle);
  glowDot(ctx, -16, 0, 13, '#ffa502');
  ctx.fillStyle = '#e84118';
  rr(ctx, -20, -9, 42, 18, 8); ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath(); ctx.moveTo(22, -9); ctx.lineTo(36, 0); ctx.lineTo(22, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-14, -9, 6, 18); ctx.fillRect(2, -9, 6, 18);
  ctx.restore();
}

// ------------------------------------------------------------------ karts -
function drawKart(ctx, kart, now) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // shadow
  ctx.fillStyle = 'rgba(5,6,20,0.42)';
  ctx.beginPath(); ctx.ellipse(5, 9, 40, 25, kart.angle, 0, 6.283); ctx.fill();
  ctx.rotate(kart.angle);
  // boost flame cone
  if (kart.boostT > 0) {
    const fl = 46 + Math.sin(now * 42 + kart.id) * 13;
    const g = ctx.createLinearGradient(-30, 0, -30 - fl, 0);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, '#ffe66d');
    g.addColorStop(0.7, '#ff7f50'); g.addColorStop(1, 'rgba(255,71,87,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-30, -13); ctx.lineTo(-30 - fl, 0); ctx.lineTo(-30, 13);
    ctx.closePath(); ctx.fill();
  }
  // wheels
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer);
    ctx.fillStyle = '#191c2e';
    rr(ctx, -13, -8, 26, 16, 6); ctx.fill();
    ctx.fillStyle = '#dfe4ea';
    ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, 6.283); ctx.fill();
    ctx.restore();
  };
  wheel(24, -27, kart.steerVis * 0.45);
  wheel(24, 27, kart.steerVis * 0.45);
  wheel(-24, -28, 0);
  wheel(-24, 28, 0);
  // body: nose, side pods, main shell
  ctx.fillStyle = kart.color;
  rr(ctx, -36, -24, 74, 48, 17); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(30, -17); ctx.quadraticCurveTo(52, 0, 30, 17);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = kart.trim;
  rr(ctx, -8, -27, 34, 10, 5); ctx.fill();
  rr(ctx, -8, 17, 34, 10, 5); ctx.fill();
  rr(ctx, 8, -7, 34, 14, 7); ctx.fill();           // racing stripe to the nose
  // spoiler
  ctx.fillStyle = '#23263f';
  rr(ctx, -44, -29, 11, 58, 5); ctx.fill();
  ctx.fillStyle = kart.trim;
  rr(ctx, -44, -29, 11, 12, 5); ctx.fill();
  rr(ctx, -44, 17, 11, 12, 5); ctx.fill();
  // seat + driver
  ctx.fillStyle = '#2f3542';
  rr(ctx, -24, -16, 30, 32, 10); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(-4, -13, 8, 0, 6.283); ctx.fill();
  ctx.beginPath(); ctx.arc(-4, 13, 8, 0, 6.283); ctx.fill();
  const hg = ctx.createRadialGradient(-11, -6, 2, -7, 0, 17);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.45, kart.helmet); hg.addColorStop(1, kart.helmet);
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(-7, 0, 16, 0, 6.283); ctx.fill();
  ctx.fillStyle = kart.color;                       // helmet stripe
  ctx.save();
  ctx.beginPath(); ctx.arc(-7, 0, 16, 0, 6.283); ctx.clip();
  ctx.fillRect(-23, -4.5, 32, 9);
  ctx.restore();
  ctx.fillStyle = '#1b1e33';                        // visor
  rr(ctx, 2, -10, 9, 20, 4); ctx.fill();
  // number roundel
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(24, 0, 11, 0, 6.283); ctx.fill();
  text(ctx, String(kart.id + 1), 24, 1, 16, '#23263f', 'center');
  // headlight beams at night
  ctx.fillStyle = 'rgba(255,240,180,0.16)';
  ctx.beginPath();
  ctx.moveTo(44, -13); ctx.lineTo(118, -34); ctx.lineTo(118, 34); ctx.lineTo(44, 13);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // name tag + player marker
  const bob = kart.isPlayer ? Math.sin(now * 5) * 4 : 0;
  ctx.font = `900 15px ${FONT}`;
  const label = kart.isPlayer ? 'YOU' : kart.name;
  const tw = ctx.measureText(label).width + 18;
  ctx.fillStyle = kart.isPlayer ? '#ff4757' : 'rgba(13,16,42,0.78)';
  rr(ctx, kart.x - tw / 2, kart.y - 72 + bob, tw, 24, 12); ctx.fill();
  ctx.strokeStyle = kart.color; ctx.lineWidth = 2.5;
  rr(ctx, kart.x - tw / 2, kart.y - 72 + bob, tw, 24, 12); ctx.stroke();
  text(ctx, label, kart.x, kart.y - 59 + bob, 15, '#ffffff', 'center');
  if (kart.isPlayer) {
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.moveTo(kart.x - 10, kart.y - 46 + bob);
    ctx.lineTo(kart.x + 10, kart.y - 46 + bob);
    ctx.lineTo(kart.x, kart.y - 34 + bob);
    ctx.closePath(); ctx.fill();
  }
  if (kart.spinT > 0) {
    for (let i = 0; i < 3; i++) {
      const a = now * 9 + i * 2.09;
      text(ctx, '★', kart.x + Math.cos(a) * 30, kart.y - 26 + Math.sin(a) * 9, 20, '#ffe66d', 'center');
    }
  }
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const a = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.shape === 'rect') {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.6), 0, 6.283); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// -------------------------------------------------------------------- HUD -
function drawItemIcon(ctx, item, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  if (item === 'chili') {
    ctx.rotate(0.6);
    ctx.fillStyle = '#e84118';
    ctx.beginPath();
    ctx.moveTo(-16, -12);
    ctx.quadraticCurveTo(20, -16, 18, 8);
    ctx.quadraticCurveTo(16, 26, -6, 24);
    ctx.quadraticCurveTo(8, 12, -2, 2);
    ctx.quadraticCurveTo(-12, -4, -16, -12);
    ctx.fill();
    ctx.strokeStyle = '#2ed573'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-15, -12); ctx.quadraticCurveTo(-22, -24, -12, -28); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(6, -4, 9, 4, 0.7, 0, 6.283); ctx.fill();
  } else if (item === 'pearl') {
    for (const [px, py, r] of [[-14, 8, 13], [4, -8, 16], [17, 10, 12]]) {
      const g = ctx.createRadialGradient(px - 4, py - 5, 1, px, py, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#f8c8e8'); g.addColorStop(1, '#b983d6');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 6.283); ctx.fill();
    }
  } else if (item === 'firecracker') {
    ctx.rotate(-0.5);
    ctx.fillStyle = '#e84118';
    rr(ctx, -24, -11, 48, 22, 9); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-16, -11, 7, 22); ctx.fillRect(4, -11, 7, 22);
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.moveTo(24, -11); ctx.lineTo(40, 0); ctx.lineTo(24, 11); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffa502'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-24, 0); ctx.quadraticCurveTo(-36, -8, -34, -18); ctx.stroke();
    glowDot(ctx, -34, -20, 6, '#ffe66d');
  }
  ctx.restore();
}

function drawMinimap(ctx, state) {
  const x = W - 252, y = 18, w = 234, h = 168;
  panel(ctx, x, y, w, h, 0.66);
  const b = TRACK.bounds;
  const sx = (w - 30) / (b.maxX - b.minX), sy = (h - 30) / (b.maxY - b.minY);
  const sc = Math.min(sx, sy);
  const ox = x + w / 2 - ((b.minX + b.maxX) / 2) * sc;
  const oy = y + h / 2 - ((b.minY + b.maxY) / 2) * sc;
  ctx.beginPath();
  TRACK.samples.forEach((s, i) => {
    if (i % 4) return;
    const px = ox + s.x * sc, py = oy + s.y * sc;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = '#57608f'; ctx.lineWidth = 13; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#aab2e8'; ctx.lineWidth = 3; ctx.stroke();
  const sp = pointAt(START_S, 0);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ox + sp.x * sc - 3, oy + sp.y * sc - 8, 6, 16);
  for (const kart of state.karts) {
    ctx.fillStyle = kart.color;
    ctx.beginPath(); ctx.arc(ox + kart.x * sc, oy + kart.y * sc, kart.isPlayer ? 8 : 6, 0, 6.283); ctx.fill();
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5; ctx.stroke();
  }
  text(ctx, 'MAP', x + 14, y + 16, 14, '#ffe66d');
}

function drawHUD(ctx, state, now) {
  const you = player(state);
  // position + lap, top left
  panel(ctx, 18, 18, 216, 104);
  text(ctx, ordinal(you.rank), 36, 58, 54, '#ffe66d');
  text(ctx, '/ 8', 150, 66, 26, '#aab2e8');
  text(ctx, `LAP ${Math.min(you.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 36, 102, 24, '#ffffff');
  // live standings under it
  panel(ctx, 18, 134, 216, 8 * 27 + 16, 0.6);
  state.standings.forEach((kart, i) => {
    const y = 134 + 22 + i * 27;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,71,87,0.35)';
      rr(ctx, 26, y - 12, 200, 24, 7); ctx.fill();
    }
    text(ctx, String(i + 1), 40, y, 17, '#aab2e8', 'center');
    ctx.fillStyle = kart.color;
    rr(ctx, 56, y - 8, 20, 16, 5); ctx.fill();
    text(ctx, kart.name, 86, y, 17, '#ffffff');
    const tag = kart.finished ? formatTime(kart.finishTime) : `L${Math.min(kart.lap, TOTAL_LAPS)}`;
    text(ctx, tag, 222, y, 15, '#aab2e8', 'right');
  });
  // race clock, top centre
  panel(ctx, W / 2 - 150, 18, 300, 66);
  text(ctx, formatTime(state.raceTime), W / 2, 44, 34, '#ffffff', 'center');
  text(ctx, you.bestLap ? `BEST LAP ${formatTime(you.bestLap)}` : 'NEON NIGHT MARKET GP',
    W / 2, 70, 15, '#ffe66d', 'center');

  drawMinimap(ctx, state);

  // item slot, bottom left
  const ix = 18, iy = H - 138;
  panel(ctx, ix, iy, 252, 120);
  text(ctx, 'ITEM', ix + 16, iy + 22, 15, '#ffe66d');
  if (you.roulette > 0) {
    const spin = ['chili', 'pearl', 'firecracker'][Math.floor(now * 14) % 3];
    drawItemIcon(ctx, spin, ix + 62, iy + 72, 1.15);
    text(ctx, 'ROLLING…', ix + 112, iy + 72, 19, '#ffffff');
  } else if (you.item) {
    const pulse = 1 + Math.sin(now * 6) * 0.06;
    drawItemIcon(ctx, you.item, ix + 66, iy + 70, 1.15 * pulse);
    text(ctx, ITEMS[you.item].name.split(' ')[0].toUpperCase(), ix + 118, iy + 56, 18, '#ffffff');
    text(ctx, ITEMS[you.item].name.split(' ').slice(1).join(' ').toUpperCase(), ix + 118, iy + 80, 18, '#ffffff');
    text(ctx, 'E / RIGHT-CLICK', ix + 118, iy + 103, 13, '#aab2e8');
  } else {
    ctx.strokeStyle = 'rgba(170,178,232,0.5)'; ctx.lineWidth = 3; ctx.setLineDash([8, 8]);
    rr(ctx, ix + 28, iy + 42, 68, 62, 12); ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, '?', ix + 62, iy + 74, 34, 'rgba(170,178,232,0.7)', 'center');
    text(ctx, 'GRAB A', ix + 112, iy + 62, 18, '#aab2e8');
    text(ctx, 'LANTERN BOX', ix + 112, iy + 86, 18, '#aab2e8');
  }

  // speedometer, bottom right
  const cx = W - 128, cy = H - 96;
  panel(ctx, W - 252, H - 168, 234, 150, 0.66);
  const kmh = Math.round(Math.abs(you.speedF || 0) * 0.22);
  const frac = Math.min(1, kmh / 175);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(170,178,232,0.3)'; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.arc(cx, cy + 18, 74, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = you.boostT > 0 ? '#ff4757' : '#2ed573';
  ctx.beginPath(); ctx.arc(cx, cy + 18, 74, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
  text(ctx, String(kmh), cx, cy + 6, 52, '#ffffff', 'center');
  text(ctx, 'km/h', cx, cy + 42, 17, '#aab2e8', 'center');
  if (you.drifting) {
    const tier = you.driftCharge > 1.15 ? '#f368e0' : you.driftCharge > 0.55 ? '#ffa502' : '#48dbfb';
    text(ctx, 'DRIFT!', cx, cy - 66, 20, tier, 'center');
    ctx.fillStyle = 'rgba(170,178,232,0.3)';
    rr(ctx, cx - 62, cy - 52, 124, 10, 5); ctx.fill();
    ctx.fillStyle = tier;
    rr(ctx, cx - 62, cy - 52, 124 * Math.min(1, you.driftCharge / 1.4), 10, 5); ctx.fill();
  } else if (you.boostT > 0) {
    text(ctx, 'BOOST!', cx, cy - 66, 20, '#ff6b81', 'center');
  }

  // centre banner + warnings
  if (state.banner && state.phase !== 'countdown') {
    const b = state.banner;
    const scale = 1 + Math.max(0, b.ttl - (b.max - 0.22)) * 1.6;
    ctx.save();
    ctx.translate(W / 2, 182); ctx.scale(scale, scale);
    ctx.font = `900 50px ${FONT}`;
    let tw = ctx.measureText(b.text).width;
    if (b.sub) { ctx.font = `900 24px ${FONT}`; tw = Math.max(tw, ctx.measureText(b.sub).width); }
    panel(ctx, -tw / 2 - 34, -42, tw + 68, b.sub ? 108 : 84, 0.78);
    text(ctx, b.text, 0, b.sub ? -14 : 0, 50, '#ffe66d', 'center');
    if (b.sub) text(ctx, b.sub, 0, 30, 24, '#ffffff', 'center');
    ctx.restore();
  }
  if (you.wrongWay && state.phase === 'race') {
    const blink = Math.sin(now * 10) > 0;
    if (blink) text(ctx, '⚠ WRONG WAY! ⚠', W / 2, 300, 44, '#ff4757', 'center');
  }
  if (state.phase === 'countdown' || state.raceTime < 6) {
    text(ctx, 'WASD / ARROWS drive · SHIFT drift · E use item · hold mouse to steer',
      W / 2, H - 24, 17, 'rgba(255,255,255,0.85)', 'center');
  }
}

function drawCountdown(ctx, state) {
  const n = Math.ceil(state.countT - 0.6);
  const frac = (state.countT - 0.6) - Math.floor(state.countT - 0.6);
  ctx.save();
  ctx.translate(W / 2, 212);
  const scale = 1.22 - frac * 0.22;
  ctx.scale(scale, scale);
  ctx.globalAlpha = Math.min(1, frac * 3);
  ctx.fillStyle = 'rgba(13,16,42,0.72)';
  ctx.beginPath(); ctx.arc(0, 0, 74, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 6; ctx.stroke();
  text(ctx, String(Math.max(1, n)), 0, 4, 92, '#ffffff', 'center');
  ctx.restore();
  text(ctx, 'HOLD W FOR A ROCKET START!', W / 2, H - 58, 25, '#ffe66d', 'center');
}

function drawTitle(ctx, state, now) {
  ctx.fillStyle = 'rgba(8,10,30,0.55)';
  ctx.fillRect(0, 0, W, H);
  const title = (str, y, size, color) => {
    ctx.font = `900 ${size}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText(str, W / 2 + 5, y + 6);
    ctx.fillStyle = color;
    ctx.fillText(str, W / 2, y);
  };
  for (let i = 0; i < 11; i++) {
    glowDot(ctx, 140 + i * 100, 66 + Math.sin(now * 2.4 + i * 1.3) * 7, 12, LANTERN_COLORS[i % 6]);
  }
  title('NEON NIGHT MARKET', 158, 76, '#ff6b81');
  title('GRAND PRIX', 240, 96, '#ffe66d');
  text(ctx, '8 karts · 3 laps · lantern-box items · drift mini-turbos',
    W / 2, 318, 26, '#ffffff', 'center');
  panel(ctx, W / 2 - 360, 352, 720, 128, 0.78);
  const lines = [
    'WASD / arrow keys — drive        SHIFT / SPACE — drift (release for boost)',
    'E / right-click — use item        hold mouse — steer toward the cursor',
    'Grab lantern boxes: Chili Rocket · Pearl Slick · Homing Firecracker',
    'Hit the cyan chevron pads, mind the pearl slicks, cross first!',
  ];
  lines.forEach((line, i) => text(ctx, line, W / 2, 382 + i * 30, 20, i === 3 ? '#ffe66d' : '#dfe4ff', 'center', 700));
  const b = UI.startBtn;
  const pulse = 1 + Math.sin(now * 4) * 0.02;
  ctx.save();
  ctx.translate(W / 2, b.y + b.h / 2); ctx.scale(pulse, pulse); ctx.translate(-W / 2, -(b.y + b.h / 2));
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  g.addColorStop(0, '#ff6b81'); g.addColorStop(1, '#e84118');
  ctx.fillStyle = g;
  rr(ctx, b.x, b.y, b.w, b.h, 18); ctx.fill();
  ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 4;
  rr(ctx, b.x, b.y, b.w, b.h, 18); ctx.stroke();
  text(ctx, '🏁  START RACE', W / 2, b.y + b.h / 2 + 2, 36, '#ffffff', 'center');
  ctx.restore();
  text(ctx, 'or press ENTER', W / 2, b.y + b.h + 30, 18, '#aab2e8', 'center');
}

function drawFinish(ctx, state, now) {
  const you = player(state);
  ctx.fillStyle = 'rgba(8,10,30,0.42)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2 + 170;
  panel(ctx, cx - 320, 56, 640, 516, 0.9);
  text(ctx, you.rank === 1 ? '🏆 CHAMPION!' : `YOU FINISHED ${ordinal(you.rank).toUpperCase()}`,
    cx, 112, 50, you.rank === 1 ? '#ffe66d' : '#ffffff', 'center');
  text(ctx, `your time ${formatTime(you.finishTime)} · best lap ${formatTime(you.bestLap)}`,
    cx, 156, 23, '#aab2e8', 'center');
  state.standings.forEach((kart, i) => {
    const y = 206 + i * 42;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,71,87,0.4)';
      rr(ctx, cx - 292, y - 19, 584, 38, 10); ctx.fill();
    }
    text(ctx, ordinal(i + 1), cx - 244, y, 25, i === 0 ? '#ffe66d' : '#aab2e8', 'center');
    ctx.fillStyle = kart.color;
    rr(ctx, cx - 196, y - 13, 34, 26, 7); ctx.fill();
    text(ctx, String(kart.id + 1), cx - 179, y + 1, 17, '#ffffff', 'center');
    text(ctx, kart.name, cx - 144, y, 26, '#ffffff');
    const t = kart.finished ? formatTime(kart.finishTime)
      : `+${Math.max(0, (TOTAL_LAPS * TRACK.length - kart.total) / 430).toFixed(1)}s`;
    text(ctx, t, cx + 268, y, 24, '#dfe4ff', 'right');
    if (i === 0) text(ctx, '👑', cx + 128, y - 2, 26, '#ffe66d', 'center');
  });
  const b = UI.againBtn;
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  g.addColorStop(0, '#2ed573'); g.addColorStop(1, '#1a9e52');
  ctx.fillStyle = g;
  rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.stroke();
  text(ctx, '↻ RACE AGAIN (R)', b.x + b.w / 2, b.y + b.h / 2 + 2, 28, '#ffffff', 'center');
  void now;
}

// ------------------------------------------------------------------- main -
export function draw(ctx, state, now) {
  const you = player(state);
  // camera: title shows the whole market, countdown frames the grid,
  // racing follows the player with a look-ahead
  let targetZoom = 0.95, tx = you.x + you.vx * 0.32, ty = you.y + you.vy * 0.32;
  if (state.phase === 'title') {
    targetZoom = 0.375;
    tx = 880 + Math.sin(now * 0.11) * 90;
    ty = 565 + Math.cos(now * 0.09) * 45;
  } else if (state.phase === 'countdown') {
    targetZoom = 0.68;
    const p = pointAt(START_S - 190, 0);
    tx = p.x + 60; ty = p.y - 30;
  } else if (state.phase === 'finish') {
    targetZoom = 0.8;
    tx = you.x + 340; // keep the winner clear of the standings panel
    ty = you.y - 30;
  }
  if (state.snapCam) {
    state.cam = { x: tx, y: ty, zoom: targetZoom };
    state.snapCam = false;
  } else {
    const k = state.phase === 'title' ? 0.03 : 0.085;
    state.cam.x += (tx - state.cam.x) * k;
    state.cam.y += (ty - state.cam.y) * k;
    state.cam.zoom += (targetZoom - state.cam.zoom) * 0.05;
  }
  const { x: camX, y: camY, zoom } = state.cam;
  const view = { x: camX - W / 2 / zoom, y: camY - H / 2 / zoom, w: W / zoom, h: H / zoom };

  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#10163a'); sky.addColorStop(1, '#1b2150');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);
  drawGround(ctx, view);
  drawScenery(ctx, state, view, now);
  drawTrack(ctx, state, now);
  for (const slick of state.slicks) drawSlick(ctx, slick);
  for (const box of state.boxes) {
    if (box.x > view.x - 80 && box.x < view.x + view.w + 80
      && box.y > view.y - 80 && box.y < view.y + view.h + 80) drawItemBox(ctx, box, now);
  }
  for (const rocket of state.rockets) drawRocket(ctx, rocket);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, now);
  drawParticles(ctx, state);
  ctx.restore();

  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,5,18,0.42)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  if (state.phase === 'title') { drawTitle(ctx, state, now); return; }
  drawHUD(ctx, state, now);
  if (state.phase === 'countdown') drawCountdown(ctx, state);
  if (state.phase === 'finish') drawFinish(ctx, state, now);
  if (state.paused) {
    ctx.fillStyle = 'rgba(8,10,30,0.6)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', W / 2, H / 2 - 24, 64, '#ffffff', 'center');
    text(ctx, 'P to resume · R to restart · M sound on/off', W / 2, H / 2 + 34, 24, '#ffe66d', 'center');
  }
}
