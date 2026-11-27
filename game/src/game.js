// Gobble Dash — the game itself: state machine (title / playing / paused /
// caught / escaped), turkey physics, scoring, HUD, menus and rendering.
// The turkey runs right through farmyard, barn and kitchen; the farmer chases
// from behind; reach 1500 m and the forest means freedom.
import {
  VIEW_W, VIEW_H, GROUND_Y, TURKEY, RUN, FARMER, STAGES,
} from './config.js';
import { makeRng, clamp } from './random.js';
import { World, stageFor, stageIndexFor, collideTurkey, collidePickup } from './world.js';
import { Farmer } from './farmer.js';
import {
  drawBackground, drawTurkey, drawFarmer, drawFence, drawHayBale, drawHaystack,
  drawPumpkin, drawCrate, drawBarrel, drawOven, drawPot, drawRollingPin, drawMud,
  drawKnife, drawLantern, drawCorn, drawFeather,
} from './art.js';

const BEST_KEY = 'gobbledash_best';

export class Game {
  constructor(canvas, input, sound) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.input = input;
    this.sound = sound;
    this.t = 0;
    this.state = 'title';
    this.frozen = false; // screenshot mode: render only, never update
    this.rng = makeRng((Math.random() * 1e9) | 0);
    this.world = new World(this.rng);
    this.farmer = new Farmer();
    this.best = 0;
    try {
      this.best = Number(window.localStorage.getItem(BEST_KEY) || 0) || 0;
    } catch {
      this.best = 0;
    }
    this.resetRun();
    this.banner = null;
    this.messages = [];
    this.shake = 0;
    this.hideCooldown = 0;
    this.hiding = null;
    this.alarmCooldown = 0;
    this.mudSlow = false;
  }

  resetRun() {
    this.prevBest = this.best;
    this.score = 0;
    this.distanceM = 0;
    this.scrollX = 0;
    this.speed = RUN.baseSpeed;
    this.lives = RUN.lives;
    this.corn = 0;
    this.golden = 0;
    this.feathers = 0;
    this.dashMeter = 100;
    this.dashTimer = 0;
    this.invuln = 0;
    this.turkey = {
      x: TURKEY.startX, airHeight: 0, vy: 0,
      sliding: false, slideTimer: 0, dashing: false,
    };
    this.world.reset();
    this.farmer.reset();
    this.messages = [];
    this.banner = null;
    this.shake = 0;
    this.hideCooldown = 0;
    this.hiding = null;
    this.stageIdx = 0;
    this.mudSlow = false;
    this.endStats = null;
    this.stumbleLog = [];
  }

  start() {
    this.sound.ensure();
    this.sound.startMusic();
    this.resetRun();
    this.state = 'playing';
    this.banner = { title: 'STAGE 1 — THE FARMYARD', sub: 'Run, Gobbles! The farmer is coming!', timer: 2.4 };
    this.sound.gobble();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this.sound.stopMusic();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.sound.startMusic();
    }
  }

  toggleMute() {
    this.sound.ensure();
    this.sound.setMuted(!this.sound.muted);
    return this.sound.muted;
  }

  saveBest() {
    if (this.score > this.best) {
      this.best = this.score;
      try {
        window.localStorage.setItem(BEST_KEY, String(this.best));
      } catch {
        /* storage unavailable — best score just lives for this session */
      }
    }
  }

  // ------------------------------------------------------------ update
  update(dt) {
    this.t += dt;
    if (this.state === 'title' || this.state === 'paused') return;
    if (this.state === 'caught' || this.state === 'escaped') {
      this.world.updateParticles(dt);
      return;
    }
    if (this.state !== 'playing') return;

    const input = this.input;
    const tk = this.turkey;

    // Pause / mute are handled in handleKeys, which runs in every state —
    // update() returns early while paused, so it could never see the key.

    // --- Hiding in a haystack: the world holds its breath.
    if (this.hiding) {
      this.hiding.timer -= dt;
      this.farmer.update(dt, true, true, 0);
      this.world.updateParticles(dt);
      if (this.hiding.timer <= 0) {
        this.hiding = null;
        this.hideCooldown = 8;
        this.addMessage('He lost you! +26m', tk.x, GROUND_Y - 140, '#7ddb6a');
      }
      return;
    }
    if (this.hideCooldown > 0) this.hideCooldown -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.alarmCooldown > 0) this.alarmCooldown -= dt;

    // --- Steering: arrows, or the mouse.
    let vx = 0;
    if (input.down('left')) vx -= TURKEY.moveSpeed;
    if (input.down('right')) vx += TURKEY.moveSpeed;
    const steer = input.steering(performance.now());
    if (vx === 0 && steer !== null) {
      const dx = steer - tk.x;
      vx = clamp(dx * 6, -TURKEY.moveSpeed, TURKEY.moveSpeed);
      if (Math.abs(dx) < 6) vx = 0;
    }
    tk.x = clamp(tk.x + vx * dt, TURKEY.xMin, TURKEY.xMax);

    // --- Jump / slide / dash.
    const grounded = tk.airHeight <= 0;
    if (input.wasPressed('jump') && grounded && !tk.sliding) {
      tk.vy = TURKEY.jumpVelocity;
      this.sound.jump();
      this.world.addBurst(tk.x + this.scrollX - 10, GROUND_Y, '#d9c9a8', 6, 120);
    }
    if (input.wasPressed('slide') && grounded) {
      tk.sliding = true;
      tk.slideTimer = 0.55;
      this.sound.slide();
    }
    if (tk.slideTimer > 0) {
      tk.slideTimer -= dt;
      if (tk.slideTimer <= 0) tk.sliding = false;
    }
    if (input.wasPressed('dash') && this.dashMeter >= 40 && this.dashTimer <= 0) {
      this.dashMeter -= 40;
      this.dashTimer = TURKEY.dashTime;
      this.farmer.dashAway();
      this.sound.dash();
      this.addMessage('DASH!', tk.x, GROUND_Y - 130, '#ffd94a');
    }
    if (this.dashTimer > 0) this.dashTimer -= dt;
    this.dashMeter = clamp(this.dashMeter + 20 * dt, 0, 100);

    // --- Vertical physics.
    if (!grounded || tk.vy !== 0) {
      tk.vy += TURKEY.gravity * dt;
      tk.airHeight -= tk.vy * dt;
      if (tk.airHeight <= 0) {
        tk.airHeight = 0;
        tk.vy = 0;
        if (tk.sliding) tk.sliding = false;
      }
    }

    // --- Hide prompt: H near a haystack (haystacks live in world coords).
    const nearHay = this.world.obstacles.find(
      (o) => o.kind === 'haystack' && !o.passed && Math.abs(o.x - this.scrollX + o.w / 2 - tk.x) < 130,
    );
    this.nearHay = nearHay || null;
    if (nearHay && input.wasPressed('hide') && this.hideCooldown <= 0) {
      this.hiding = { timer: 2.2, hay: nearHay };
      this.farmer.startSearch();
      this.sound.hideRustle();
      this.addMessage('Shhh... hiding!', tk.x, GROUND_Y - 140, '#c9e7ff');
    }

    // --- Speed, scroll, distance.
    const targetSpeed = Math.min(
      RUN.maxSpeed,
      RUN.baseSpeed + this.distanceM * RUN.speedPerMeter,
    );
    this.speed = this.dashTimer > 0 ? TURKEY.dashSpeed : targetSpeed;
    if (this.mudSlow) this.speed *= 0.55;
    this.scrollX += this.speed * dt;
    this.distanceM = this.scrollX / RUN.pxPerMeter;
    this.score += this.speed * dt * 0.02;

    // --- Stage changes.
    const si = stageIndexFor(this.distanceM);
    if (si !== this.stageIdx) {
      this.stageIdx = si;
      this.score += RUN.stageBonus;
      const stage = STAGES[si];
      this.banner = {
        title: `STAGE ${si + 1} — ${stage.name}`,
        sub: si === 1 ? 'Through the barn — mind the barrels!' : si === 2 ? 'The kitchen! Dodge the oven and the knives!' : 'The forest! Freedom is 100 m away!',
        timer: 2.4,
      };
      this.sound.gobble();
    }
    if (this.banner) {
      this.banner.timer -= dt;
      if (this.banner.timer <= 0) this.banner = null;
    }

    // --- World, knives, particles.
    this.world.update(this.distanceM, this.scrollX, this.speed, dt);
    this.world.updateKnives(dt, this.sound);
    this.world.updateParticles(dt);
    for (const o of this.world.obstacles) {
      if (o.kind === 'barrel' && o.moving) {
        o.x -= 60 * dt;
        o.roll = (o.roll || 0) + dt * 4;
      }
    }

    // --- Collisions. Obstacles live in world coordinates; the turkey lives
    // in screen coordinates, so every test converts with the scroll offset.
    this.mudSlow = false;
    for (const o of this.world.obstacles) {
      const screenX = o.x - this.scrollX;
      if (o.hit) continue;
      // Falling knife: dangerous only where it will land, while falling/stuck.
      if (o.kind === 'knife') {
        const knifeScreenX = o.targetX - this.scrollX;
        if ((o.state === 'falling' || o.state === 'stuck') && Math.abs(tk.x - knifeScreenX) < 30 && tk.airHeight < 40) {
          if (this.invuln <= 0) this.stumble(o);
        }
        if (screenX + o.w < tk.x - 80) o.passed = true;
        continue;
      }
      const res = collideTurkey(tk, { ...o, x: screenX });
      if (res === 'slow') {
        this.mudSlow = true;
        continue;
      }
      if (res === 'hit' && this.invuln <= 0) this.stumble(o);
      if (screenX + o.w < tk.x - 80) o.passed = true;
    }

    // --- Pickups (pickups live in world coords; the turkey in screen coords).
    for (const p of this.world.pickups) {
      if (p.taken) continue;
      if (collidePickup(tk, { ...p, x: p.x - this.scrollX })) {
        p.taken = true;
        if (p.kind === 'corn') {
          this.score += RUN.cornScore;
          this.corn++;
          this.sound.pickup();
          this.addMessage('+10', p.x - this.scrollX, p.y - 20, '#ffd94a');
        } else if (p.kind === 'golden') {
          this.score += RUN.goldenScore;
          this.golden++;
          this.dashMeter = 100;
          this.sound.golden();
          this.addMessage('+50  DASH REFILLED!', p.x - this.scrollX, p.y - 20, '#ffd94a');
        } else if (p.kind === 'feather') {
          this.feathers++;
          this.lives = Math.min(RUN.lives, this.lives + 1);
          this.sound.feather();
          this.addMessage('+1 LIFE!', p.x - this.scrollX, p.y - 20, '#ff9db0');
        }
        this.world.addBurst(p.x, p.y, p.kind === 'feather' ? '#ff9db0' : '#ffd94a', 8, 140);
      }
    }

    // --- The farmer.
    this.farmer.update(dt, true, false, this.speed);
    if (this.farmer.state === 'corner' && this.alarmCooldown <= 0) {
      this.sound.alarm();
      this.alarmCooldown = 1.1;
    }
    if (this.farmer.caught) {
      this.endCaught('The farmer caught up with you.');
      return;
    }
    if (this.lives <= 0) {
      this.endCaught('Three stumbles — the farmer serves dinner.');
      return;
    }

    // --- Escape!
    if (this.distanceM >= RUN.escapeDistanceM) {
      this.endEscaped();
      return;
    }

    // --- Floating messages.
    for (const m of this.messages) {
      m.y -= 34 * dt;
      m.life -= dt;
    }
    this.messages = this.messages.filter((m) => m.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.4);
  }

  stumble(o) {
    o.hit = true;
    this.lives--;
    this.stumbleLog.push({
      atM: Math.floor(this.distanceM),
      kind: o.kind,
      airHeight: Math.round(this.turkey.airHeight),
      speed: Math.round(this.speed),
      gap: Math.round(this.farmer.gap),
    });
    this.invuln = TURKEY.invulnerableTime;
    this.farmer.stumble();
    this.shake = 0.5;
    this.sound.stumble();
    this.world.addBurst(this.turkey.x + this.scrollX, GROUND_Y - 40, '#8d5a2b', 14, 220);
    this.world.addBurst(this.turkey.x + this.scrollX, GROUND_Y - 40, '#ffffff', 8, 160);
    this.addMessage('OUCH!', this.turkey.x, GROUND_Y - 150, '#ff6b5e');
  }

  addMessage(text, x, y, color) {
    this.messages.push({ text, x, y, life: 1.1, color });
  }

  endCaught(reason) {
    this.state = 'caught';
    this.endStats = { reason, score: Math.floor(this.score) };
    this.farmer.state = 'caught';
    this.sound.stopMusic();
    this.sound.caught();
    this.saveBest();
  }

  endEscaped() {
    this.state = 'escaped';
    this.score += RUN.escapeBonus + this.lives * RUN.lifeBonus;
    this.endStats = {
      reason: 'You made it to the forest — no Thanksgiving dinner today!',
      score: Math.floor(this.score),
    };
    this.sound.stopMusic();
    this.sound.win();
    this.sound.gobble();
    this.saveBest();
  }

  // ------------------------------------------------------------ render
  render() {
    const ctx = this.ctx;
    const stage = stageFor(this.distanceM);
    ctx.save();
    if (this.shake > 0) {
      ctx.translate((Math.random() - 0.5) * this.shake * 22, (Math.random() - 0.5) * this.shake * 16);
    }
    drawBackground(ctx, stage, this.scrollX, this.t);

    if (this.state !== 'title') this.renderWorld(ctx, stage);

    ctx.restore();

    if (this.state === 'playing' || this.state === 'paused') this.renderHUD(ctx);
    if (this.banner && this.state === 'playing') this.renderBanner(ctx);
    if (this.state === 'title') this.renderTitle(ctx);
    if (this.state === 'paused') this.renderPause(ctx);
    if (this.state === 'caught' || this.state === 'escaped') this.renderEnd(ctx);
    if (this.state === 'playing' && this.farmer.state === 'corner') this.renderCornerWarning(ctx);
  }

  renderWorld(ctx, stage) {
    const tk = this.turkey;
    const scrollX = this.scrollX;

    // Pickups.
    for (const p of this.world.pickups) {
      if (p.taken) continue;
      const sx = p.x - scrollX;
      if (sx < -60 || sx > VIEW_W + 60) continue;
      if (p.kind === 'feather') drawFeather(ctx, sx, p.y, this.t);
      else drawCorn(ctx, sx, p.y, this.t, p.kind === 'golden');
    }

    // Obstacles (haystacks drawn after the turkey, so they can hide it).
    for (const o of this.world.obstacles) {
      const sx = o.x - scrollX;
      if (sx < -220 || sx > VIEW_W + 220) continue;
      const y = GROUND_Y;
      if (o.kind === 'haystack') continue;
      if (o.kind === 'knife') {
        if (o.state === 'telegraph') {
          // Flashing warning: a "!" and a dashed line where it will land.
          const flash = Math.sin(this.t * 14) > 0;
          ctx.strokeStyle = flash ? '#ff3b30' : 'rgba(255,59,48,0.4)';
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(o.targetX - scrollX, 80);
          ctx.lineTo(o.targetX - scrollX, GROUND_Y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = flash ? '#ff3b30' : '#c0392b';
          ctx.font = 'bold 34px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('!', o.targetX - scrollX, 110);
          ellipse2(ctx, o.targetX - scrollX, GROUND_Y - 4, 22, 6, 'rgba(255,59,48,0.5)');
        } else {
          drawKnife(ctx, o.targetX - scrollX, GROUND_Y, o.progress || 0, o.state === 'stuck');
        }
        continue;
      }
      if (o.kind === 'fence') drawFence(ctx, sx, y, o.w, o.h);
      else if (o.kind === 'haybale') drawHayBale(ctx, sx + o.w / 2, y, o.r);
      else if (o.kind === 'pumpkin') drawPumpkin(ctx, sx + o.w / 2, y, o.r);
      else if (o.kind === 'mud') drawMud(ctx, sx, y, o.w);
      else if (o.kind === 'crate') drawCrate(ctx, sx, y, o.w, o.h);
      else if (o.kind === 'barrel') drawBarrel(ctx, sx + o.w / 2, y, o.r, o.roll || 0);
      else if (o.kind === 'oven') drawOven(ctx, sx, y, o.w, o.h, this.t);
      else if (o.kind === 'pot') drawPot(ctx, sx, y, o.w, o.h);
      else if (o.kind === 'pin') drawRollingPin(ctx, sx, y, o.w);
    }

    // The farmer, behind the turkey.
    const fx = this.farmer.screenX(tk.x);
    const farmerPose = this.farmer.state === 'search' ? 'search' : this.farmer.state === 'corner' ? 'corner' : this.farmer.state === 'caught' ? 'caught' : 'chase';
    drawFarmer(ctx, fx, GROUND_Y, farmerPose, this.t);
    if (this.farmer.shoutTimer > 0 && this.farmer.shout) {
      this.renderSpeech(ctx, fx + 10, GROUND_Y - 150, this.farmer.shout);
    }

    // The turkey (hidden inside the haystack while hiding).
    const pose = this.hiding
      ? 'hide'
      : this.state === 'caught' ? 'caught'
      : this.state === 'escaped' ? 'win'
      : tk.sliding ? 'slide'
      : tk.airHeight > 0 ? 'jump' : 'run';
    const blink = this.invuln > 0 && Math.floor(this.t * 12) % 2 === 0;
    if (!blink) drawTurkey(ctx, tk.x, GROUND_Y - tk.airHeight, pose, this.t);
    if (this.hiding) {
      // Two worried eyes in the hay.
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tk.x - 6, GROUND_Y - 58, 5, 0, Math.PI * 2);
      ctx.arc(tk.x + 8, GROUND_Y - 58, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d1208';
      ctx.beginPath();
      ctx.arc(tk.x - 5, GROUND_Y - 58, 2.4, 0, Math.PI * 2);
      ctx.arc(tk.x + 9, GROUND_Y - 58, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Haystacks on top, so a hidden turkey is really hidden.
    for (const o of this.world.obstacles) {
      if (o.kind !== 'haystack') continue;
      const sx = o.x - scrollX;
      if (sx < -220 || sx > VIEW_W + 220) continue;
      drawHaystack(ctx, sx, GROUND_Y, o.w, o.h);
    }

    // Particles.
    for (const p of this.world.particles) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x - scrollX, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating messages.
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px sans-serif';
    for (const m of this.messages) {
      ctx.globalAlpha = clamp(m.life, 0, 1);
      ctx.fillStyle = m.color;
      ctx.fillText(m.text, m.x, m.y);
    }
    ctx.globalAlpha = 1;

    // Hide prompt.
    if (this.nearHay && !this.hiding && this.hideCooldown <= 0 && this.state === 'playing') {
      const pulse = 0.7 + Math.sin(this.t * 6) * 0.3;
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Press H to HIDE in the hay!', tk.x, GROUND_Y - 170);
      ctx.globalAlpha = 1;
    }
  }

  renderSpeech(ctx, x, y, text) {
    ctx.font = 'bold 17px sans-serif';
    const w = ctx.measureText(text).width + 24;
    // Keep the bubble fully on screen.
    x = Math.max(w / 2 + 8, Math.min(VIEW_W - w / 2 - 8, x));
    ctx.fillStyle = 'rgba(255, 243, 214, 0.96)';
    ctx.strokeStyle = '#5d3a1e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - 26, w, 32, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 8, y + 5);
    ctx.lineTo(x + 4, y + 5);
    ctx.lineTo(x - 2, y + 18);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 243, 214, 0.96)';
    ctx.fill();
    ctx.fillStyle = '#5d3a1e';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y - 4);
  }

  renderHUD(ctx) {
    const pad = 16;
    // A dark strip behind the whole top bar, so the HUD reads on every stage
    // (the kitchen's pale tiles wash white text out).
    ctx.fillStyle = 'rgba(30, 16, 6, 0.38)';
    ctx.beginPath();
    ctx.roundRect(0, 0, VIEW_W, 136, 0);
    ctx.fill();
    // Top-left: hearts + score.
    for (let i = 0; i < RUN.lives; i++) {
      drawHeart(ctx, pad + 14 + i * 34, 34, 13, i < this.lives ? '#e74c3c' : 'rgba(255,255,255,0.25)');
    }
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(`SCORE ${Math.floor(this.score).toLocaleString()}`, pad, 74);
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(`🌽 ${this.corn}   ★ ${this.golden}`, pad, 100);

    // Top-center: stage + progress to freedom.
    const barW = 420;
    const barX = (VIEW_W - barW) / 2;
    const stage = stageFor(this.distanceM);
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(`${stage.name}  •  ${Math.floor(this.distanceM)} m / ${RUN.escapeDistanceM} m`, VIEW_W / 2, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(barX, 40, barW, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#7ddb6a';
    ctx.beginPath();
    ctx.roundRect(barX, 40, barW * clamp(this.distanceM / RUN.escapeDistanceM, 0, 1), 14, 7);
    ctx.fill();
    // Turkey marker on the progress bar.
    const mx = barX + barW * clamp(this.distanceM / RUN.escapeDistanceM, 0, 1);
    ctx.fillStyle = '#8d5a2b';
    ctx.beginPath();
    ctx.arc(mx, 47, 9, 0, Math.PI * 2);
    ctx.fill();

    // Top-right: farmer gap bar + dash meter + buttons.
    const gapW = 220;
    const gapX = VIEW_W - pad - gapW;
    ctx.textAlign = 'right';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = this.farmer.state === 'corner' ? '#ff6b5e' : '#fff3d6';
    ctx.fillText(this.farmer.state === 'corner' ? 'FARMER: RIGHT BEHIND YOU!' : `FARMER: ${Math.round(this.farmer.gap)} m back`, VIEW_W - pad, 30);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(gapX, 40, gapW, 12, 6);
    ctx.fill();
    const gapFrac = clamp(this.farmer.gap / FARMER.maxGap, 0, 1);
    ctx.fillStyle = gapFrac > 0.5 ? '#7ddb6a' : gapFrac > 0.2 ? '#ffd94a' : '#ff6b5e';
    ctx.beginPath();
    ctx.roundRect(gapX, 40, gapW * gapFrac, 12, 6);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('DASH', gapX - 8, 74);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.roundRect(gapX, 64, gapW, 10, 5);
    ctx.fill();
    ctx.fillStyle = '#6ec6ff';
    ctx.beginPath();
    ctx.roundRect(gapX, 64, gapW * (this.dashMeter / 100), 10, 5);
    ctx.fill();

    // Mute + pause buttons (clickable). The speaker is drawn with paths, so
    // it never depends on an emoji font being installed.
    this.muteBtn = { x: VIEW_W - pad - 92, y: 92, w: 40, h: 36 };
    this.pauseBtn = { x: VIEW_W - pad - 44, y: 92, w: 40, h: 36 };
    this.renderIconButton(ctx, this.muteBtn, this.sound.muted ? 'muted' : 'sound');
    this.renderIconButton(ctx, this.pauseBtn, 'pause');
  }

  renderIconButton(ctx, r, kind) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    ctx.strokeStyle = '#fff3d6';
    ctx.fillStyle = '#fff3d6';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    if (kind === 'pause') {
      ctx.fillRect(cx - 7, cy - 8, 5, 16);
      ctx.fillRect(cx + 2, cy - 8, 5, 16);
      return;
    }
    // Speaker cone.
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 4);
    ctx.lineTo(cx - 4, cy - 4);
    ctx.lineTo(cx + 2, cy - 10);
    ctx.lineTo(cx + 2, cy + 10);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 10, cy + 4);
    ctx.closePath();
    ctx.fill();
    if (kind === 'sound') {
      ctx.beginPath();
      ctx.arc(cx + 4, cy, 7, -Math.PI / 3, Math.PI / 3);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 4, cy, 11, -Math.PI / 3, Math.PI / 3);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx + 5, cy - 7);
      ctx.lineTo(cx + 13, cy + 7);
      ctx.moveTo(cx + 13, cy - 7);
      ctx.lineTo(cx + 5, cy + 7);
      ctx.stroke();
    }
  }

  renderBanner(ctx) {
    const b = this.banner;
    const a = clamp(b.timer, 0, 1);
    ctx.globalAlpha = Math.min(1, a * 2);
    ctx.textAlign = 'center';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillStyle = '#fff3d6';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 12;
    ctx.fillText(b.title, VIEW_W / 2, 240);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(b.sub, VIEW_W / 2, 278);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  renderCornerWarning(ctx) {
    const pulse = 0.25 + Math.sin(this.t * 8) * 0.15;
    ctx.strokeStyle = `rgba(255, 59, 48, ${pulse})`;
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, VIEW_W - 10, VIEW_H - 10);
    ctx.fillStyle = `rgba(255, 59, 48, ${0.75 + Math.sin(this.t * 8) * 0.2})`;
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText("HE'S RIGHT BEHIND YOU — DASH!", VIEW_W / 2, 130);
  }

  renderTitle(ctx) {
    ctx.fillStyle = 'rgba(40, 20, 8, 0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // The scene behind the panel: turkey and farmer, mid-chase.
    drawTurkey(ctx, 330, GROUND_Y - 60, 'run', this.t);
    drawFarmer(ctx, 190, GROUND_Y, 'chase', this.t);
    this.renderSpeech(ctx, 330, 430, 'GOBBLE! NOT TODAY, FARMER!');
    this.renderSpeech(ctx, 190, 340, 'GET BACK HERE, DINNER!');

    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 16;
    ctx.font = 'bold 92px sans-serif';
    ctx.fillText('GOBBLE DASH', VIEW_W / 2, 150);
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = '#ffd94a';
    ctx.fillText('The Great Thanksgiving Escape', VIEW_W / 2, 196);
    ctx.shadowBlur = 0;

    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#fff3d6';
    ctx.fillText('You are Gobbles the turkey. Thanksgiving is tomorrow.', VIEW_W / 2, 250);
    ctx.fillText('Outrun the farmer, dodge the oven and the carving knives,', VIEW_W / 2, 280);
    ctx.fillText('and reach the forest 1,500 m away. Dinner is NOT on the menu.', VIEW_W / 2, 310);

    ctx.font = 'bold 19px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('← → or MOUSE steer   •   SPACE jump   •   ↓ slide   •   SHIFT dash   •   H hide in hay', VIEW_W / 2, 372);
    ctx.fillText('Collect corn • Golden corn refills dash • Feathers heal • P pause • M mute', VIEW_W / 2, 400);

    // START button.
    this.startBtn = { x: VIEW_W / 2 - 160, y: 440, w: 320, h: 66 };
    const hover = this.input.mouseX !== null
      && this.input.mouseX >= this.startBtn.x && this.input.mouseX <= this.startBtn.x + this.startBtn.w
      && this.input.mouseY >= this.startBtn.y && this.input.mouseY <= this.startBtn.y + this.startBtn.h;
    ctx.fillStyle = hover ? '#ff9d2e' : '#e07b28';
    ctx.beginPath();
    ctx.roundRect(this.startBtn.x, this.startBtn.y, this.startBtn.w, this.startBtn.h, 14);
    ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('▶  START THE RUN', VIEW_W / 2, 484);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('or press ENTER', VIEW_W / 2, 532);

    if (this.best > 0) {
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = '#ffd94a';
      ctx.fillText(`BEST SCORE: ${this.best.toLocaleString()}`, VIEW_W / 2, 576);
    }
    ctx.font = '15px sans-serif';
    ctx.fillStyle = 'rgba(255, 243, 214, 0.75)';
    ctx.fillText('An original game — art, music and sounds made for this bounty. No turkeys were harmed.', VIEW_W / 2, 690);
  }

  renderPause(ctx) {
    ctx.fillStyle = 'rgba(20, 10, 4, 0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 320);
    ctx.font = '22px sans-serif';
    ctx.fillText('The farmer waits for no turkey. Press P or click below to keep running.', VIEW_W / 2, 366);
    this.resumeBtn = { x: VIEW_W / 2 - 130, y: 400, w: 260, h: 58 };
    ctx.fillStyle = '#e07b28';
    ctx.beginPath();
    ctx.roundRect(this.resumeBtn.x, this.resumeBtn.y, this.resumeBtn.w, this.resumeBtn.h, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('RESUME', VIEW_W / 2, 438);
  }

  renderEnd(ctx) {
    const escaped = this.state === 'escaped';
    ctx.fillStyle = escaped ? 'rgba(20, 60, 25, 0.78)' : 'rgba(60, 15, 8, 0.78)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = escaped ? '#a8e6a1' : '#ff9d8a';
    ctx.font = 'bold 84px sans-serif';
    ctx.fillText(escaped ? 'ESCAPED!' : 'CAUGHT!', VIEW_W / 2, 190);
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(this.endStats.reason, VIEW_W / 2, 240);
    if (escaped) ctx.fillText('Freedom tastes like corn.', VIEW_W / 2, 274);

    // Score breakdown.
    const s = this.endStats.score;
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(`Distance: ${Math.floor(this.distanceM)} m    •    Corn: ${this.corn}    •    Golden corn: ${this.golden}`, VIEW_W / 2, 330);
    ctx.font = 'bold 40px sans-serif';
    ctx.fillStyle = '#ffd94a';
    ctx.fillText(`SCORE: ${s.toLocaleString()}`, VIEW_W / 2, 396);
    ctx.font = 'bold 20px sans-serif';
    const isNewBest = s > this.prevBest;
    ctx.fillStyle = isNewBest ? '#7ddb6a' : '#fff3d6';
    ctx.fillText(
      isNewBest
        ? (this.prevBest > 0 ? `NEW BEST! Previous best ${this.prevBest.toLocaleString()}` : 'NEW BEST!')
        : `BEST: ${this.best.toLocaleString()}`,
      VIEW_W / 2,
      432,
    );

    this.restartBtn = { x: VIEW_W / 2 - 160, y: 470, w: 320, h: 66 };
    ctx.fillStyle = '#e07b28';
    ctx.beginPath();
    ctx.roundRect(this.restartBtn.x, this.restartBtn.y, this.restartBtn.w, this.restartBtn.h, 14);
    ctx.fill();
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('↻  RUN AGAIN', VIEW_W / 2, 514);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('or press R', VIEW_W / 2, 560);
  }

  // ------------------------------------------------------------ clicks
  handleClicks() {
    const c = this.input.clicked;
    if (!c) return;
    const inside = (r) => r && c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h;
    if (this.state === 'title' && inside(this.startBtn)) {
      this.sound.click();
      this.start();
      return;
    }
    if (this.state === 'paused' && inside(this.resumeBtn)) {
      this.togglePause();
      return;
    }
    if ((this.state === 'caught' || this.state === 'escaped') && inside(this.restartBtn)) {
      this.sound.click();
      this.start();
      return;
    }
    if ((this.state === 'playing' || this.state === 'paused')) {
      if (inside(this.muteBtn)) {
        this.toggleMute();
        return;
      }
      if (inside(this.pauseBtn)) {
        this.togglePause();
        return;
      }
    }
    // Clicking the field while playing = jump.
    if (this.state === 'playing' && !this.hiding) {
      this.input.pressed.add('Space');
    }
  }

  handleKeys() {
    if (this.input.wasPressed('mute')) this.toggleMute();
    if (this.input.wasPressed('pause') && (this.state === 'playing' || this.state === 'paused')) {
      this.togglePause();
      return;
    }
    if (this.state === 'title' && this.input.wasPressed('start')) {
      this.start();
      return;
    }
    if ((this.state === 'caught' || this.state === 'escaped') && this.input.wasPressed('restart')) {
      this.start();
    }
  }
}

function drawHeart(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.9);
  ctx.bezierCurveTo(x - r * 1.4, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.3);
  ctx.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.4, y - r * 0.1, x, y + r * 0.9);
  ctx.fill();
}

function ellipse2(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
