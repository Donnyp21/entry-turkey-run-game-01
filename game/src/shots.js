// Screenshot mode: deterministic scenes for the entry's screenshots.
// ?shot=start    title screen
// ?shot=play     mid-run in the farmyard (HUD, farmer chasing, obstacles, corn)
// ?shot=kitchen  mid-run in the kitchen (oven, falling knife, corner warning)
// ?shot=end      the ESCAPED end screen
// Each mode seeds the world, plays a fixed number of frames so the scene is a
// real moment of the game, then freezes it. The page sets window.__shotReady.
import { GROUND_Y, RUN } from './config.js';
import { makeRng } from './random.js';
import { makeObstacle } from './world.js';
import { World } from './world.js';

export function applyShot(game, params) {
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || 7);
  game.sound.muted = true;
  game.rng = makeRng(seed);
  game.world = new World(game.rng);
  game.resetRun();

  if (shot === 'start') {
    game.state = 'title';
    game.t = 1.4;
    game.render();
    return 'start';
  }

  if (shot === 'play') {
    stagePlay(game, 320, seed);
    return 'play';
  }

  if (shot === 'kitchen') {
    stagePlay(game, 1150, seed);
    return 'kitchen';
  }

  if (shot === 'end') {
    stagePlay(game, 1480, seed);
    game.state = 'escaped';
    game.score = 2480;
    game.distanceM = 1500;
    game.corn = 24;
    game.golden = 3;
    game.farmer.shout = '';
    game.farmer.shoutTimer = 0;
    game.endStats = {
      reason: 'You made it to the forest — no Thanksgiving dinner today!',
      score: 2480,
    };
    game.saveBest();
    game.render();
    return 'end';
  }

  return null;
}

// Build a believable mid-run moment: start a real run with a fixed seed,
// place a hand-set pattern ahead of the turkey, then step the simulation a
// fixed number of frames so positions, particles and the farmer are natural.
function stagePlay(game, distanceM, seed) {
  game.state = 'playing';
  game.distanceM = distanceM;
  game.scrollX = distanceM * RUN.pxPerMeter;
  game.world.nextSpawnX = game.scrollX + 900;
  game.t = 2.0;
  game.score = Math.floor(distanceM * 1.6) + 180;

  // Hand-set pattern so the shot always shows the good stuff.
  const sx = game.scrollX;
  const isKitchen = distanceM >= 1000;
  game.world.obstacles = [];
  game.world.pickups = [];
  if (isKitchen) {
    game.world.obstacles.push(makeObstacle('oven', sx + 620, game.rng));
    game.world.obstacles.push(makeObstacle('pot', sx + 860, game.rng));
    game.world.obstacles.push(makeObstacle('pin', sx + 1080, game.rng));
    const knife = makeObstacle('knife', sx + 480, game.rng);
    knife.state = 'telegraph';
    knife.timer = 0.55;
    game.world.obstacles.push(knife);
    game.farmer.gap = 13;
    game.farmer.state = 'corner';
  } else {
    game.world.obstacles.push(makeObstacle('fence', sx + 560, game.rng));
    game.world.obstacles.push(makeObstacle('haybale', sx + 760, game.rng));
    game.world.obstacles.push(makeObstacle('pumpkin', sx + 940, game.rng));
    game.world.obstacles.push(makeObstacle('haystack', sx + 1120, game.rng));
    game.world.obstacles.push(makeObstacle('mud', sx + 420, game.rng));
    game.farmer.gap = 42;
    game.farmer.state = 'chase';
  }
  for (let i = 0; i < 4; i++) {
    game.world.pickups.push({ kind: 'corn', x: sx + 300 + i * 46, y: GROUND_Y - 75, taken: false });
  }
  game.world.pickups.push({ kind: 'golden', x: sx + 700, y: GROUND_Y - 150, taken: false });

  // Step the sim so the turkey is mid-jump and the scene feels alive.
  game.turkey.airHeight = 0;
  game.turkey.vy = -1080;
  for (let i = 0; i < 26; i++) {
    game.t += 1 / 60;
    if (game.turkey.vy !== 0 || game.turkey.airHeight > 0) {
      game.turkey.vy += 2600 / 60;
      game.turkey.airHeight -= game.turkey.vy / 60;
      if (game.turkey.airHeight <= 0) {
        game.turkey.airHeight = 0;
        game.turkey.vy = 0;
      }
    }
  }
  game.farmer.shout = isKitchen ? "HE'S RIGHT BEHIND YOU!" : 'GET BACK HERE, DINNER!';
  game.farmer.shoutTimer = 99;
  game.render();
}
