// Harbor Lights FC — the pitch itself: mown stripes, chalk lines, boxes, spots,
// corner arcs and the two goals with their nets. Everything is drawn, nothing
// is an image, so the pitch looks the same offline as it does anywhere else.

import { PITCH } from './config.js';

const LINE = 'rgba(244, 248, 240, 0.92)';

export function drawPitch(ctx, time) {
  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;

  // Mown stripes, alternating light and dark green.
  const stripes = 11;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2a9e4f' : '#238c45';
    ctx.fillRect(x + (w / stripes) * i, y, w / stripes + 1, h);
  }

  // A faint sheen drifting across the grass so the surface feels alive.
  const sheen = ctx.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.06)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = LINE;
  ctx.fillStyle = LINE;
  ctx.lineWidth = 3;

  // Outer boundary.
  ctx.strokeRect(x, y, w, h);

  // Halfway line and centre circle, with a spot at the middle.
  ctx.beginPath();
  ctx.moveTo(cx, y);
  ctx.lineTo(cx, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, PITCH.centerRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();

  drawEnd(ctx, x, y, w, h, cy, 1); // left end (home defends it first half)
  drawEnd(ctx, x, y, w, h, cy, -1); // right end

  // Corner arcs.
  ctx.lineWidth = 3;
  for (const [cornerX, cornerY, start] of [
    [x, y, 0],
    [x + w, y, Math.PI / 2],
    [x + w, y + h, Math.PI],
    [x, y + h, -Math.PI / 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cornerX, cornerY, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }

  drawGoals(ctx, cy, time);
}

function drawEnd(ctx, x, y, w, h, cy, side) {
  // side +1 draws the left end, -1 the right end.
  const edge = side === 1 ? x : x + w;
  const dir = side === 1 ? 1 : -1;
  const box = PITCH.boxDepth;
  const boxHalf = PITCH.boxHalf;
  const six = PITCH.sixYardDepth;
  const sixHalf = PITCH.sixYardHalf;

  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(
    side === 1 ? edge : edge - box,
    cy - boxHalf,
    box,
    boxHalf * 2,
  );
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(
    side === 1 ? edge : edge - six,
    cy - sixHalf,
    six,
    sixHalf * 2,
  );
  ctx.stroke();

  // Penalty arc.
  const spotX = edge + dir * PITCH.spotOffset;
  ctx.beginPath();
  ctx.arc(spotX, cy, 62, side === 1 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, side === 1 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
  ctx.stroke();

  // Penalty spot.
  ctx.beginPath();
  ctx.arc(spotX, cy, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawGoals(ctx, cy, time) {
  const { x, y, w, h } = PITCH;
  const half = PITCH.goalHalf;
  const depth = PITCH.goalDepth;

  for (const side of [1, -1]) {
    const edge = side === 1 ? x : x + w;
    const outer = side === 1 ? edge - depth : edge;
    // Net: a pale mesh fading into the dark behind the goal.
    const net = ctx.createLinearGradient(outer, 0, edge, 0);
    net.addColorStop(0, 'rgba(240,244,238,0.16)');
    net.addColorStop(1, 'rgba(240,244,238,0.42)');
    ctx.fillStyle = net;
    ctx.fillRect(Math.min(outer, edge), cy - half, depth, half * 2);
    // Net mesh lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const gy = cy - half + (half * 2 * i) / 5;
      ctx.beginPath();
      ctx.moveTo(Math.min(outer, edge), gy);
      ctx.lineTo(Math.max(outer, edge), gy);
      ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      const gx = Math.min(outer, edge) + (depth * i) / 3;
      ctx.beginPath();
      ctx.moveTo(gx, cy - half);
      ctx.lineTo(gx, cy + half);
      ctx.stroke();
    }
    // Posts and crossbar: white, with a soft shadow.
    ctx.strokeStyle = '#f8faf6';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(edge, cy - half);
    ctx.lineTo(edge, cy + half);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Math.min(outer, edge), cy - half);
    ctx.lineTo(edge, cy - half);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(Math.min(outer, edge), cy + half);
    ctx.lineTo(edge, cy + half);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  void time;
}
