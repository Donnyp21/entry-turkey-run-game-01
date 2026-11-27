// The world the turkey runs through: stage bands, obstacle and pickup
// spawning, and the collision tests. Everything scrolls left; the turkey's
// screen x only moves when the player steers it.
import { GROUND_Y, RUN, SPAWN, STAGES } from './config.js';
import { clamp } from './random.js';

export function stageFor(distanceM) {
  for (const s of STAGES) {
    if (distanceM >= s.from && distanceM < s.to) return s;
  }
  return STAGES[STAGES.length - 1];
}

export function stageIndexFor(distanceM) {
  for (let i = 0; i < STAGES.length; i++) {
    if (distanceM >= STAGES[i].from && distanceM < STAGES[i].to) return i;
  }
  return STAGES.length - 1;
}

// One obstacle: { kind, x, w, h, ... } in world pixels, x = left edge.
// kinds: fence, haybale, pumpkin, mud, crate, barrel, oven, pot, pin,
//        haystack (hide spot), knife (falling, telegraphed)
export function makeObstacle(kind, x, rng) {
  const base = { kind, x, passed: false, hit: false };
  switch (kind) {
    case 'fence':
      return { ...base, w: 60, h: 74, jump: true };
    case 'haybale':
      return { ...base, w: 56, h: 56, jump: true, r: 28 };
    case 'pumpkin':
      return { ...base, w: 56, h: 44, jump: true, r: 30 };
    case 'mud':
      return { ...base, w: 130, h: 12, slow: true };
    case 'crate':
      return { ...base, w: 60, h: 64, jump: true };
    case 'barrel':
      return { ...base, w: 56, h: 56, jump: true, r: 28, roll: 0, moving: true };
    case 'oven':
      return { ...base, w: 120, h: 92, jump: true };
    case 'pot':
      return { ...base, w: 70, h: 52, jump: true };
    case 'pin':
      return { ...base, w: 120, h: 30, slide: true };
    case 'haystack':
      return { ...base, w: 96, h: 84, hide: true };
    case 'knife':
      return {
        ...base, w: 26, h: 60, falling: true,
        state: 'telegraph', timer: 0.7, progress: 0, stuck: false,
        targetX: x, warn: rng ? rng.next() : 0.5,
      };
    default:
      return { ...base, w: 60, h: 60, jump: true };
  }
}

function pickKind(stageIdx, rng) {
  const roll = rng.next();
  if (stageIdx === 0) {
    if (roll < 0.3) return 'fence';
    if (roll < 0.55) return 'haybale';
    if (roll < 0.75) return 'pumpkin';
    if (roll < 0.9) return 'mud';
    return 'fence';
  }
  if (stageIdx === 1) {
    if (roll < 0.3) return 'crate';
    if (roll < 0.55) return 'barrel';
    if (roll < 0.72) return 'haybale';
    if (roll < 0.86) return 'pin';
    return 'mud';
  }
  if (stageIdx === 2) {
    if (roll < 0.3) return 'oven';
    if (roll < 0.55) return 'pot';
    if (roll < 0.72) return 'pin';
    if (roll < 0.86) return 'crate';
    return 'oven';
  }
  if (roll < 0.4) return 'fence';
  if (roll < 0.7) return 'haybale';
  return 'pumpkin';
}

export class World {
  constructor(rng) {
    this.rng = rng;
    this.obstacles = [];
    this.pickups = [];
    this.particles = [];
    this.nextSpawnX = 1400;
    this.lastStage = 0;
  }

  reset() {
    this.obstacles = [];
    this.pickups = [];
    this.particles = [];
    this.nextSpawnX = 1400;
    this.lastStage = 0;
  }

