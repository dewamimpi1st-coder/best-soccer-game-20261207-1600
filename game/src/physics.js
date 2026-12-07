// Kickoff Kings — physics: players, the ball, and the pitch's walls and goals.
// Pure movement and collision: no match state, no rendering.

import { BALL, PITCH, PLAYER } from './config.js';

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export const len = (x, y) => Math.hypot(x, y);

/** A fresh ball at the centre spot. */
export function makeBall() {
  return { x: PITCH.width / 2, y: PITCH.height / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null };
}

/** A player of `team` at a formation spot, facing the opponents' goal. */
export function makePlayer(team, index, formation, skin) {
  const spot = formation[index];
  const x = team.attacks === 1 ? spot.x : PITCH.width - spot.x;
  return {
    team: team.key,
    index,
    role: spot.role,
    x,
    y: spot.y,
    vx: 0,
    vy: 0,
    homeX: x,
    homeY: spot.y,
    face: team.attacks, // -1 faces left, +1 faces right
    faceY: 0,
    stamina: PLAYER.staminaMax,
    tackleAt: -99,
    skin: skin[index % skin.length],
    speed: PLAYER.maxSpeed,
  };
}

/**
 * Move one player toward `tx, ty` at `speed`, with acceleration and drag.
 * Returns nothing; mutates the player.
 */
export function movePlayerToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = len(dx, dy);
  if (d < 2) {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vy *= Math.max(0, 1 - 8 * dt);
  } else {
    p.vx += (dx / d) * PLAYER.accel * dt;
    p.vy += (dy / d) * PLAYER.accel * dt;
    const sp = len(p.vx, p.vy);
    if (sp > speed) {
      p.vx = (p.vx / sp) * speed;
      p.vy = (p.vy / sp) * speed;
    }
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.x = clamp(p.x, PLAYER.radius, PITCH.width - PLAYER.radius);
  p.y = clamp(p.y, PLAYER.radius, PITCH.height - PLAYER.radius);
  if (len(p.vx, p.vy) > 20) {
    p.face = p.vx >= 0 ? 1 : -1;
    p.faceY = p.vy;
  }
}

/** Sprinting drains stamina; standing off regenerates it. */
export function updateStamina(p, sprinting, dt) {
  if (sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaSprintDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
}

/**
 * Keep two players from overlapping: push both apart along their centres.
 * Goalkeepers are heavier and barely move.
 */
export function separatePlayers(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = len(dx, dy);
  const min = PLAYER.radius * 2 - 2;
  if (d === 0 || d >= min) return;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  const wa = a.role === 'GK' ? 0.15 : 1;
  const wb = b.role === 'GK' ? 0.15 : 1;
  a.x -= nx * push * wa;
  a.y -= ny * push * wa;
  b.x += nx * push * wb;
  b.y += ny * push * wb;
}

/**
 * Advance the ball one step: friction, wall bounces, goal posts, and the net.
 * Returns 'home' | 'away' | null: which team just scored, if the ball crossed
 * a goal line inside the mouth. The ball is left inside the net on a goal.
 */
export function stepBall(ball, dt) {
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const decay = Math.exp(-BALL.friction * dt);
  ball.vx *= decay;
  ball.vy *= decay;
  if (len(ball.vx, ball.vy) < BALL.stopSpeed) {
    ball.vx = 0;
    ball.vy = 0;
  }
  // The ball's arc: a shot rises, then drops back to the turf.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt; // gravity, px/s^2
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = 0;
    }
  }

  const r = BALL.radius;
  const top = PITCH.height / 2 - PITCH.goalHalf;
  const bot = PITCH.height / 2 + PITCH.goalHalf;

  // Goal mouths: the ball may cross the line, into the net.
  if (ball.y > top + r && ball.y < bot - r) {
    if (ball.x < -PITCH.goalDepth + r) {
      ball.x = -PITCH.goalDepth + r;
      ball.vx = Math.abs(ball.vx) * 0.25;
      return 'away'; // the away team attacks the left goal
    }
    if (ball.x > PITCH.width + PITCH.goalDepth - r) {
      ball.x = PITCH.width + PITCH.goalDepth - r;
      ball.vx = -Math.abs(ball.vx) * 0.25;
      return 'home';
    }
  }

  // Top and bottom touchlines, and the wall beside each goal.
  if (ball.y < r) {
    ball.y = r;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.height - r) {
    ball.y = PITCH.height - r;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  if (ball.x < r && (ball.y <= top || ball.y >= bot)) {
    ball.x = r;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.width - r && (ball.y <= top || ball.y >= bot)) {
    ball.x = PITCH.width - r;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }

  // Goal posts: small circles the ball bounces off.
  for (const py of [top, bot]) {
    for (const px of [0, PITCH.width]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = len(dx, dy);
      const min = r + 4;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = px + nx * min;
        ball.y = py + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
        }
      }
    }
  }
  return null;
}

/** The ball sticks a touch ahead of its carrier while they dribble. */
export function dribbleBall(ball, carrier, dt) {
  const fx = carrier.face;
  const fy = clamp(carrier.faceY / 120, -1, 1);
  const tx = carrier.x + fx * PLAYER.dribbleTouch;
  const ty = carrier.y + fy * PLAYER.dribbleTouch;
  ball.x += (tx - ball.x) * Math.min(1, 14 * dt);
  ball.y += (ty - ball.y) * Math.min(1, 14 * dt);
  ball.vx = carrier.vx * 0.9;
  ball.vy = carrier.vy * 0.9;
}

/** Kick the ball from `from` toward (`dx`, `dy`) at `speed`, with a little lift on shots. */
export function kickBall(ball, from, dx, dy, speed, lift = 0) {
  const d = len(dx, dy) || 1;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.lastTouch = from;
}
