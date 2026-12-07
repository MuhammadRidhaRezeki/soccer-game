// Harbor Lights FC — the match: its phases, its clock, its score, and what
// happens when the ball crosses a line. A match can end: ninety seconds a
// half, a half-time breather, then full time and a result that stays put
// until the player asks for another game.

import { AI, BALL, HALF_SECONDS, MATCH_SECONDS, PITCH, PLAYER, STAMINA, TEAMS } from './config.js';
import { angleTo, clamp, distance, formatClock } from './util.js';
import { kickBall, makeBall, placeBallAtCenter, updateBall } from './ball.js';
import { nearestOf, placeForKickoff, shapeTarget, steerAI, thinkOffBall, tiredFactor } from './players.js';

export const PHASES = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  HALF: 'half',
  FULL: 'full',
};

export class Match {
  constructor(seed = 7) {
    this.seed = seed;
    this.phase = PHASES.TITLE;
    this.phaseTime = 0;
    this.clock = 0; // seconds of play elapsed
    this.score = { home: 0, away: 0 };
    this.ball = makeBall();
    this.players = [];
    this.controlled = null;
    this.kickingOff = 'home';
    this.goalBanner = null; // { text, sub, until }
    this.restart = null; // pending set-piece { x, y, team, label, at }
    this.lastEvent = 'Welcome to the Dockyard Derby';
    this.goalScorer = null;
    this.halfDone = false;
  }

  attachPlayers(players) {
    this.players = players;
    placeForKickoff(this.players, 'home');
    this.controlled = this.players.find((p) => p.team === 'home' && p.role === 'striker');
    this.ball.owner = this.controlled;
    this.controlled.hasBall = true;
  }

  startMatch() {
    this.score = { home: 0, away: 0 };
    this.clock = 0;
    this.halfDone = false;
    this.goalBanner = null;
    this.restart = null;
    this.kickingOff = 'home';
    placeForKickoff(this.players, 'home');
    placeBallAtCenter(this.ball);
    this.controlled = this.players.find((p) => p.team === 'home' && p.role === 'striker');
    this.ball.owner = this.controlled;
    this.controlled.hasBall = true;
    this.phase = PHASES.KICKOFF;
    this.phaseTime = 0;
    this.lastEvent = 'Kick off — Harbor Lights start us off';
  }

  goalXFor(teamKey) {
    // The x of the goal a team attacks.
    return TEAMS[teamKey].attack === 1 ? PITCH.x + PITCH.w : PITCH.x;
  }

  goalXDefending(teamKey) {
    return TEAMS[teamKey].attack === 1 ? PITCH.x : PITCH.x + PITCH.w;
  }

  // --- player actions -------------------------------------------------

