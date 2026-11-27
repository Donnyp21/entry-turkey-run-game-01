// All sound is synthesized with WebAudio — no audio files, nothing fetched.
// A tiny jaunty music loop plus one-shot effects for jump, pickup, stumble,
// the farmer alarm, hiding, winning and getting caught.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.muted = false;
    this.musicTimer = null;
    this.musicStep = 0;
    // Original autumn jig, C major pentatonic-ish, 16 steps a bar.
    this.melody = [
      523, 0, 659, 784, 659, 523, 587, 0,
      659, 0, 784, 880, 784, 659, 587, 523,
      523, 0, 659, 784, 880, 784, 659, 587,
      659, 587, 523, 0, 392, 0, 523, 0,
    ];
    this.bass = [131, 0, 0, 0, 175, 0, 0, 0, 196, 0, 0, 0, 175, 0, 131, 0];
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.5;
  }

  tone(freq, dur, type, vol, when = 0, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, when = 0, low = 400) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
  }

  // The turkey's own voice: three fast descending squawks.
  gobble() {
    this.tone(700, 0.09, 'square', 0.16, 0, 420);
    this.tone(640, 0.09, 'square', 0.16, 0.1, 380);
    this.tone(760, 0.12, 'square', 0.18, 0.2, 430);
  }

  jump() {
    this.tone(280, 0.16, 'sine', 0.22, 0, 620);
  }

  slide() {
    this.noise(0.18, 0.12, 0, 900);
  }

  dash() {
    this.noise(0.22, 0.16, 0, 1800);
    this.tone(500, 0.2, 'sine', 0.1, 0, 980);
  }

  pickup() {
    this.tone(880, 0.08, 'triangle', 0.2);
    this.tone(1318, 0.12, 'triangle', 0.18, 0.07);
  }

  golden() {
    [880, 1108, 1318, 1760].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.18, i * 0.06));
  }

  feather() {
    this.tone(1046, 0.1, 'sine', 0.18);
    this.tone(1568, 0.16, 'sine', 0.16, 0.09);
  }

  stumble() {
    this.noise(0.25, 0.3, 0, 500);
    this.tone(160, 0.3, 'sawtooth', 0.2, 0, 60);
  }

  knifeWhizz() {
    this.noise(0.3, 0.14, 0, 3200);
  }

  knifeThud() {
    this.noise(0.12, 0.22, 0, 300);
    this.tone(90, 0.18, 'sine', 0.25, 0, 45);
  }

  hideRustle() {
    this.noise(0.35, 0.14, 0, 1400);
  }

  alarm() {
    this.tone(660, 0.12, 'square', 0.1, 0, 660);
    this.tone(520, 0.12, 'square', 0.1, 0.14, 520);
  }

  caught() {
    [392, 370, 349, 311].forEach((f, i) => this.tone(f, 0.28, 'sawtooth', 0.16, i * 0.22));
    this.noise(0.5, 0.2, 0.1, 400);
  }

  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      this.tone(f, 0.22, 'triangle', 0.2, i * 0.11),
    );
  }

  click() {
    this.tone(900, 0.05, 'square', 0.1);
  }

  startMusic() {
    if (!this.ctx || this.musicTimer) return;
    this.musicTimer = setInterval(() => this.musicTick(), 170);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  musicTick() {
    if (!this.ctx || this.muted) return;
    const i = this.musicStep % 32;
    const m = this.melody[i];
    const b = this.bass[i % 16];
    if (m) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = m;
      g.gain.setValueAtTime(0.5, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.16);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.18);
    }
    if (b) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = b;
      g.gain.setValueAtTime(0.6, this.ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.3);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.32);
    }
    this.musicStep++;
  }
}
