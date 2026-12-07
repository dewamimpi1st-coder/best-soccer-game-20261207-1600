// Kickoff Kings — AI: how teammates and opponents decide what to do.
// Every decision is a target point on the pitch plus an optional action
// (shoot / pass); game.js turns the target into movement and the action
// into a kick. Nothing here touches the canvas or the match state.

import { AI, BALL, PITCH, PLAYER } from './config.js';
import { clamp, dist, len } from './physics.js';

/** The goal the team with `attackDir` is shooting at. */
export function targetGoal(attackDir) {
  return attackDir === 1
    ? { x: PITCH.width, y: PITCH.height / 2 }
    : { x: 0, y: PITCH.height / 2 };
}

/** The goal the team with `attackDir` is defending. */
export function ownGoal(attackDir) {
  return attackDir === 1
    ? { x: 0, y: PITCH.height / 2 }
    : { x: PITCH.width, y: PITCH.height / 2 };
}

/** A small deterministic wobble so AI movement never looks robotic. */
function wobble(spot, player, t, amount) {
  return {
    tx: spot.x + Math.sin(t * 1.7 + player.index * 2.1) * amount,
    ty: spot.y + Math.cos(t * 1.3 + player.index * 1.3) * amount,
  };
}

/**
 * Decide for one AI-controlled outfield player.
 * Returns { tx, ty, speed, action: null | 'shoot' | 'pass', passTo }.
 * `world` carries the ball, both teams, the clock and the match time `t`.
 */
