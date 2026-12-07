// Kickoff Kings — game: the match state machine.
// One file, one job: phases, possession, shooting, goals, the clock and the
// scoreboard. Physics lives in physics.js, decisions in ai.js, drawing in
// render.js, sound in audio.js.

import { AI, BALL, FORMATION, MATCH, PITCH, PLAYER, TEAMS } from './config.js';
import { decideKeeper, decideOutfield, humanPassTarget, nearest, targetGoal } from './ai.js';
import { crowdCheer, kickSound, whistleSound } from './audio.js';
import { clamp, dist, dribbleBall, kickBall, len, makeBall, makePlayer, movePlayerToward, separatePlayers, stepBall, updateStamina } from './physics.js';

export const PHASES = ['menu', 'kickoff', 'play', 'goal', 'fulltime', 'paused'];

/** A seeded PRNG (mulberry32) for the staged screenshot scenes. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A fresh world: two teams, a ball, and the menu phase. */
export function createWorld(input, opts = {}) {
  const world = {
    input,
    auto: opts.auto === true,
    phase: 'menu',
    phaseBeforePause: 'play',
    t: 0, // seconds since the match started (drives AI wobble)
    clock: MATCH.durationSeconds,
    goldenGoal: false,
    score: { home: 0, away: 0 },
    stats: { shots: { home: 0, away: 0 }, possession: { home: 50, away: 50 } },
    possessionTicks: { home: 0, away: 0 },
    ball: makeBall(),
    teams: {},
    controlled: null,
    charge: 0,
    prevShootHeld: false,
    aiTimer: 0,
    decisions: new Map(),
    phaseTimer: 0,
    banner: null,
    bannerSub: null,
    bannerColor: '#ffd94d',
    bannerLife: 0,
    bannerMax: 1,
    crowd: 0.1,
    shake: 0,
    particles: [],
    best: null,
    scorer: null,
  };
  for (const key of ['home', 'away']) {
    const def = TEAMS[key];
    const players = FORMATION.map((_, i) => makePlayer(def, i, FORMATION, def.skin));
    world.teams[key] = { def, players };
  }
  try {
    world.best = window.localStorage.getItem('kickoff-kings-best');
  } catch {
    world.best = null;
  }
  return world;
}

/** Reset positions for a kickoff by `teamKey`; that team's forward takes the ball. */
export function setupKickoff(world, teamKey) {
  for (const key of ['home', 'away']) {
    const def = TEAMS[key];
    world.teams[key].players.forEach((p, i) => {
      const spot = FORMATION[i];
      p.x = def.attacks === 1 ? spot.x : PITCH.width - spot.x;
      p.y = spot.y;
      p.homeX = p.x;
      p.homeY = p.y;
      p.vx = 0;
      p.vy = 0;
      p.stamina = PLAYER.staminaMax;
    });
  }
  world.ball = makeBall();
  const kicker = world.teams[teamKey].players[4];
  kicker.x = PITCH.width / 2 - TEAMS[teamKey].attacks * 24;
  kicker.y = PITCH.height / 2;
  world.ball.owner = kicker;
  world.ball.lastTouch = kicker;
  world.controlled = pickControlled(world);
  showBanner(world, 'KICK OFF', `${TEAMS[teamKey].name} to start`, '#ffffff', MATCH.kickoffPauseSeconds);
  world.phase = 'kickoff';
  world.phaseTimer = MATCH.kickoffPauseSeconds;
}

/** Start a fresh match from the menu or the full-time screen. */
export function startMatch(world) {
  world.score = { home: 0, away: 0 };
  world.clock = MATCH.durationSeconds;
  world.goldenGoal = false;
  world.t = 0;
  world.stats = { shots: { home: 0, away: 0 }, possession: { home: 50, away: 50 } };
  world.possessionTicks = { home: 0, away: 0 };
  world.particles = [];
  world.crowd = 0.1;
  world.charge = 0;
  world.afterGoalEnd = false;
  setupKickoff(world, 'home');
  whistleSound(1);
}

/** The outfield home player nearest the ball: the human's player. */
export function pickControlled(world) {
  const outfield = world.teams.home.players.filter((p) => p.role !== 'GK');
  return nearest(outfield, world.ball.x, world.ball.y) ?? outfield[3];
}

function showBanner(world, text, sub, color, seconds) {
  world.banner = text;
  world.bannerSub = sub || null;
  world.bannerColor = color || '#ffd94d';
  world.bannerLife = seconds;
  world.bannerMax = seconds;
}

