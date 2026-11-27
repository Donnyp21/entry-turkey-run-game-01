// Gobble Dash — tuning constants. One place for every number that decides
// how the game feels: speeds, gravity, stages, spawning and the farmer chase.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 600;

export const TURKEY = {
  xMin: 120,
  xMax: 560,
  startX: 260,
  runWidth: 62,
  runHeight: 64,
  slideHeight: 34,
  moveSpeed: 520,
  jumpVelocity: -1080,
  gravity: 2600,
  dashSpeed: 900,
  dashTime: 0.45,
  dashCooldown: 2.2,
  invulnerableTime: 1.5,
};

export const RUN = {
  escapeDistanceM: 1500,
  pxPerMeter: 50,
  baseSpeed: 300,
  speedPerMeter: 0.14,
  maxSpeed: 640,
  lives: 3,
  cornScore: 10,
  goldenScore: 50,
  stageBonus: 250,
  escapeBonus: 1000,
  lifeBonus: 150,
};

// The farmer's chase, in metres of gap behind the turkey.
export const FARMER = {
  startGap: 60,
  maxGap: 120,
  passiveGain: 0.9, // metres per second he closes on his own
  farGain: 2.6, // extra closing speed when the gap is huge (keeps tension)
  farThreshold: 90,
  stumbleLoss: 18, // gap lost when the turkey trips
  dashGain: 12, // gap won by one dash
  hideGain: 26, // gap won by a successful haystack hide
  cornerThreshold: 16, // below this he is right behind you
  searchTime: 2.4, // seconds he sniffs around a haystack
};

// Stages: name, distance band in metres, palette key and spawn flavour.
export const STAGES = [
  {
    name: 'THE FARMYARD',
    from: 0,
    to: 500,
    sky: ['#ffd9a0', '#ff9d5c'],
    ground: '#b5773a',
    grass: '#7fae4c',
    flavour: 'farmyard',
  },
  {
    name: 'THE BARN',
    from: 500,
    to: 1000,
    sky: ['#8a5a33', '#5d3a1e'],
    ground: '#6e4a26',
    grass: '#c9a227',
    flavour: 'barn',
  },
  {
    name: 'THE KITCHEN',
    from: 1000,
    to: 1400,
    sky: ['#f7e8c8', '#e8b96a'],
    ground: '#a8583c',
    grass: '#8a4b2d',
    flavour: 'kitchen',
  },
  {
    name: 'THE FOREST EDGE',
    from: 1400,
    to: 1500,
    sky: ['#bfe8a8', '#5da85a'],
    ground: '#4c7a3f',
    grass: '#3e6b34',
    flavour: 'forest',
  },
];

export const SPAWN = {
  minGapPx: 380,
  maxGapPx: 780,
  doubleChance: 0.22,
  tripleChance: 0.08,
  haystackChance: 0.16,
  cornRunChance: 0.55,
  goldenChance: 0.08,
  featherChance: 0.05,
  knifeChance: 0.5, // kitchen only: a falling knife joins the pattern
};

export const KEYS = {
  jump: ['Space', 'ArrowUp', 'KeyW'],
  slide: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  dash: ['ShiftLeft', 'ShiftRight', 'KeyX'],
  hide: ['KeyH', 'KeyE'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  restart: ['KeyR'],
  start: ['Enter', 'Space'],
};
