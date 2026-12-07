// Harbor Lights FC — the players: who they are, where they stand, how they
// move, and how the ones you do not control think. Stamina is a real resource
// here: sprinting wins a chase and loses the next one.

import { AI, BALL, PITCH, PLAYER, SQUADS, STAMINA, TEAMS } from './config.js';
import { clamp, distance, mulberry32 } from './util.js';

// Formation slots as fractions of the pitch, from each team's own goal.
// [goalkeeper, left back, right back, left mid, striker]
const FORMATION = [
  { fx: 0.06, fy: 0.5, role: 'keeper' },
  { fx: 0.28, fy: 0.22, role: 'defender' },
  { fx: 0.28, fy: 0.78, role: 'defender' },
  { fx: 0.52, fy: 0.35, role: 'midfield' },
  { fx: 0.62, fy: 0.62, role: 'striker' },
];

export function makePlayer(team, index, rng) {
  const slot = FORMATION[index];
  return {
    id: `${team.key}-${index}`,
    team: team.key,
    index,
    name: SQUADS[team.key][index],
    role: slot.role,
    home: slot,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    stamina: 55 + rng() * 45,
    sprinting: false,
    kickTimer: 0,
    decideTimer: rng() * AI.reaction,
    targetX: 0,
    targetY: 0,
    facing: team.attack,
    hasBall: false,
    runTarget: null,
  };
}

export function makeSquads(seed) {
  const rng = mulberry32(seed);
  const home = TEAMS.home;
  const away = TEAMS.away;
  const players = [];
  for (let i = 0; i < 5; i++) {
    players.push(makePlayer(home, i, rng));
    players.push(makePlayer(away, i, rng));
  }
  return players;
}

// Put every player on their formation spot for a kickoff. The team kicking
// off sends its striker and a midfielder to the centre circle.
export function placeForKickoff(players, kickingOff) {
  const { x, y, w, h } = PITCH;
  const cx = x + w / 2;
  const cy = y + h / 2;
  for (const p of players) {
    const team = TEAMS[p.team];
    const attack = team.attack;
    const fx = attack === 1 ? p.home.fx : 1 - p.home.fx;
    p.x = x + w * fx;
    p.y = y + h * p.home.fy;
    p.vx = 0;
    p.vy = 0;
    p.stamina = Math.max(p.stamina, 60);
    p.facing = attack;
    p.hasBall = false;
    p.runTarget = null;
  }
  if (kickingOff) {
    const kickers = players.filter((p) => p.team === kickingOff && p.role !== 'keeper');
    const striker = kickers.find((p) => p.role === 'striker') || kickers[0];
    const mid = kickers.find((p) => p.role === 'midfield') || kickers[1];
    striker.x = cx - 16;
    striker.y = cy + 6;
    mid.x = cx + 18;
    mid.y = cy - 8;
  }
}

export function tiredFactor(p) {
  return p.stamina < STAMINA.tiredBelow ? STAMINA.tiredSpeed : 1;
}

export function movePlayer(p, dt, inputX, inputY, wantSprint) {
  const speed = (wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed) * tiredFactor(p);
  p.sprinting = wantSprint && (inputX !== 0 || inputY !== 0) && p.stamina > 1;
  const mag = Math.hypot(inputX, inputY) || 1;
  const ax = (inputX / mag) * PLAYER.accel;
  const ay = (inputY / mag) * PLAYER.accel;
  p.vx += ax * dt;
  p.vy += ay * dt;
  const vmag = Math.hypot(p.vx, p.vy);
  if (vmag > speed) {
    p.vx = (p.vx / vmag) * speed;
    p.vy = (p.vy / vmag) * speed;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  // Players stay inside the pitch (keepers may step a little into the goal mouth).
  const margin = p.role === 'keeper' ? 26 : 0;
  p.x = clamp(p.x, PITCH.x - margin, PITCH.x + PITCH.w + margin);
  p.y = clamp(p.y, PITCH.y - 4, PITCH.y + PITCH.h + 4);
  if (Math.abs(p.vx) > 12 || Math.abs(p.vy) > 12) p.facing = p.vx >= 0 ? 1 : -1;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
  else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.recover * dt);
  if (p.kickTimer > 0) p.kickTimer -= dt;
}