  // Spawn patterns ahead of the turkey as the world scrolls.
  update(distanceM, scrollX, speed, dt) {
    const stageIdx = stageIndexFor(distanceM);
    const spawnAt = scrollX + 1500;
    while (this.nextSpawnX < spawnAt) {
      const x = this.nextSpawnX;
      const group = this.rng.next();
      if (group < SPAWN.tripleChance && stageIdx > 0) {
        this.obstacles.push(makeObstacle(pickKind(stageIdx, this.rng), x, this.rng));
        this.obstacles.push(makeObstacle(pickKind(stageIdx, this.rng), x + 240, this.rng));
        this.obstacles.push(makeObstacle(pickKind(stageIdx, this.rng), x + 480, this.rng));
      } else if (group < SPAWN.tripleChance + SPAWN.doubleChance) {
        this.obstacles.push(makeObstacle(pickKind(stageIdx, this.rng), x, this.rng));
        this.obstacles.push(makeObstacle(pickKind(stageIdx, this.rng), x + 250, this.rng));
      } else {
        this.obstacles.push(makeObstacle(pickKind(stageIdx, this.rng), x, this.rng));
      }
      // A haystack hide-spot shows up now and then.
      if (this.rng.chance(SPAWN.haystackChance)) {
        this.obstacles.push(makeObstacle('haystack', x + this.rng.range(220, 420), this.rng));
      }
      // Kitchen: a falling carving knife joins the pattern.
      if (stageIdx === 2 && this.rng.chance(SPAWN.knifeChance)) {
        const kx = x + this.rng.range(60, 320);
        this.obstacles.push(makeObstacle('knife', kx, this.rng));
      }
      // Corn trails between obstacles: ground-level corn anyone can grab,
      // and one golden corn up high that takes a jump.
      if (this.rng.chance(SPAWN.cornRunChance)) {
        const n = this.rng.int(3, 5);
        const cx = x + this.rng.range(40, 160);
        const golden = this.rng.chance(SPAWN.goldenChance);
        for (let i = 0; i < n; i++) {
          this.pickups.push({
            kind: golden && i === 2 ? 'golden' : 'corn',
            x: cx + i * 46,
            y: golden && i === 2 ? GROUND_Y - 150 : GROUND_Y - 70 - (i % 2) * 22,
            taken: false,
          });
        }
      }
      if (this.rng.chance(SPAWN.featherChance)) {
        this.pickups.push({ kind: 'feather', x: x + this.rng.range(80, 260), y: GROUND_Y - 150, taken: false });
      }
      const gap = this.rng.range(SPAWN.minGapPx, SPAWN.maxGapPx) * clamp(1.15 - stageIdx * 0.12, 0.8, 1.15);
      this.nextSpawnX += gap;
    }
    // Cull what scrolled far behind.
    const behind = scrollX - 400;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > behind);
    this.pickups = this.pickups.filter((p) => p.x > behind && !p.taken);
    this.lastStage = stageIdx;
  }

  // Falling knives: telegraph, then drop, then stick in the ground.
  updateKnives(dt, sound) {
    for (const o of this.obstacles) {
      if (o.kind !== 'knife') continue;
      if (o.state === 'telegraph') {
        o.timer -= dt;
        if (o.timer <= 0) {
          o.state = 'falling';
          o.progress = 0;
          if (sound) sound.knifeWhizz();
        }
      } else if (o.state === 'falling') {
        o.progress += dt / 0.22;
        if (o.progress >= 1) {
          o.state = 'stuck';
          o.stuck = true;
          if (sound) sound.knifeThud();
        }
      }
    }
  }

  addBurst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80,
        life: 0.5 + Math.random() * 0.4, max: 0.9, color,
        size: 2 + Math.random() * 4,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }
}

// Turkey hitbox vs one obstacle. Returns 'hit' | 'slow' | null.
// Sliding under a 'slide' obstacle is safe; jumping clears 'jump' ones.
export function collideTurkey(turkey, o) {
  const tx = turkey.x - 23;
  const tw = 46;
  const th = turkey.sliding ? 34 : 60;
  const ty = GROUND_Y - th - turkey.airHeight;
  const ox = o.x;
  const ow = o.w;
  const oy = GROUND_Y - o.h;
  const oh = o.h;
  if (tx + tw < ox + 6 || tx > ox + ow - 6) return null;
  if (ty + th < oy + 18 || ty > oy + oh) return null;
  if (o.slow) return 'slow';
  if (o.hide) return null;
  if (o.falling) return null;
  if (o.slide && turkey.sliding) return null;
  return 'hit';
}

export function collidePickup(turkey, p) {
  const dx = p.x - turkey.x;
  const dy = p.y - (GROUND_Y - 40 - turkey.airHeight);
  return Math.abs(dx) < 44 && Math.abs(dy) < 52;
}
