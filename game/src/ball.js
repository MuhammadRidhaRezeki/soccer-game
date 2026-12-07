// Harbor Lights FC — the ball: where it is, how high it is, and what happens
// when a boot meets it. A shot rises (the ball gains height and its shadow
// stays on the grass), a pass travels flat and true, and a chip hangs.

import { BALL, PITCH } from './config.js';
import { clamp } from './util.js';

export function makeBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0, // height above the grass, in pixels
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,
    owner: null, // the player currently dribbling it, or null when loose
    lastTouch: null,
    noTrapFor: null, // the player who just kicked it may not trap it straight back
    noTrapFrames: 0,
    trail: [],
  };
}

export function placeBallAtCenter(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.lastTouch = null;
  ball.trail = [];
}

export function kickBall(ball, fromX, fromY, angle, speed, lift, kicker) {
  ball.owner = null;
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
  ball.lastTouch = kicker;
  ball.spin = (Math.random() - 0.5) * 6;
  // The kicker cannot trap their own kick for a third of a second: without
  // this the ball is re-trapped on the very next frame and never travels.
  ball.noTrapFor = kicker;
  ball.noTrapFrames = 20;
}

export function updateBall(ball, dt) {
  if (ball.owner) {
    // Dribbling: the ball sits just ahead of its carrier's feet.
    const carrier = ball.owner;
    const dir = Math.atan2(carrier.vy, carrier.vx);
    const moving = Math.hypot(carrier.vx, carrier.vy) > 20;
    const ahead = moving ? dir : carrier.facing > 0 ? 0 : Math.PI;
    ball.x = carrier.x + Math.cos(ahead) * BALL.dribblePush;
    ball.y = carrier.y + Math.sin(ahead) * BALL.dribblePush + 6;
    ball.z = 0;
    ball.vx = carrier.vx;
    ball.vy = carrier.vy;
    ball.vz = 0;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;
    if (ball.z > 0) {
      ball.vz -= BALL.gravity * dt;
      const drag = Math.exp(-BALL.airDrag * dt);
      ball.vx *= drag;
      ball.vy *= drag;
    } else {
      const drag = Math.exp(-BALL.groundFriction * dt);
      ball.vx *= drag;
      ball.vy *= drag;
    }
    if (ball.z < 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 90) ball.vz = -ball.vz * BALL.bounce;
      else ball.vz = 0;
    }
    if (Math.abs(ball.vx) < 4) ball.vx = 0;
    if (Math.abs(ball.vy) < 4) ball.vy = 0;
  }
  if (ball.noTrapFrames > 0) ball.noTrapFrames -= 1;
  // The trail is what makes the ball read at speed: a fading line of past spots.
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
}

export function drawBall(ctx, ball, time) {
  // Trail, oldest faintest.
  for (let i = 0; i < ball.trail.length; i++) {
    const spot = ball.trail[i];
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed < 260) break;
    ctx.globalAlpha = (i / ball.trail.length) * 0.25;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(spot.x, spot.y - spot.z, 3 + (i / ball.trail.length) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Shadow on the grass: it stays put while the ball rises, which sells the arc.
  const shadowScale = clamp(1 - ball.z / 260, 0.45, 1);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.32 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 4, BALL.radius * shadowScale, (BALL.radius * 0.55) * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // The ball itself: a white pentagon ball with a spin seam.
  const by = ball.y - ball.z;
  const r = BALL.radius + ball.z * 0.02;
  ctx.fillStyle = '#f8f6ef';
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#20242e';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const seam = time * 2 + ball.spin;
  ctx.fillStyle = '#20242e';
  ctx.beginPath();
  ctx.arc(ball.x + Math.cos(seam) * r * 0.45, by + Math.sin(seam) * r * 0.45, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - Math.cos(seam + 1.2) * r * 0.5, by - Math.sin(seam + 1.2) * r * 0.5, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
}
