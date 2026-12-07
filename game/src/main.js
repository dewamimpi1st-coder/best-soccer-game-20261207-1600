// Kickoff Kings — bootstrap: the game loop, the pause/mute keys, and the
// staged scenes (?scene=kickoff|play|goal|fulltime) that set up a fixed,
// deterministic moment of the match for screenshots. A scene is the real
// game running from a fixed state, not a picture: the loop keeps playing it.

import { SCENE_SEED } from './config.js';
import { createInput } from './input.js';
import { createWorld, endMatch, mulberry32, setupKickoff, startMatch, syncScoreboard, update } from './game.js';
import { render } from './render.js';
import { ensureAudio, toggleMute } from './audio.js';
import { PITCH } from './config.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const input = createInput(canvas);
const world = createWorld(input, { auto: params.get('auto') === '1' });
// A debug handle: lets a test page (or the player) inspect the live match.
window.__kickoffKings = world;

// Global keys: pause, mute, restart. The game loop reads the rest.
window.addEventListener('keydown', (e) => {
  ensureAudio();
  if (e.code === 'KeyM') {
    const muted = toggleMute();
    const el = document.getElementById('mute-state');
    if (el) el.textContent = muted ? 'Muted (M)' : 'Sound on (M)';
  }
  if (e.code === 'KeyP' && (world.phase === 'play' || world.phase === 'paused')) {
    if (world.phase === 'play') {
      world.phaseBeforePause = 'play';
      world.phase = 'paused';
    } else {
      world.phase = world.phaseBeforePause;
    }
  }
  if (e.code === 'KeyR' && world.phase !== 'menu') startMatch(world);
  if (e.code === 'Enter' && (world.phase === 'menu' || world.phase === 'fulltime')) startMatch(world);
});
canvas.addEventListener('mousedown', () => ensureAudio());
canvas.addEventListener('touchstart', () => ensureAudio(), { passive: true });

// --- staged scenes ---------------------------------------------------------
// Each scene starts a real match, then freezes it at a fixed moment with
// fixed positions, so a screenshot is a render of the game's own code.

function applyScene(scene) {
  const rng = mulberry32(SCENE_SEED);
  startMatch(world);
  if (scene === 'kickoff') {
    // Kickoff, just as the whistle blows: the banner is up, teams in shape.
    setupKickoff(world, 'home');
    return;
  }
  if (scene === 'play') {
    // Mid-second-half: Ember lead 1-0, their forward drives at the box.
    world.score = { home: 1, away: 0 };
    world.clock = 74;
    world.t = 46;
    world.phase = 'play';
    world.banner = null;
    const fw = world.teams.home.players[4];
    fw.x = 640;
    fw.y = 320;
    world.ball.owner = fw;
    world.ball.x = fw.x + 20;
    world.ball.y = fw.y;
    const mf = world.teams.home.players[3];
    mf.x = 520;
    mf.y = 210;
    const df = world.teams.away.players[1];
    df.x = 700;
    df.y = 300;
    const df2 = world.teams.away.players[2];
    df2.x = 690;
    df2.y = 420;
    const gk = world.teams.away.players[0];
    gk.x = PITCH.width - 58;
    gk.y = 310;
    world.controlled = fw;
    return;
  }
  if (scene === 'goal') {
    // The moment after Ember's second goal: banner, confetti, roaring crowd.
    world.score = { home: 2, away: 1 };
    world.clock = 38;
    world.t = 82;
    world.phase = 'goal';
    world.phaseTimer = 2.4;
    world.conceded = 'away';
    world.banner = 'GOAL!';
    world.bannerSub = 'EMBER FC  2 — 1';
    world.bannerColor = '#ffd94d';
    world.bannerLife = 2.4;
    world.bannerMax = 2.4;
    world.crowd = 1;
    world.shake = 0;
    world.ball.x = PITCH.width + 14;
    world.ball.y = PITCH.height / 2 - 10;
    world.ball.owner = null;
    // Scorers celebrate by the goal they just scored in; the beaten side
    // holds its shape in its own half, clearing the banner's centre.
    const home = world.teams.home.players;
    const away = world.teams.away.players;
    home[4].x = 830; home[4].y = 250;
    home[3].x = 790; home[3].y = 350;
    home[2].x = 700; home[2].y = 210;
    home[1].x = 700; home[1].y = 400;
    home[0].x = 90; home[0].y = 300;
    away[4].x = 480; away[4].y = 300;
    away[3].x = 560; away[3].y = 180;
    away[2].x = 640; away[2].y = 460;
    away[1].x = 760; away[1].y = 300;
    away[0].x = PITCH.width - 58; away[0].y = 320;
    world.controlled = home[4];
    for (let i = 0; i < 130; i++) {
      world.particles.push({
        x: PITCH.width - 60 + (rng() - 0.5) * 260,
        y: PITCH.height / 2 + (rng() - 0.5) * 220,
        vx: (rng() - 0.5) * 90,
        vy: 40 + rng() * 120,
        life: 1.6 + rng() * 0.8,
        maxLife: 2.4,
        size: 3 + rng() * 4,
        color: ['#ffd94d', '#e8442e', '#2b6fe3', '#ffffff', '#7CFC9A'][i % 5],
      });
    }
    return;
  }
  if (scene === 'fulltime') {
    // Full time: Ember win 3-2, stats filled in, restart prompt showing.
    world.score = { home: 3, away: 2 };
    world.clock = 0;
    world.t = 120;
    world.phase = 'fulltime';
    world.banner = null;
    endMatch(world);
    world.stats.shots = { home: 11, away: 8 };
    world.stats.possession = { home: 54, away: 46 };
    // Forwards back to their formation spots, clear of the result text.
    world.teams.home.players[4].x = 590;
    world.teams.home.players[4].y = 300;
    world.teams.away.players[4].x = 370;
    world.teams.away.players[4].y = 300;
  }
}

const scene = params.get('scene');
if (scene) {
  applyScene(scene);
  syncScoreboard(world); // scenes freeze the loop, so sync the HUD once here
} else if (world.auto) {
  world.phaseTimer = 0.6; // demo mode kicks off on its own
}

// --- the loop ---------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  // Scenes freeze the clock: the picture stays the moment it was staged.
  if (!scene) update(world, dt);
  render(ctx, world);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