  // A pass: pick the teammate best aligned with the aim, lead them, and
  // send the ball flat and quick so it arrives before the press does.
  passBall(kicker, aimX, aimY) {
    if (kicker.kickTimer > 0 || this.ball.owner !== kicker) return false;
    const mates = this.players.filter((p) => p.team === kicker.team && p !== kicker && p.role !== 'keeper');
    if (mates.length === 0) return false;
    const aimAngle = angleTo(kicker.x, kicker.y, aimX, aimY);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of mates) {
      const toMate = angleTo(kicker.x, kicker.y, mate.x, mate.y);
      let diff = Math.abs(toMate - aimAngle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const dist = distance(kicker.x, kicker.y, mate.x, mate.y);
      const lead = mate.runTarget ? 24 : 0;
      const score = -diff * 2.4 - dist / 260 + lead / 60;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (!best) return false;
    const leadX = best.x + best.vx * 0.22 + (best.runTarget ? (best.runTarget.x - best.x) * 0.15 : 0);
    const leadY = best.y + best.vy * 0.22 + (best.runTarget ? (best.runTarget.y - best.y) * 0.15 : 0);
    const dist = distance(kicker.x, kicker.y, leadX, leadY);
    const speed = clamp(BALL.passSpeed + dist * 0.55, 320, 640);
    kickBall(this.ball, kicker.x, kicker.y, angleTo(kicker.x, kicker.y, leadX, leadY), speed, 18, kicker);
    kicker.kickTimer = PLAYER.kickCooldown;
    this.lastEvent = `${kicker.name} slips it to ${best.name}`;
    return true;
  }

  // A shot: aimed at the far corner, with height so the ball rises over the
  // keeper's gloves instead of rolling into them. Power grows nearer the goal.
  shootBall(kicker) {
    if (kicker.kickTimer > 0 || this.ball.owner !== kicker) return false;
    const goalX = this.goalXFor(kicker.team);
    const cy = PITCH.y + PITCH.h / 2;
    const corner = cy + (kicker.y < cy ? -1 : 1) * (PITCH.goalHalf - 18);
    const dist = distance(kicker.x, kicker.y, goalX, corner);
    const power = clamp(1 - dist / 900, 0.45, 1) * tiredFactor(kicker);
    const speed = BALL.maxShotSpeed * (0.55 + power * 0.45);
    const lift = 120 + power * 260;
    const spread = (Math.random() - 0.5) * 26;
    kickBall(this.ball, kicker.x, kicker.y, angleTo(kicker.x, kicker.y, goalX, corner + spread), speed, lift, kicker);
    kicker.kickTimer = PLAYER.kickCooldown;
    this.lastEvent = `${kicker.name} shoots!`;
    return true;
  }

  switchControl() {
    const next = nearestOf(this.players, 'home', this.ball.x, this.ball.y, this.controlled);
    if (next) {
      this.controlled = next;
      this.lastEvent = `You are ${next.name} now`;
    }
  }

  // --- the tick -------------------------------------------------------

  update(dt, now, input, sounds) {
    this.phaseTime += dt;
    if (this.phase === PHASES.PLAY) this.clock += dt;
    if (this.phase === PHASES.GOAL || this.phase === PHASES.HALF) {
      // The crowd enjoys the moment; the players hold their shape.
      if (this.phase === PHASES.GOAL && this.phaseTime > 2.8) this.afterGoal();
      if (this.phase === PHASES.HALF && this.phaseTime > 2.5) this.afterHalf();
    }

    if (this.phase === PHASES.PLAY) {
      this.updateControlled(dt, input, sounds);
      this.updateAI(dt, sounds);
      this.updateBallAndLines(dt, now, sounds);
      this.checkClock(sounds);
    }
    if (this.phase === PHASES.KICKOFF && this.phaseTime > 0.9) {
      this.phase = PHASES.PLAY;
      this.phaseTime = 0;
    }
  }

  updateControlled(dt, input, sounds) {
    const p = this.controlled;
    if (!p) return;
    const sprint = input.sprint && p.stamina > 1;
    const ix = input.moveX;
    const iy = input.moveY;
    // movePlayer lives in players.js; the controlled player is moved here.
    p.sprinting = sprint && (ix !== 0 || iy !== 0);
    const speed = (sprint ? 252 : 168) * (p.stamina < STAMINA.tiredBelow ? STAMINA.tiredSpeed : 1);
    const mag = Math.hypot(ix, iy) || 1;
    p.vx += (ix / mag) * 1500 * dt;
    p.vy += (iy / mag) * 1500 * dt;
    const vmag = Math.hypot(p.vx, p.vy);
    if (vmag > speed) {
      p.vx = (p.vx / vmag) * speed;
      p.vy = (p.vy / vmag) * speed;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = clamp(p.x, PITCH.x, PITCH.x + PITCH.w);
    p.y = clamp(p.y, PITCH.y - 4, PITCH.y + PITCH.h + 4);
    if (Math.abs(p.vx) > 12 || Math.abs(p.vy) > 12) p.facing = p.vx >= 0 ? 1 : -1;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
    else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.recover * dt);
    if (p.kickTimer > 0) p.kickTimer -= dt;

    if (this.ball.owner === p) {
      if (input.passPressed) {
        if (this.passBall(p, input.aimX, input.aimY)) sounds.kick(1);
      } else if (input.shootPressed) {
        if (this.shootBall(p)) sounds.kick(1);
      }
    }
    if (input.switchPressed) this.switchControl();
  }

  updateAI(dt, sounds) {
    const carrier = this.ball.owner;
    for (const p of this.players) {
      if (p === this.controlled) continue;
      if (p === carrier) {
        this.updateCarrierAI(p, dt, sounds);
        continue;
      }
      thinkOffBall(p, dt, this.ball, carrier, this.goalXDefending(p.team), this.goalXFor(p.team));
      steerAI(p, dt);
    }
  }

  // The AI with the ball: dribble upfield, pass when pressed, shoot in range.
  updateCarrierAI(p, dt, sounds) {
    const goalX = this.goalXFor(p.team);
    const cy = PITCH.y + PITCH.h / 2;
    const distGoal = distance(p.x, p.y, goalX, cy);
    const nearestFoe = nearestOf(this.players, p.team === 'home' ? 'away' : 'home', p.x, p.y);
    const pressure = nearestFoe ? distance(p.x, p.y, nearestFoe.x, nearestFoe.y) : 999;

    if (distGoal < AI.shootRange && this.ball.z < 10) {
      if (this.shootBall(p)) sounds.kick(0.9);
      return;
    }
    if (pressure < AI.passUnderPressure) {
      // Slip it to a mate upfield rather than lose it in the tackle.
      const mates = this.players.filter((m) => m.team === p.team && m !== p && m.role !== 'keeper');
      const upfield = mates.sort((a, b) => Math.abs(b.x - goalX) - Math.abs(a.x - goalX))[0];
      if (upfield && this.passBall(p, upfield.x, upfield.y)) {
        sounds.kick(0.8);
        return;
      }
    }
    // Dribble: toward the goal, steering around the nearest opponent.
    let tx = goalX;
    let ty = cy + (p.y < cy ? -40 : 40);
    if (nearestFoe && pressure < 90) {
      ty = p.y + (p.y < nearestFoe.y ? -70 : 70);
    }
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const sprint = distGoal > 260 && p.stamina > 35;
    // Reuse the movement model through a small local step.
    const speed = (sprint ? 240 : 160) * tiredFactor(p);
    p.vx += (dx / d) * 1500 * dt;
    p.vy += (dy / d) * 1500 * dt;
    const vmag = Math.hypot(p.vx, p.vy);
    if (vmag > speed) {
      p.vx = (p.vx / vmag) * speed;
      p.vy = (p.vy / vmag) * speed;
    }
    p.x = clamp(p.x + p.vx * dt, PITCH.x, PITCH.x + PITCH.w);
    p.y = clamp(p.y + p.vy * dt, PITCH.y - 4, PITCH.y + PITCH.h + 4);
    p.sprinting = sprint;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA.sprintDrain * dt);
    else p.stamina = Math.min(STAMINA.max, p.stamina + STAMINA.recover * dt);
    if (p.kickTimer > 0) p.kickTimer -= dt;
  }

