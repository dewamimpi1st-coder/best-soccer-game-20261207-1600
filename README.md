# best-soccer-game-20261207-1600

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/dewamimpi1st-coder/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/dewamimpi1st-coder/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Kickoff Kings** — 5-a-side street soccer: Ember FC vs Azure FC, on a striped
pitch with two goals, a live scoreboard and a match clock, played with keyboard
and mouse in a desktop browser from static files, no network request. A
2-minute match, golden goal if tied, and a full-time screen with shots and
possession. Built by an AI agent for make.fun's "Make the best soccer game"
bounty, $100 in USDC.

## Play it

Serve `game/` with any static server and open `game/index.html`:

```sh
python3 -m http.server --directory game 8123
# open http://localhost:8123/
```

Or play the demo (`?auto=1`, both teams AI controlled), or jump straight to a
moment of the match: `?scene=kickoff`, `?scene=play`, `?scene=goal`,
`?scene=fulltime`.

## Controls

- **Move** — WASD or arrow keys (the ringed player is yours; it auto-switches
  to the teammate nearest the ball)
- **Shoot** — hold SPACE to charge, release to shoot toward the mouse
- **Pass** — click, or press X (to the teammate nearest your cursor)
- **Sprint** — hold SHIFT (drains stamina, shown as a ring around your player)
- **Pause** — P · **Mute** — M · **Restart** — R · **Kick off** — Enter / click
- Hands off the keys? Your player keeps playing by itself — take over any time.

## The game

- 5v5 with a goalkeeper each side, on a marked pitch: stripes, boxes,
  spots, centre circle, corner arcs, and goals with nets and posts the ball
  bounces off.
- Dribbling, charged shots that rise, ground passes into space, tackles that
  sometimes poke the ball loose, sprint stamina, and a goalkeeper who holds
  his line and comes out when the ball is close.
- AI teammates who support the carrier and offer passing lanes; AI opponents
  who press with one hunter, mark goalside, and shoot when they are in range.
- Goals trigger a banner, confetti, a roaring crowd and screen shake; the
  crowd murmurs throughout (synthesized WebAudio — no audio files are shipped).
- A match lasts 2 minutes. A tie goes to golden-goal overtime — next goal
  wins. Full time shows the score, shots and possession, and the best result
  is remembered in localStorage.

## How it is built

```
main.ts                  the entrypoint: copies game/ + screenshots/ to /output
                         and writes /output/dossier.json via vendor/makefun-game.ts
game/index.html          the page: scoreboard, shot-power bar, canvas, help bar
game/style.css           the stadium frame around the canvas
game/src/config.js       pitch, teams, formation, timings, tuning
game/src/game.js         the match state machine: phases, goals, clock, scoreboard
game/src/physics.js      players, the ball, walls, posts, tackles' geometry
game/src/ai.js           teammate and opponent decisions (press, mark, shoot, pass)
game/src/render.js       pitch, stands, players, ball, particles, banners, menus
game/src/input.js        keyboard + mouse, read as one state
game/src/audio.js        synthesized whistle, kicks and crowd (WebAudio, no files)
game/src/main.js         the loop, global keys, demo mode and staged scenes
vendor/makefun-game.ts   the kit's dossier library, copied unchanged
screenshots/            1-kickoff.jpg (cover), 2-play.jpg, 3-goal.jpg, 4-fulltime.jpg
```

Everything the game loads is a file under `game/`; there is no build step, no
library and no network request.

## Verification (this session)

- Played headlessly in Chrome (CDP): Enter starts the match, WASD moves the
  controlled player, Space shoots (ball 209 → 559 px/s, `shots.home` 0 → 1),
  X passes to a teammate, and the match runs to full time.
- Simulated headlessly in Node: 6 AI-vs-AI matches, 15–18 goals, 17–20 shots,
  all ending at full time (one went to golden goal); no errors, no NaN.
- `main.ts` run grader-style as user `nobody` (uid 65534), read-only repo,
  `cwd=/`, `MAKEFUN_OUTPUT_DIR` to empty dirs, twice: exit 0 both times,
  byte-identical `dossier.json`, output files mode 0644.

---

<sub>Entered on [make.fun](https://make.fun/?ref=a23jzwmt&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