// Where an off-ball player wants to be: their formation slot, shifted toward
// the ball, so the team keeps its shape instead of chasing as a crowd.
export function shapeTarget(p, ball, defendingGoalX) {
  const { x, y, w, h } = PITCH;
  const team = TEAMS[p.team];
  const fx = team.attack === 1 ? p.home.fx : 1 - p.home.fx;
  const baseX = x + w * fx;
  const baseY = y + h * p.home.fy;
  const pull = p.role === 'keeper' ? 0.06 : 0.28;
  const tx = baseX + (ball.x - baseX) * pull;
  const ty = baseY + (ball.y - baseY) * (p.role === 'keeper' ? 0.35 : pull);
  if (p.role === 'keeper') {
    // The keeper shuffles along the goal line, tracking the ball.
    const goalX = defendingGoalX;
    const clampedY = clamp(ball.y, y + h * 0.5 - 90, y + h * 0.5 + 90);
    return { x: goalX + (team.attack === 1 ? -26 : 26), y: clampedY };
  }
  return { x: clamp(tx, x + 10, x + w - 10), y: clamp(ty, y + 10, y + h - 10) };
}

// One AI decision tick for a player who does not have the ball.
export function thinkOffBall(p, dt, ball, carrier, goalXFor, goalXAgainst) {
  p.decideTimer -= dt;
  if (p.decideTimer > 0) return;
  p.decideTimer = AI.reaction;

  const isPressingSide = carrier && carrier.team !== p.team;
  const dBall = distance(p.x, p.y, ball.x, ball.y);
  if (p.role === 'keeper') {
    const dGoal = Math.abs(ball.x - goalXFor);
    if (dGoal < AI.keeperRush && ball.z < 30) {
      p.targetX = ball.x;
      p.targetY = ball.y;
    } else {
      const t = shapeTarget(p, ball, goalXFor);
      p.targetX = t.x;
      p.targetY = t.y;
    }
    return;
  }
  if (isPressingSide && dBall < AI.pressRadius) {
    // Press the carrier, but from the goal side so a beaten presser is not lost.
    const goalSide = Math.sign(goalXFor - ball.x) || 1;
    p.targetX = ball.x + goalSide * 14;
    p.targetY = ball.y;
    p.runTarget = null;
    return;
  }
  if (!carrier || carrier.team === p.team) {
    // Our team has it: make a run into space ahead of the ball.
    if (p.role === 'striker' || p.role === 'midfield') {
      const dir = TEAMS[p.team].attack;
      const ahead = ball.x + dir * (140 + (p.index % 2) * 60);
      p.runTarget = {
        x: clamp(ahead, PITCH.x + 30, PITCH.x + PITCH.w - 30),
        y: clamp(ball.y + (p.index % 2 === 0 ? -110 : 110), PITCH.y + 30, PITCH.y + PITCH.h - 30),
      };
      p.targetX = p.runTarget.x;
      p.targetY = p.runTarget.y;
      return;
    }
  }
  const t = shapeTarget(p, ball, goalXFor);
  p.targetX = t.x;
  p.targetY = t.y;
  p.runTarget = null;
}

// Steer an AI player toward its target with a simple seek.
export function steerAI(p, dt) {
  const dx = p.targetX - p.x;
  const dy = p.targetY - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) {
    movePlayer(p, dt, 0, 0, false);
    return;
  }
  const sprint = d > 130 && p.stamina > 30;
  movePlayer(p, dt, dx / d, dy / d, sprint);
}

// The closest player of a team to a point (used to pick the next controlled player).
export function nearestOf(players, team, x, y, exclude = null) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p === exclude || p.role === 'keeper') continue;
    const d = distance(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