  updateBallAndLines(dt, now, sounds) {
    const ball = this.ball;
    // A loose ball can be trapped by the nearest player who reaches it first.
    if (!ball.owner && ball.z < 24) {
      let best = null;
      let bestD = Infinity;
      for (const p of this.players) {
        if (p === ball.noTrapFor && ball.noTrapFrames > 0) continue;
        const d = distance(p.x, p.y, ball.x, ball.y);
        const speed = Math.hypot(ball.vx, ball.vy);
        const reach = speed > 420 ? PLAYER.trapRadius * 0.7 : PLAYER.trapRadius;
        if (d < reach && d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        ball.owner = best;
        best.hasBall = true;
        for (const p of this.players) if (p !== best) p.hasBall = false;
        if (best.team === 'home' && best !== this.controlled && best.role !== 'keeper') {
          // Auto-switch to the teammate who just won the ball, if they are closer to it.
          // The keeper never takes the armband: you stay an outfield player.
          const dBest = distance(best.x, best.y, ball.x, ball.y);
          const dCtrl = this.controlled ? distance(this.controlled.x, this.controlled.y, ball.x, ball.y) : Infinity;
          if (dBest < dCtrl - 40) this.controlled = best;
        }
      }
    }
    // Keep the ball inside the pitch's touchlines; a goal-line crossing is judged below.
    const { x, y, w, h } = PITCH;
    const prevX = ball.x;
    const prevY = ball.y;
    updateBall(ball, dt);
    const cy = y + h / 2;
    const inMouth = Math.abs(ball.y - cy) < PITCH.goalHalf;
    const crossedLeft = ball.x < x && prevX >= x;
    const crossedRight = ball.x > x + w && prevX <= x + w;
    if ((crossedLeft || crossedRight) && ball.z < 60) {
      if (inMouth) {
        this.onGoal(crossedRight ? 'home' : 'away', now, sounds);
        return;
      }
      this.onOutOfPlay(crossedLeft ? 'left' : 'right', sounds);
      return;
    }
    if (ball.y < y || ball.y > y + h) {
      this.onOutOfPlay(ball.y < y ? 'top' : 'bottom', sounds);
      return;
    }
    if (ball.x < x - 4 || ball.x > x + w + 4) {
      // A ball that trickles past the goal line outside the mouth is a goal kick.
      this.onOutOfPlay(ball.x < x ? 'left' : 'right', sounds);
    }
  }

  onGoal(scoringTeam, now, sounds) {
    const team = TEAMS[scoringTeam];
    this.score[scoringTeam] += 1;
    const scorer = this.ball.lastTouch;
    this.goalScorer = scorer ? scorer.name : team.name;
    this.goalBanner = {
      text: 'GOAL!',
      sub: `${this.goalScorer} — ${team.name} ${this.score.home} : ${this.score.away}`,
      at: now,
      until: now + 2.8,
    };
    this.lastEvent = `GOAL! ${this.goalScorer} scores for ${team.name}`;
    this.kickingOff = scoringTeam === 'home' ? 'away' : 'home';
    this.phase = PHASES.GOAL;
    this.phaseTime = 0;
    sounds.cheer();
    sounds.whistle(1);
    this.crowdEvent = { now, side: scoringTeam === 'home' ? 1 : -1, team };
  }

  afterGoal() {
    this.goalBanner = null;
    placeForKickoff(this.players, this.kickingOff);
    placeBallAtCenter(this.ball);
    const kicker = this.players.find((p) => p.team === this.kickingOff && p.role === 'striker');
    this.ball.owner = kicker;
    kicker.hasBall = true;
    for (const p of this.players) if (p !== kicker) p.hasBall = false;
    if (this.kickingOff === 'home') this.controlled = kicker;
    else this.controlled = nearestOf(this.players, 'home', this.ball.x, this.ball.y);
    this.phase = PHASES.KICKOFF;
    this.phaseTime = 0;
    this.lastEvent = 'Kick off again — the game restarts at the centre';
  }

  onOutOfPlay(side, sounds) {
    const ball = this.ball;
    const { x, y, w, h } = PITCH;
    const lastTouch = ball.lastTouch;
    const touchTeam = lastTouch ? lastTouch.team : 'home';
    const otherTeam = touchTeam === 'home' ? 'away' : 'home';
    let label;
    let px;
    let py;
    if (side === 'top' || side === 'bottom') {
      // A throw-in from the touchline, taken by the team that did not touch it last.
      px = clamp(ball.x, x + 30, x + w - 30);
      py = side === 'top' ? y + 8 : y + h - 8;
      label = `Throw-in — ${TEAMS[otherTeam].name}`;
    } else {
      // Behind the goal: a goal kick for the defending team.
      const defending = side === 'left' ? 'home' : 'away';
      px = side === 'left' ? x + 60 : x + w - 60;
      py = y + h / 2;
      label = `Goal kick — ${TEAMS[defending].name}`;
      this.restart = { x: px, y: py, team: defending, label, at: this.clock };
      this.placeRestart(defending, px, py);
      this.lastEvent = label;
      sounds.whistle(1);
      return;
    }
    this.restart = { x: px, y: py, team: otherTeam, label, at: this.clock };
    this.placeRestart(otherTeam, px, py);
    this.lastEvent = label;
    sounds.whistle(1);
  }

  placeRestart(team, px, py) {
    const taker = nearestOf(this.players, team, px, py) || this.players.find((p) => p.team === team);
    for (const p of this.players) {
      p.hasBall = false;
      // Everyone else pulls back a little so the restart has room.
      if (p !== taker && p.team !== team) {
        const dx = p.x - px;
        const dy = p.y - py;
        const d = Math.hypot(dx, dy) || 1;
        if (d < 60) {
          p.x = clamp(p.x + (dx / d) * 60, PITCH.x, PITCH.x + PITCH.w);
          p.y = clamp(p.y + (dy / d) * 60, PITCH.y, PITCH.y + PITCH.h);
        }
      }
    }
    this.ball.x = px;
    this.ball.y = py;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.owner = taker;
    taker.hasBall = true;
    taker.x = px;
    taker.y = py;
    if (team === 'home') this.controlled = taker;
    this.phase = PHASES.KICKOFF;
    this.phaseTime = 0;
  }

  checkClock(sounds) {
    if (this.clock >= MATCH_SECONDS) {
      this.endMatch(sounds);
      return;
    }
    if (this.clock >= HALF_SECONDS && this.phase === PHASES.PLAY && !this.halfDone) {
      this.halfDone = true;
      this.phase = PHASES.HALF;
      this.phaseTime = 0;
      this.lastEvent = 'Half time — Harbor Lights catch their breath';
      sounds.whistle(2);
      return;
    }
    void sounds;
  }

  afterHalf() {
    placeForKickoff(this.players, 'away');
    placeBallAtCenter(this.ball);
    const kicker = this.players.find((p) => p.team === 'away' && p.role === 'striker');
    this.ball.owner = kicker;
    kicker.hasBall = true;
    for (const p of this.players) if (p !== kicker) p.hasBall = false;
    this.controlled = nearestOf(this.players, 'home', this.ball.x, this.ball.y);
    this.phase = PHASES.KICKOFF;
    this.phaseTime = 0;
    this.lastEvent = 'Second half — Coral Rovers kick off';
  }

  endMatch(sounds) {
    this.phase = PHASES.FULL;
    this.phaseTime = 0;
    const { home, away } = this.score;
    this.resultText =
      home > away
        ? 'HARBOR LIGHTS WIN THE DERBY'
        : away > home
          ? 'CORAL ROVERS TAKE IT'
          : 'A DRAW AT THE DOCKYARD';
    this.lastEvent = `Full time — ${this.score.home} : ${this.score.away}`;
    sounds.whistleLong();
    sounds.cheer(3.2);
  }

  halfLabel() {
    if (this.clock < HALF_SECONDS) return '1ST HALF';
    return '2ND HALF';
  }

  clockText() {
    return formatClock(this.clock);
  }
}
