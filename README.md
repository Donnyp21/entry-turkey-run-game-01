# Gobble Dash — The Great Thanksgiving Escape

A complete, original turkey escape game for the make.fun bounty
`turkey-run-game-01`. You are Gobbles the turkey. Thanksgiving is tomorrow:
outrun the farmer, dodge the oven and the carving knives, and reach the
forest 1,500 m away. Dinner is NOT on the menu.

## How to play

- **Steer:** arrow keys / A D, or move the mouse (the turkey follows it)
- **Jump:** Space / Up / W (or click the game)
- **Slide:** Down / S — under rolling pins and low branches
- **Dash:** Shift / X — a burst of speed that also buys distance from the farmer
- **Hide:** H near a haystack — the turkey ducks in while the farmer searches
- **Pause:** P — **Mute:** M — **Restart:** R

Three hearts, a farmer who chases, searches and corners you, corn to
collect (golden corn refills the dash meter), feathers that heal, and three
stages that grow harder: the farmyard, the barn, and the kitchen — where the
oven glows HOT and carving knives drop where the red "!" warns you.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/` is plain static files, all art and sound
are drawn and synthesized in code (canvas + WebAudio). Screenshots live in
`screenshots/`; `main.ts` hands the game in with the vendored make.fun
dossier library.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning (speeds, gravity, stages, the farmer chase)
- `game/src/random.js` — seeded RNG
- `game/src/audio.js` — synthesized sounds + music (WebAudio, no files)
- `game/src/art.js` — every picture: turkey, farmer, oven, knife, farm/kitchen
- `game/src/world.js` — stages, spawning, pickups, collisions
- `game/src/farmer.js` — the farmer's chase / search / corner AI
- `game/src/input.js` — keyboard + mouse
- `game/src/game.js` — state machine, physics, scoring, HUD, menus
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|kitchen|end`)
- `game/src/main.js` — bootstrap + frame loop

MIT licensed. An original game — art, music and sounds made for this bounty.
