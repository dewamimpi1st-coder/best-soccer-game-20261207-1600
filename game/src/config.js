// Kickoff Kings — configuration: pitch, teams, timings and tuning.
// One file, one job: every number the game balances lives here.

export const PITCH = {
  width: 960,
  height: 600,
  goalDepth: 28,
  goalHalf: 62, // half-height of the goal mouth
  lineWidth: 3,
};

export const MATCH = {
  durationSeconds: 120, // a 2-minute match; a tie goes to golden-goal overtime
  goalPauseSeconds: 2.4, // celebration freeze after a goal
  kickoffPauseSeconds: 0.9, // "KICK OFF" beat before play resumes
  halftimeAtSeconds: 60, // purely a label: 1st half / 2nd half
};

export const TEAMS = {
  home: {
    key: 'home',
    name: 'Ember FC',
    short: 'EMB',
    shirt: '#e8442e',
    shirtDark: '#a92a1c',
    shorts: '#ffffff',
    skin: ['#f2c89b', '#c98d5f', '#8a5a3b', '#f2c89b', '#c98d5f'],
    attacks: 1, // attacks the right-hand goal
  },
  away: {
    key: 'away',
    name: 'Azure FC',
    short: 'AZU',
    shirt: '#2b6fe3',
    shirtDark: '#1c4aa8',
    shorts: '#ffffff',
    skin: ['#f2c89b', '#8a5a3b', '#c98d5f', '#f2c89b', '#c98d5f'],
    attacks: -1, // attacks the left-hand goal
  },
};

// Roles: [role, home x, home y] in pitch coordinates (home attacks right).
// The away team mirrors these positions across the centre line.
export const FORMATION = [
  { role: 'GK', x: 52, y: 300 },
  { role: 'DF', x: 235, y: 175 },
  { role: 'DF', x: 235, y: 425 },
  { role: 'MF', x: 430, y: 300 },
  { role: 'FW', x: 590, y: 300 },
];

export const PLAYER = {
  radius: 13,
  maxSpeed: 232,
  sprintSpeed: 302,
  accel: 1500,
  staminaMax: 100,
  staminaSprintDrain: 34, // per second while sprinting
  staminaRegen: 20, // per second while not sprinting
  tackleRange: 18,
  tackleCooldown: 1.5, // seconds between steal attempts
  dribbleTouch: 26, // how far ahead of the carrier the ball sits
  controlRadius: 26, // pick up the ball inside this range
};

export const BALL = {
  radius: 7,
  friction: 0.55, // velocity lost per second (exponential-ish)
  stopSpeed: 12,
  passSpeed: 400,
  shotMinSpeed: 430,
  shotMaxSpeed: 760,
  chargeSeconds: 0.7, // hold Space this long for a full-power shot
};

export const AI = {
  reactionSeconds: 0.12, // how often the AI re-picks its target
  pressSpeed: 215, // the presser chases a little slower than a sprinting player
  shootRange: 340, // shoot when this close to the goal mouth
  shootAngle: 0.45, // ...and roughly in front of it (cosine of the angle)
  passUnderPressure: 95, // pass when an opponent is this close
  keeperRush: 130, // goalkeeper comes out this far from his line
};

// Deterministic seed for the staged screenshot scenes (?scene=...).
export const SCENE_SEED = 20261207;
