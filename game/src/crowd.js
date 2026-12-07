// Harbor Lights FC — the crowd in the stands and the confetti that falls
// when the ball crosses the line. The crowd is a field of dots that jump and
// wave when their end scores; the noise comes from the SoundBoard.

import { CANVAS_W, CANVAS_H, CROWD, PITCH, TEAMS } from './config.js';
import { mulberry32 } from './util.js';

const CROWD_COLORS = ['#f2ead8', '#e8b64c', '#7fb3d5', '#d96a5f', '#9b8ec4', '#e8e2d0', '#5f9e6a'];

export class Crowd {
  constructor(seed = 7) {
    const rng = mulberry32(seed);
    this.fans = [];
    // Stands run along the top and bottom of the pitch, and behind each goal.
    for (let row = 0; row < CROWD.rows; row++) {
      for (let i = 0; i < CROWD.perRow; i++) {
        const t = i / (CROWD.perRow - 1);
        const topY = 14 + row * 11 + rng() * 4;
        const bottomY = CANVAS_H - 16 - row * 11 + rng() * 4;
        this.fans.push(this.makeFan(rng, 70 + t * (CANVAS_W - 140), topY, 'top'));
        this.fans.push(this.makeFan(rng, 70 + t * (CANVAS_W - 140), bottomY, 'bottom'));
      }
    }
    for (let row = 0; row < CROWD.rows; row++) {
      for (let i = 0; i < 26; i++) {
        const t = i / 25;
        const leftX = 12 + row * 11 + rng() * 4;
        const rightX = CANVAS_W - 14 - row * 11 + rng() * 4;
        this.fans.push(this.makeFan(rng, leftX, 120 + t * (CANVAS_H - 240), 'left'));
        this.fans.push(this.makeFan(rng, rightX, 120 + t * (CANVAS_H - 240), 'right'));
      }
    }
    this.cheerUntil = 0;
    this.cheerSide = 0; // +1: the right-hand goal just scored; -1: the left
    this.confetti = [];
  }

  makeFan(rng, x, y, stand) {
    return {
      x,
      y,
      stand,
      color: CROWD_COLORS[Math.floor(rng() * CROWD_COLORS.length)],
      phase: rng() * Math.PI * 2,
      speed: 0.6 + rng() * 1.4,
      size: 2.6 + rng() * 2.2,
    };
  }

  // Call when a goal is scored: side is the goal that was just hit (+1 right, -1 left).
  celebrate(now, side, scoringTeam) {
    this.cheerUntil = now + CROWD.cheerSeconds;
    this.cheerSide = side;
    const gx = side === 1 ? PITCH.x + PITCH.w : PITCH.x;
    const gy = PITCH.y + PITCH.h / 2;
    const colors = [scoringTeam.shirt, '#f4d35e', '#ffffff', scoringTeam.shirtDark];
    for (let i = 0; i < 140; i++) {
      this.confetti.push({
        x: gx + (Math.random() - 0.5) * 220,
        y: gy + (Math.random() - 0.5) * 120 - 40,
        vx: (Math.random() - 0.5) * 160,
        vy: 40 + Math.random() * 140,
        w: 4 + Math.random() * 5,
        h: 3 + Math.random() * 4,
        color: colors[i % colors.length],
        spin: (Math.random() - 0.5) * 8,
        angle: Math.random() * Math.PI,
        life: 2.2 + Math.random() * 1.2,
      });
    }
  }

  update(dt, now) {
    for (const piece of this.confetti) {
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.vy += 60 * dt;
      piece.angle += piece.spin * dt;
      piece.life -= dt;
    }
    this.confetti = this.confetti.filter((p) => p.life > 0 && p.y < CANVAS_H + 20);
    void now;
  }

  draw(ctx, now) {
    const cheering = now < this.cheerUntil;
    // Stand boards: dark bands framing the pitch.
    ctx.fillStyle = '#12291c';
    ctx.fillRect(0, 0, CANVAS_W, PITCH.y - 14);
    ctx.fillRect(0, PITCH.y + PITCH.h + 14, CANVAS_W, CANVAS_H - (PITCH.y + PITCH.h + 14));
    ctx.fillRect(0, PITCH.y - 14, PITCH.x - 14, PITCH.h + 28);
    ctx.fillRect(PITCH.x + PITCH.w + 14, PITCH.y - 14, CANVAS_W - (PITCH.x + PITCH.w + 14), PITCH.h + 28);

    for (const fan of this.fans) {
      let lift = 0;
      let wave = 0;
      if (cheering) {
        // Fans nearest the goal that just scored jump highest; the wave rolls outward.
        const dist = Math.hypot(fan.x - (this.cheerSide === 1 ? CANVAS_W : 0), fan.y - CANVAS_H / 2);
        const excitement = Math.max(0, 1 - dist / 900);
        lift = -Math.abs(Math.sin(now * 9 + fan.phase)) * (4 + excitement * 10);
        wave = Math.sin(now * 6 + fan.phase + dist * 0.01) * excitement * 3;
      } else {
        lift = Math.sin(now * fan.speed + fan.phase) * 0.8;
      }
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x + wave, fan.y + lift, fan.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const piece of this.confetti) {
      ctx.save();
      ctx.translate(piece.x, piece.y);
      ctx.rotate(piece.angle);
      ctx.globalAlpha = Math.min(1, piece.life);
      ctx.fillStyle = piece.color;
      ctx.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}