/** One frame of the match. `dt` is seconds, already clamped by the loop. */
export function update(world, dt) {
  world.t += dt;
  if (world.bannerLife > 0) world.bannerLife -= dt;
  else world.banner = null;
  world.crowd = Math.max(0.08, world.crowd - dt * 0.12);
  world.shake = Math.max(0, world.shake - dt * 26);
  updateParticles(world, dt);

  switch (world.phase) {
    case 'menu': {
      idleDrift(world, dt);
      if (world.auto) {
        world.phaseTimer -= dt;
        if (world.phaseTimer <= 0) startMatch(world);
      } else if (world.input.anyKeyPressed || world.input.passPressed) {
        startMatch(world);
      }
      break;
    }
    case 'kickoff': {
      world.phaseTimer -= dt;
      if (world.phaseTimer <= 0) {
        world.phase = 'play';
        world.banner = null;
        whistleSound(1);
      }
      break;
    }
    case 'play': {
      updatePlay(world, dt);
      break;
    }
    case 'goal': {
      world.phaseTimer -= dt;
      idleDrift(world, dt);
      if (world.phaseTimer <= 0) {
        if (world.afterGoalEnd) endMatch(world);
        else setupKickoff(world, world.conceded);
      }
      break;
    }
    case 'fulltime': {
      if (world.input.anyKeyPressed || world.input.passPressed) startMatch(world);
      break;
    }
    case 'paused': {
      if (world.input.anyKeyPressed) {
        world.phase = world.phaseBeforePause;
      }
      break;
    }
  }
  if (world.phase === 'play') updateClock(world, dt);
  syncScoreboard(world);
  world.input.endFrame();
}

/** The clock: runs down in play; a tie at 0:00 goes to golden goal. */
function updateClock(world, dt) {
  if (world.goldenGoal) return;
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    if (world.score.home === world.score.away) {
      world.goldenGoal = true;
      showBanner(world, 'GOLDEN GOAL', 'Next goal wins the match', '#ffd94d', 2.2);
      whistleSound(2);
    } else {
      endMatch(world);
    }
  }
}

/** End the match: full-time screen, stats, and the saved best result. */
export function endMatch(world) {
  world.phase = 'fulltime';
  world.banner = null;
  whistleSound(3);
  const hs = world.score.home;
  const as = world.score.away;
  const total = world.possessionTicks.home + world.possessionTicks.away || 1;
  world.stats.possession.home = Math.round((world.possessionTicks.home / total) * 100);
  world.stats.possession.away = 100 - world.stats.possession.home;
  const result = hs > as ? `Ember FC ${hs}-${as} Azure FC` : as > hs ? `Azure FC ${as}-${hs} Ember FC` : `Draw ${hs}-${as}`;
  try {
    window.localStorage.setItem('kickoff-kings-best', result);
    world.best = result;
  } catch {
    /* storage unavailable: the result still shows on screen */
  }
}

/** Live play: players, the ball, tackles, shots and goals. */
function updatePlay(world, dt) {
  const ball = world.ball;

  // The human's player follows the ball; re-pick when possession changes.
  const nextControlled = pickControlled(world);
  if (nextControlled !== world.controlled) world.controlled = nextControlled;

  // AI thinks on a staggered timer so all ten players never decide at once.
  // The human's player gets a decision too: it drives the idle assist, so
  // the game keeps flowing when the player is not pressing a key.
  world.aiTimer -= dt;
  if (world.aiTimer <= 0) {
    world.aiTimer = AI.reactionSeconds;
    for (const key of ['home', 'away']) {
      for (const p of world.teams[key].players) {
        world.decisions.set(p, p.role === 'GK' ? decideKeeper(p, world) : decideOutfield(p, world));
      }
    }
  }

  // Move every player: the human by keys (or by idle assist when no key is
  // held), the rest by their decision.
  for (const key of ['home', 'away']) {
    for (const p of world.teams[key].players) {
      if (p === world.controlled && !world.auto) {
        const mv = world.input.moveVector();
        if (mv.x !== 0 || mv.y !== 0) {
          moveHuman(world, p, dt);
        } else {
          const d = world.decisions.get(p);
          if (d) {
            movePlayerToward(p, d.tx, d.ty, d.speed * 0.85, dt);
            actOnDecision(world, p, d);
          }
        }
      } else {
        const d = world.decisions.get(p);
        if (d) {
          movePlayerToward(p, d.tx, d.ty, d.speed, dt);
          actOnDecision(world, p, d);
        } else {
          movePlayerToward(p, p.homeX, p.homeY, PLAYER.maxSpeed * 0.7, dt);
        }
      }
      updateStamina(p, p === world.controlled && world.input.sprint && ball.owner === p, dt);
    }
  }

  // Keep players out of each other.
  const all = [...world.teams.home.players, ...world.teams.away.players];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) separatePlayers(all[i], all[j]);
  }

  // Human actions with the ball.
  if (ball.owner === world.controlled && !world.auto) {
    if (world.input.passPressed) {
      const mate = humanPassTarget(world.controlled, world.teams.home.players, world.input.mouseX, world.input.mouseY);
      if (mate) passTo(world, world.controlled, mate);
    }
    if (world.input.shootHeld) {
      world.charge = clamp(world.charge + dt / BALL.chargeSeconds, 0, 1);
    } else if (world.prevShootHeld) {
      shootToward(world, world.controlled, world.charge);
      world.charge = 0;
    }
  }
  world.prevShootHeld = world.input.shootHeld;

  // The ball: dribbled, loose, or flying.
  if (ball.owner) {
    dribbleBall(ball, ball.owner, dt);
    world.possessionTicks[ball.owner.team] += dt;
  } else {
    const scored = stepBall(ball, dt);
    if (scored) {
      onGoal(world, scored);
      return;
    }
    tryPickup(world);
  }

  // Tackles: a defender close to the carrier, off cooldown, wins the ball.
  tryTackles(world, dt);
}

