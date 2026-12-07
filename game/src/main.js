// Harbor Lights FC — bootstrap and game loop. Wires the match, the crowd,
// the sounds and the input together, runs the frame, and stages the scenes
// the screenshots are taken from (?shot=start|play|goal|end&seed=N).

import { CANVAS_W, CANVAS_H, PITCH, TEAMS } from './config.js';
import { mulberry32 } from './util.js';
import { SoundBoard } from './audio.js';
import { Crowd } from './crowd.js';
import { drawPitch } from './pitch.js';
import { makeSquads, placeForKickoff } from './players.js';
import { Match, PHASES } from './match.js';
import { Input } from './input.js';
import {
  drawBallLayer,
  drawFullTime,
  drawGoalBanner,
  drawHalfTime,
  drawHud,
  drawPlayers,
  drawTitle,
} from './render.js';

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
if (!ctx) {
  document.getElementById('fallback').style.display = 'flex';
  throw new Error('canvas 2d unavailable');
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7') || 7;

const sounds = new SoundBoard();
const crowd = new Crowd(seed);
const match = new Match(seed);
const players = makeSquads(seed);
match.attachPlayers(players);

const input = new Input(canvas, (action) => {
  sounds.unlock();
  if (action === 'mute') {
    const muted = sounds.toggleMute();
    match.lastEvent = muted ? 'Sound off' : 'Sound on';
    return;
  }
  if (action === 'confirm') {
    if (match.phase === PHASES.TITLE) {
      sounds.whistle(1);
      match.startMatch();
    }
    return;
  }
  if (action === 'restart') {
    if (match.phase === PHASES.FULL) match.startMatch();
  }
});

// Clicking the canvas starts the match from the title or full-time screens,
// and unlocks audio on the first gesture anywhere.
canvas.addEventListener('mousedown', () => {
  sounds.unlock();
  if (match.phase === PHASES.TITLE) {
    sounds.whistle(1);
    match.startMatch();
  } else if (match.phase === PHASES.FULL) {
    match.startMatch();
  }
});
window.addEventListener('keydown', () => sounds.unlock(), { once: true });

// --- screenshot scenes ------------------------------------------------
// Each scene sets the match up mid-flow so the screenshot shows the game at
// its best: formation at kickoff, a live attack, a goal celebration, and the
// full-time result. Nothing here edits the game; it only stages a moment.
function stageScene(kind) {
  const rng = mulberry32(seed * 31 + kind.length * 7);
  if (kind === 'start') {
    match.startMatch();
    match.phase = PHASES.KICKOFF;
    match.phaseTime = 0.2;
    return;
  }
  if (kind === 'play') {
    match.startMatch();
    match.clock = 84;
    match.score = { home: 1, away: 0 };
    match.phase = PHASES.PLAY;
    // A live attack, staged: the captain carries the ball through midfield,
    // a mate runs ahead of him, two Rovers close in, the keeper set.
    const cx = PITCH.x + PITCH.w * 0.52;
    const cy = PITCH.y + PITCH.h * 0.45;
    const byRole = (team, role) => players.find((p) => p.team === team && p.role === role);
    const byIndex = (team, index) => players.find((p) => p.team === team && p.index === index);
    const captain = byRole('home', 'striker');
    const runner = byRole('home', 'midfield');
    const leftBack = byIndex('home', 1);
    const rightBack = byIndex('home', 2);
    const homeKeeper = byRole('home', 'keeper');
    const awayKeeper = byRole('away', 'keeper');
    const presser = byRole('away', 'striker');
    const cover = byRole('away', 'midfield');
    const awayBack1 = byIndex('away', 1);
    const awayBack2 = byIndex('away', 2);
    for (const p of players) {
      p.hasBall = false;
      p.vx = 0;
      p.vy = 0;
    }
    captain.x = cx;
    captain.y = cy;
    captain.vx = 130;
    captain.vy = -20;
    match.ball.owner = captain;
    captain.hasBall = true;
    match.controlled = captain;
    runner.x = cx + 190;
    runner.y = cy - 130;
    runner.vx = 120;
    runner.vy = -40;
    leftBack.x = cx - 240;
    leftBack.y = cy + 150;
    rightBack.x = cx - 150;
    rightBack.y = cy - 190;
    homeKeeper.x = PITCH.x + 30;
    homeKeeper.y = PITCH.y + PITCH.h / 2 + 20;
    awayKeeper.x = PITCH.x + PITCH.w - 30;
    awayKeeper.y = PITCH.y + PITCH.h / 2 - 30;
    presser.x = cx + 90;
    presser.y = cy + 70;
    presser.vx = -120;
    cover.x = cx + 260;
    cover.y = cy + 90;
    awayBack1.x = cx + 380;
    awayBack1.y = cy - 150;
    awayBack2.x = cx + 360;
    awayBack2.y = cy + 160;
    match.lastEvent = 'Rafi Dale carries it forward — Sena Park runs ahead';
    return;
  }
  if (kind === 'goal') {
    match.startMatch();
    match.clock = 151;
    match.score = { home: 2, away: 1 };
    match.phase = PHASES.GOAL;
    match.phaseTime = 0.6;
    match.goalBanner = {
      text: 'GOAL!',
      sub: 'Rafi Dale — HARBOR LIGHTS 2 : 1',
      at: 0,
      until: 9999,
    };
    match.goalScorer = 'Rafi Dale';
    match.lastEvent = 'GOAL! Rafi Dale scores for HARBOR LIGHTS';
    const gx = PITCH.x + PITCH.w;
    const cy = PITCH.y + PITCH.h / 2;
    match.ball.x = gx - 12;
    match.ball.y = cy + 8;
    match.ball.z = 0;
    match.ball.owner = null;
    // The scorer wheels away; teammates run to celebrate.
    for (const p of players) {
      p.hasBall = false;
      if (p.team === 'home' && p.role === 'striker') {
        p.x = gx - 260;
        p.y = cy - 60;
        p.vx = -140;
      } else if (p.team === 'home') {
        p.x = gx - 320 - rng() * 120;
        p.y = cy + (rng() - 0.5) * 220;
      } else {
        p.x = PITCH.x + PITCH.w * (0.5 + rng() * 0.4);
        p.y = PITCH.y + PITCH.h * (0.15 + rng() * 0.7);
      }
    }
    crowd.celebrate(0, 1, TEAMS.home);
    crowd.cheerUntil = 9999; // keep the stands jumping for the screenshot
    sounds.cheer(0.1);
    return;
  }
  if (kind === 'end') {
    match.startMatch();
    match.clock = 180;
    match.score = { home: 2, away: 1 };
    match.goalScorer = 'Rafi Dale';
    match.endMatch(sounds);
  }
}

// Exposed for debugging and scripted play-tests only; the game never reads it.
window.__game = { match, players, crowd, sounds, input };

if (shot) stageScene(shot);

// --- the frame ---------------------------------------------------------
let last = performance.now();
let elapsed = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  elapsed += dt;
  const t = now / 1000;

  const snap = input.snapshot();
  match.update(dt, t, snap, sounds);
  if (match.crowdEvent) {
    crowd.celebrate(match.crowdEvent.now, match.crowdEvent.side, match.crowdEvent.team);
    match.crowdEvent = null;
  }
  crowd.update(dt, t);

  // Draw order: stands and crowd, pitch, ball, players, banners, HUD.
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  crowd.draw(ctx, t);
  drawPitch(ctx, t);
  drawBallLayer(ctx, match.ball, t);
  drawPlayers(ctx, players, match.controlled, t);
  drawGoalBanner(ctx, match, t);
  if (match.phase === PHASES.TITLE) drawTitle(ctx, t);
  if (match.phase === PHASES.HALF) drawHalfTime(ctx, match);
  if (match.phase === PHASES.FULL) drawFullTime(ctx, match);
  drawHud(ctx, match, match.controlled);

  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
