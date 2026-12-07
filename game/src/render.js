// Kickoff Kings — render: everything drawn on the canvas.
// One file, one job: pitch, players, ball, particles and overlays.
// The HUD scoreboard lives in the DOM (index.html); this file draws the game.

import { BALL, PITCH, PLAYER } from './config.js';
import { clamp } from './physics.js';

/** Draw the whole scene for one frame. */
export function render(ctx, world) {
  ctx.save();
  if (world.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawStands(ctx, world);
  drawPitch(ctx, world);
  drawGoals(ctx);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
  drawBanner(ctx, world);
  if (world.phase === 'menu') drawMenu(ctx, world);
  if (world.phase === 'fulltime') drawFulltime(ctx, world);
  if (world.phase === 'paused') drawPaused(ctx);
}

/** The crowd: two stands of coloured dots that bounce when excited. */
function drawStands(ctx, world) {
  ctx.fillStyle = '#1d3a24';
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
  const excite = world.crowd; // 0 calm .. 1 roaring
  for (const y0 of [14, PITCH.height - 26]) {
    for (let x = 16; x < PITCH.width - 8; x += 15) {
      const jump = excite > 0.15 ? Math.abs(Math.sin(world.t * 9 + x * 0.35)) * excite * 7 : 0;
      const hue = (x * 7 + y0) % 3;
      ctx.fillStyle = hue === 0 ? '#f5d76e' : hue === 1 ? '#e8e8e8' : '#7fb3e8';
      ctx.beginPath();
      ctx.arc(x, y0 + 8 - jump, 4.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Mown stripes, touchlines, boxes, spots and the centre circle. */
function drawPitch(ctx, world) {
  const x0 = 30;
  const y0 = 44;
  const w = PITCH.width - 60;
  const h = PITCH.height - 88;
  // Stripes.
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3d9b4f' : '#358a45';
    ctx.fillRect(x0 + (w / 10) * i, y0, w / 10 + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = PITCH.lineWidth;
  ctx.strokeRect(x0, y0, w, h);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.width / 2, y0);
  ctx.lineTo(PITCH.width / 2, y0 + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes and spots.
  for (const side of [0, 1]) {
    const bx = side === 0 ? x0 : PITCH.width - x0;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(Math.min(bx, bx + dir * 118), PITCH.height / 2 - 108, 118, 216);
    ctx.strokeRect(Math.min(bx, bx + dir * 52), PITCH.height / 2 - 62, 52, 124);
    ctx.beginPath();
    ctx.arc(bx + dir * 82, PITCH.height / 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Corner arcs (quarter-circles, inside the pitch).
    const corners =
      side === 0
        ? [
            { x: bx, y: y0, a0: 0, a1: Math.PI / 2 },
            { x: bx, y: y0 + h, a0: -Math.PI / 2, a1: 0 },
          ]
        : [
            { x: bx, y: y0, a0: Math.PI / 2, a1: Math.PI },
            { x: bx, y: y0 + h, a0: Math.PI, a1: (Math.PI * 3) / 2 },
          ];
    for (const c of corners) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 10, c.a0, c.a1);
      ctx.stroke();
    }
  }
  // Subtle vignette so the action reads at a glance.
  const g = ctx.createRadialGradient(480, 300, 260, 480, 300, 640);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
}

/** Goals with posts and a net grid, left (away attacks) and right (home attacks). */
function drawGoals(ctx) {
  const top = PITCH.height / 2 - PITCH.goalHalf;
  const bot = PITCH.height / 2 + PITCH.goalHalf;
  for (const side of [0, 1]) {
    const gx = side === 0 ? 30 : PITCH.width - 30;
    const dir = side === 0 ? -1 : 1;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(Math.min(gx, gx + dir * PITCH.goalDepth), top, PITCH.goalDepth, bot - top);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let y = top; y <= bot; y += 12) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx + dir * PITCH.goalDepth, y);
      ctx.stroke();
    }
    for (let x = 0; x <= PITCH.goalDepth; x += 12) {
      ctx.beginPath();
      ctx.moveTo(gx + dir * x, top);
      ctx.lineTo(gx + dir * x, bot);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 3, top - 3, 6, 6);
    ctx.fillRect(gx - 3, bot - 3, 6, 6);
    ctx.fillRect(gx - 2, top, 4, bot - top);
  }
}

/** All ten players: shadow, shirt, number, facing tick, control ring. */
function drawPlayers(ctx, world) {
  const all = [...world.teams.home.players, ...world.teams.away.players];
  // Sort by y so nearer players draw over farther ones.
  all.sort((a, b) => a.y - b.y);
  for (const p of all) {
    const team = world.teams[p.team].def;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(p.x + 2, p.y + 9, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Control ring under the human-controlled player, stamina arc around it.
    if (world.controlled === p) {
      ctx.strokeStyle = '#ffd94d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = p.stamina > 30 ? '#7CFC9A' : '#ff7847';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.radius + 10, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * p.stamina) / 100);
      ctx.stroke();
      // Aim line toward the mouse while the player has the ball.
      if (world.ball.owner === p && world.input.mouseSeen) {
        ctx.strokeStyle = 'rgba(255,217,77,0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(world.input.mouseX, world.input.mouseY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // Shirt.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.shirtDark;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Head.
    ctx.fillStyle = p.skin;
    ctx.beginPath();
    ctx.arc(p.x + p.face * 2, p.y - 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.index + 1), p.x, p.y + 5);
  }
}

/** The ball: shadow, white body, black patches, and a trail at speed. */
function drawBall(ctx, world) {
  const b = world.ball;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 260) {
    ctx.strokeStyle = `rgba(255,255,255,${clamp(speed / 1400, 0.1, 0.45)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(b.x - (b.vx / speed) * 26, b.y - (b.vy / speed) * 26);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  const lift = b.z * 0.55;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 6, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = b.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(b.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(b.x - 2, by - 1, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(b.x + 3, by + 2, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

/** Grass kick-ups and goal confetti. */
function drawParticles(ctx, world) {
  for (const pt of world.particles) {
    const a = clamp(pt.life / pt.maxLife, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

/** Centre banner: GOAL!, KICK OFF, GOLDEN GOAL, FULL TIME flashes. */
function drawBanner(ctx, world) {
  if (!world.banner) return;
  const a = clamp(world.bannerLife / 0.25, 0, 1) * clamp(world.bannerLife / world.bannerMax, 0, 1);
  ctx.save();
  ctx.globalAlpha = clamp(a, 0, 1);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText(world.banner, PITCH.width / 2, 205);
  ctx.fillStyle = world.bannerColor || '#ffd94d';
  ctx.fillText(world.banner, PITCH.width / 2, 205);
  if (world.bannerSub) {
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeText(world.bannerSub, PITCH.width / 2, 255);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(world.bannerSub, PITCH.width / 2, 255);
  }
  ctx.restore();
}

function drawMenu(ctx, world) {
  overlay(ctx, 'rgba(8,20,12,0.72)');
  centreText(ctx, 'KICKOFF KINGS', 150, '900 68px system-ui, sans-serif', '#ffd94d');
  centreText(ctx, '5-a-side street soccer  ·  Ember FC vs Azure FC', 205, '600 21px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'First to the final whistle wins — 2 minutes, golden goal if tied.', 238, '500 17px system-ui, sans-serif', '#cfe8d2');
  const lines = [
    'MOVE   WASD or Arrow keys',
    'SHOOT   Hold SPACE to charge, release to shoot toward the mouse',
    'PASS   Click, or press X — to the teammate nearest your cursor',
    'SPRINT   Hold SHIFT (drains stamina, shown as a ring)',
    'PAUSE   P    ·    MUTE   M    ·    RESTART   R',
  ];
  lines.forEach((line, i) => centreText(ctx, line, 300 + i * 30, '600 18px system-ui, sans-serif', '#eaf5ec'));
  centreText(ctx, world.auto ? 'DEMO MODE — both teams are AI controlled' : 'Click or press ENTER to kick off', 480, '700 22px system-ui, sans-serif', '#ffd94d');
  centreText(ctx, 'Tip: pass into space, then sprint past your marker and shoot across the keeper.', 525, '500 15px system-ui, sans-serif', '#9dc4a4');
  centreText(ctx, 'Hands off the keys? Your player keeps playing by itself — take over any time.', 550, '500 15px system-ui, sans-serif', '#9dc4a4');
  if (world.best) {
    centreText(ctx, `Best result: ${world.best}`, 560, '600 15px system-ui, sans-serif', '#ffffff');
  }
}

function drawFulltime(ctx, world) {
  overlay(ctx, 'rgba(8,20,12,0.66)');
  const hs = world.score.home;
  const as = world.score.away;
  const result = hs > as ? 'EMBER FC WIN!' : as > hs ? 'AZURE FC WIN!' : 'IT’S A DRAW';
  centreText(ctx, 'FULL TIME', 170, '900 58px system-ui, sans-serif', '#ffd94d');
  centreText(ctx, result, 225, '800 28px system-ui, sans-serif', '#ffffff');
  centreText(ctx, `Ember FC  ${hs}  —  ${as}  Azure FC`, 285, '800 34px system-ui, sans-serif', '#ffffff');
  centreText(ctx, `Shots   Ember ${world.stats.shots.home}  ·  Azure ${world.stats.shots.away}`, 335, '600 18px system-ui, sans-serif', '#eaf5ec');
  centreText(ctx, `Possession   Ember ${world.stats.possession.home}%  ·  Azure ${world.stats.possession.away}%`, 365, '600 18px system-ui, sans-serif', '#eaf5ec');
  centreText(ctx, 'Press R or ENTER to play again', 430, '700 20px system-ui, sans-serif', '#ffd94d');
}

function drawPaused(ctx) {
  overlay(ctx, 'rgba(8,20,12,0.55)');
  centreText(ctx, 'PAUSED', 290, '900 52px system-ui, sans-serif', '#ffffff');
  centreText(ctx, 'Press P to resume', 340, '600 18px system-ui, sans-serif', '#cfe8d2');
}

function overlay(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, PITCH.width, PITCH.height);
}

function centreText(ctx, text, y, font, color) {
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.strokeText(text, PITCH.width / 2, y);
  ctx.fillStyle = color;
  ctx.fillText(text, PITCH.width / 2, y);
}