/** Carry out an AI decision's action, if the decider still has the ball. */
function actOnDecision(world, p, d) {
  if (d.action === 'shoot' && world.ball.owner === p) shootAtGoal(world, p, 0.85);
  if (d.action === 'pass' && world.ball.owner === p && d.passTo) passTo(world, p, d.passTo);
}

/** The human's movement: keys, sprint, and the pitch bounds. */
function moveHuman(world, p, dt) {
  const mv = world.input.moveVector();
  const sprinting = world.input.sprint && p.stamina > 1;
  const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.maxSpeed;
  if (mv.x !== 0 || mv.y !== 0) {
    p.vx += mv.x * PLAYER.accel * dt;
    p.vy += mv.y * PLAYER.accel * dt;
    const sp = len(p.vx, p.vy);
    if (sp > speed) {
      p.vx = (p.vx / sp) * speed;
      p.vy = (p.vy / sp) * speed;
    }
    p.face = p.vx >= 0 ? 1 : -1;
    p.faceY = p.vy;
  } else {
    p.vx *= Math.max(0, 1 - 8 * dt);
    p.vy *= Math.max(0, 1 - 8 * dt);
  }
  p.x = clamp(p.x + p.vx * dt, PLAYER.radius, PITCH.width - PLAYER.radius);
  p.y = clamp(p.y + p.vy * dt, PLAYER.radius, PITCH.height - PLAYER.radius);
}

/** A loose ball is picked up by the nearest player inside the control radius. */
function tryPickup(world) {
  const ball = world.ball;
  if (Math.hypot(ball.vx, ball.vy) > 320) return; // too hot to trap
  const all = [...world.teams.home.players, ...world.teams.away.players];
  const p = nearest(all, ball.x, ball.y);
  if (p && dist(p.x, p.y, ball.x, ball.y) < PLAYER.controlRadius) {
    ball.owner = p;
    ball.lastTouch = p;
    ball.vx = 0;
    ball.vy = 0;
  }
}

/** Steal attempts: proximity plus a cooldown, with a small failure window. */
function tryTackles(world, dt) {
  const ball = world.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  const all = [...world.teams.home.players, ...world.teams.away.players];
  for (const p of all) {
    if (p === carrier || p.team === carrier.team) continue;
    if (world.t - p.tackleAt < PLAYER.tackleCooldown) continue;
    if (dist(p.x, p.y, ball.x, ball.y) < PLAYER.tackleRange) {
      p.tackleAt = world.t;
      // A tackle usually wins the ball, but not always: a failed tackle pokes
      // it loose instead, so a carrier can beat a presser and build an attack.
      const wins = Math.random() < 0.5;
      if (wins) {
        ball.owner = p;
        ball.lastTouch = p;
        spawnGrass(world, ball.x, ball.y);
        kickSound(0.25);
      } else {
        kickBall(ball, p, ball.x - p.x + (Math.random() - 0.5) * 80, ball.y - p.y + (Math.random() - 0.5) * 80, 220, 30);
      }
      return;
    }
  }
}

/** A shot at the opponent's goal, with lift so it rises off the turf. */
export function shootAtGoal(world, shooter, power) {
  const goal = targetGoal(world.teams[shooter.team].def.attacks);
  const aimY = goal.y + (Math.random() - 0.5) * 70;
  shoot(world, shooter, goal.x - shooter.x, aimY - shooter.y, power);
}