export function decideOutfield(player, world) {
  const { ball, t } = world;
  const myTeam = world.teams[player.team];
  const foeTeam = world.teams[player.team === 'home' ? 'away' : 'home'];
  const attackDir = myTeam.def.attacks;
  const goal = targetGoal(attackDir);
  const hasBall = ball.owner === player;
  const myTeamHasBall = ball.owner && ball.owner.team === player.team;
  const dBall = dist(player.x, player.y, ball.x, ball.y);

  // --- I have the ball: drive, shoot, or pass under pressure. ---
  if (hasBall) {
    const dGoal = dist(player.x, player.y, goal.x, goal.y);
    const nearestFoe = nearest(foeTeam.players, player.x, player.y);
    const foeClose = nearestFoe && dist(player.x, player.y, nearestFoe.x, nearestFoe.y) < AI.passUnderPressure;
    const toGoalX = goal.x - player.x;
    const toGoalY = goal.y - player.y;
    const goalDist = len(toGoalX, toGoalY) || 1;
    const facing = (toGoalX * player.face) / goalDist;
    if (dGoal < AI.shootRange && facing > AI.shootAngle) {
      return { tx: goal.x, ty: goal.y, speed: PLAYER.maxSpeed, action: 'shoot' };
    }
    if (foeClose) {
      const mate = bestPassTarget(player, myTeam.players, foeTeam.players, goal);
      if (mate) return { tx: goal.x, ty: goal.y, speed: PLAYER.maxSpeed, action: 'pass', passTo: mate };
    }
    // Dribble toward the goal, veering away from the nearest opponent.
    let tx = goal.x;
    let ty = goal.y;
    if (nearestFoe) {
      const away = Math.atan2(player.y - nearestFoe.y, player.x - nearestFoe.x);
      tx = player.x + Math.cos(away) * 60 + (goal.x - player.x) * 0.4;
      ty = player.y + Math.sin(away) * 60 + (goal.y - player.y) * 0.4;
    }
    return { tx, ty, speed: PLAYER.maxSpeed, action: null };
  }

  // --- My team has the ball: support the carrier, offer a lane. ---
  if (myTeamHasBall) {
    const carrier = ball.owner;
    const spot = supportSpot(player, carrier, attackDir, t);
    return { ...wobble(spot, player, t, 6), speed: PLAYER.maxSpeed * 0.85, action: null };
  }

  // --- The other team has the ball (or it is loose): press, mark, or hold. ---
  const carrier = ball.owner;
  const pressers = myTeam.players
    .filter((p) => p.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  // One presser hunts the ball; the rest hold a goalside shape, so a carrier
  // has room to dribble and the game builds up instead of pinballing.
  if (pressers[0] === player) {
    // Cut off the ball's path: aim at where it will be, not where it is.
    const ix = ball.x + ball.vx * 0.35;
    const iy = ball.y + ball.vy * 0.35;
    const gx = carrier ? ix + (ball.x - carrier.x) * 0.1 : ix;
    const gy = carrier ? iy + (ball.y - carrier.y) * 0.1 : iy;
    return { tx: gx, ty: gy, speed: AI.pressSpeed, action: null };
  }
  // Everyone else: goalside of the ball, between it and our goal.
  const own = ownGoal(attackDir);
  const gx = ball.x + (own.x - ball.x) * 0.22;
  const gy = ball.y + (own.y - ball.y) * 0.22;
  const hx = clamp(player.homeX + (gx - player.homeX) * 0.45, 30, PITCH.width - 30);
  const hy = clamp(player.homeY + (gy - player.homeY) * 0.45, 30, PITCH.height - 30);
  return { ...wobble({ x: hx, y: hy }, player, t, 5), speed: PLAYER.maxSpeed * 0.8, action: null };
}

/** Where a supporting teammate stands: ahead of the carrier, in space. */
function supportSpot(player, carrier, attackDir, t) {
  const ahead = 150 * attackDir;
  const lane = player.index % 2 === 0 ? -140 : 140;
  const x = clamp(carrier.x + ahead + (player.index - 2) * 55, 60, PITCH.width - 60);
  const y = clamp(carrier.y + lane * 0.6 + Math.sin(t + player.index) * 12, 60, PITCH.height - 60);
  return { x, y };
}

/** The teammate in the most space, roughly toward the goal. */
function bestPassTarget(player, mates, foes, goal) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    if (m === player || m.role === 'GK') continue;
    const dGoal = dist(m.x, m.y, goal.x, goal.y);
    const nearestFoe = nearest(foes, m.x, m.y);
    const space = nearestFoe ? dist(m.x, m.y, nearestFoe.x, nearestFoe.y) : 300;
    const forward = (m.x - player.x) * (goal.x > player.x ? 1 : -1);
    const score = space * 1.4 + forward * 0.5 - dGoal * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

/**
 * Decide for a goalkeeper: stay on the line between ball and goal, come out
 * when the ball is close, and punt it upfield when he gathers it.
 */
export function decideKeeper(player, world) {
  const { ball, t } = world;
  const myTeam = world.teams[player.team];
  const attackDir = myTeam.def.attacks;
  const goal = ownGoal(attackDir);
  const hasBall = ball.owner === player;
  if (hasBall) {
    const mate = bestPassTarget(player, myTeam.players, world.teams[player.team === 'home' ? 'away' : 'home'].players, targetGoal(attackDir));
    if (mate) return { tx: goal.x, ty: goal.y, speed: 0, action: 'pass', passTo: mate };
    return { tx: goal.x, ty: goal.y, speed: 0, action: 'shoot' };
  }
  const dBall = dist(ball.x, ball.y, goal.x, goal.y);
  const rush = dBall < AI.keeperRush + 120 ? clamp(1 - dBall / (AI.keeperRush + 120), 0, 1) : 0;
  const lineX = goal.x + (goal.x === 0 ? 26 : -26) + (ball.x - goal.x) * 0.08 * rush;
  const lineY = PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.28;
  const out = rush > 0.55;
  const tx = out ? ball.x : lineX;
  const ty = out ? ball.y : lineY;
  return { tx, ty: clamp(ty, 120, PITCH.height - 120), speed: PLAYER.maxSpeed * 0.92, action: null };
}

/** The nearest player in `list` to (x, y), or null when the list is empty. */
export function nearest(list, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of list) {
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** The best pass target for the human player, toward the mouse point. */
export function humanPassTarget(player, mates, mouseX, mouseY) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    if (m === player || m.role === 'GK') continue;
    const dx = m.x - player.x;
    const dy = m.y - player.y;
    const d = len(dx, dy) || 1;
    const mx = mouseX - player.x;
    const my = mouseY - player.y;
    const md = len(mx, my) || 1;
    const align = (dx / d) * (mx / md) + (dy / d) * (my / md);
    const score = align * 2 - d / 400;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}
