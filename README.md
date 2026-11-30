# Emberfall Hollow

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/ZhaoMakefun/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/ZhaoMakefun/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete original 2D survival game, built for the make.fun
best-survival-game bounty. Static files only — serve `game/` with any
static HTTP server and open `game/index.html` in a desktop browser.

## The game

You are a lone wanderer in a forest hollow. Gather by day, endure the
night.

- **Gather** — chop pines for wood, break rocks for stone, pick berries,
  mushrooms and flint (hold `E` near a node).
- **Survive** — health, hunger and warmth all drain; hunger and cold eat
  your health when they run out. Eat berries and mushrooms, or cook them
  at a campfire for a real meal.
- **Craft** (`C`) — campfire (wolves will not cross its glow), torch,
  spear, lean-to shelter (rest nearby to mend wounds), roast berries and
  meat, bandages.
- **Threat** — gloomwolves hunt after dark. A lit torch keeps them at
  arm's length; a spear drives them off. A slain wolf leaves meat.
- **World** — a seeded forest clearing with a pond, flowers and rain.
  The day-night cycle changes what is safe: noon is for gathering,
  midnight is for the fire.
- **Sound** — every effect is synthesised live in WebAudio: chopping,
  pickups, growls, fire crackle, wind and rain. `M` mutes.

Controls: `WASD`/arrows move · `E` gather / feed the fire ·
`SPACE` or click swing the spear · `1–0` select the hotbar · `F` use the
selected item · `C` craft · `R` restart after death.

Screenshots are staged with `?shot=day|night|craft|storm`, which puts the
same seeded world into one fixed moment for a real render.

## The entry program

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` into `MAKEFUN_OUTPUT_DIR` (default `/output`) and writes
`/output/dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
Copies run in sorted order and modes are normalised (0644 files, 0755
directories), so two runs write byte-identical output:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page; loads `src/main.js` as a module.
- `game/src/` — one job per file: `main.js` (loop and state),
  `world.js` (seeded generation), `player.js` (movement, needs,
  gathering), `wolves.js` (night threat), `craft.js` (items, recipes),
  `render.js` (all drawing, lighting, HUD), `audio.js` (synth sound),
  `input.js` (keyboard and mouse), `rng.js` (seeded randomness),
  `shots.js` (deterministic screenshot states).
- `screenshots/` — 3–4 real renders of the game in a browser.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `LICENSE` — MIT.