/** A shot toward the mouse (or the goal when the mouse never moved). */
function shootToward(world, shooter, charge) {
  const input = world.input;
  let dx;
  let dy;
  if (input.mouseSeen) {
    dx = input.mouseX - shooter.x;
    dy = input.mouseY - shooter.y;
  } else {
    const goal = targetGoal(world.teams[shooter.team].def.attacks);
    dx = goal.x - shooter.x;
    dy = goal.y - shooter.y;
  }
  shoot(world, shooter, dx, dy, 0.35 + charge * 0.65);
}

function shoot(world, shooter, dx, dy, power) {
  const speed = BALL.shotMinSpeed + (BALL.shotMaxSpeed - BALL.shotMinSpeed) * clamp(power, 0, 1);
  kickBall(world.ball, shooter, dx, dy, speed, 90 + power * 130);
  world.stats.shots[shooter.team] += 1;
  world.scorer = shooter;
  kickSound(power);
  spawnGrass(world, world.ball.x, world.ball.y);
}

/** A pass along the ground to a teammate. */
export function passTo(world, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  kickBall(world.ball, from, dx, dy, BALL.passSpeed, 0);
  kickSound(0.4);
}

/** A goal: score, banner, confetti, crowd roar and the celebration freeze. */
function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.conceded = scoringTeam === 'home' ? 'away' : 'home';
  world.crowd = 1;
  world.shake = 14;
  const name = TEAMS[scoringTeam].name.toUpperCase();
  showBanner(world, 'GOAL!', `${name}  ${world.score.home} — ${world.score.away}`, '#ffd94d', MATCH.goalPauseSeconds);
  spawnConfetti(world);
  crowdCheer(MATCH.goalPauseSeconds);
  whistleSound(1);
  world.phase = 'goal';
  world.phaseTimer = MATCH.goalPauseSeconds;
  if (world.goldenGoal) {
    // Golden goal ends the match at once.
    world.phaseTimer = Math.min(world.phaseTimer, 1.6);
    world.goldenGoal = false;
    world.clock = 0;
    world.afterGoalEnd = true;
  }
}

/** Confetti over the goal that was just scored in. */
function spawnConfetti(world) {
  const gx = world.score.home > world.score.away ? PITCH.width - 60 : 60;
  for (let i = 0; i < 130; i++) {
    world.particles.push({
      x: gx + (Math.random() - 0.5) * 160,
      y: PITCH.height / 2 + (Math.random() - 0.5) * 160,
      vx: (Math.random() - 0.5) * 90,
      vy: 40 + Math.random() * 120,
      life: 1.6 + Math.random() * 0.8,
      maxLife: 2.4,
      size: 3 + Math.random() * 4,
      color: ['#ffd94d', '#e8442e', '#2b6fe3', '#ffffff', '#7CFC9A'][i % 5],
    });
  }
}

function spawnGrass(world, x, y) {
  for (let i = 0; i < 8; i++) {
    world.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 120,
      vy: -20 - Math.random() * 60,
      life: 0.4,
      maxLife: 0.4,
      size: 2 + Math.random() * 2,
      color: '#2f7a3c',
    });
  }
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
    pt.life -= dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
}

/** Idle drift on the menu / goal screens: players hold a loose shape. */
function idleDrift(world, dt) {
  for (const key of ['home', 'away']) {
    for (const p of world.teams[key].players) {
      movePlayerToward(p, p.homeX, p.homeY, PLAYER.maxSpeed * 0.4, dt);
    }
  }
}

/** The DOM scoreboard above the canvas: score, clock, half and hints. */
export function syncScoreboard(world) {
  const set = (id, text) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  };
  set('score-home', String(world.score.home));
  set('score-away', String(world.score.away));
  if (world.goldenGoal) {
    set('match-clock', 'GG');
    set('match-half', 'GOLDEN GOAL');
  } else {
    const s = Math.max(0, Math.ceil(world.clock));
    set('match-clock', `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`);
    set('match-half', world.phase === 'fulltime' ? 'FULL TIME' : world.t < MATCH.halftimeAtSeconds ? '1ST HALF' : '2ND HALF');
  }
  const hint = document.getElementById('match-hint');
  if (hint) {
    const text =
      world.phase === 'menu'
        ? 'Click or press Enter to kick off'
        : world.phase === 'fulltime'
          ? 'Press R or Enter to play again'
          : world.phase === 'paused'
            ? 'Paused — press P to resume'
            : world.auto
              ? 'Demo mode — both teams AI controlled'
              : 'WASD move · SPACE shoot · Click / X pass · SHIFT sprint';
    if (hint.textContent !== text) hint.textContent = text;
  }
  const charge = document.getElementById('shot-power');
  if (charge) charge.style.width = `${Math.round(world.charge * 100)}%`;
}
