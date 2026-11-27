// The farmer: he chases, he searches, and when he gets close he corners.
// His gap (metres behind the turkey) is the run's second health bar — when
// it hits zero, dinner is served and the run ends.
import { FARMER } from './config.js';
import { clamp } from './random.js';

export class Farmer {
  constructor() {
    this.reset();
  }

  reset() {
    this.gap = FARMER.startGap;
    this.state = 'chase'; // chase | search | corner | caught
    this.searchTimer = 0;
    this.shout = '';
    this.shoutTimer = 0;
    this.cornerAlarm = false;
  }

  // distanceM grows as the turkey runs; speed is the scroll speed in px/s.
  update(dt, running, hidden, speed) {
    if (!running) return;
    if (this.state === 'search') {
      this.searchTimer -= dt;
      if (this.searchTimer <= 0) {
        this.state = 'chase';
        this.gap = Math.min(FARMER.maxGap, this.gap + FARMER.hideGain);
        this.shout = 'WHERE DID THAT BIRD GO?!';
        this.shoutTimer = 1.6;
      }
      return;
    }
    if (hidden) return; // he is still sniffing his way to the haystack
    // He closes in on his own, faster when the turkey dawdles far ahead —
    // the chase never lets the player relax for long.
    let gain = FARMER.passiveGain;
    if (this.gap > FARMER.farThreshold) gain += FARMER.farGain;
    this.gap = clamp(this.gap - gain * dt, 0, FARMER.maxGap);
    this.state = this.gap <= FARMER.cornerThreshold ? 'corner' : 'chase';
    this.cornerAlarm = this.state === 'corner';
    if (this.shoutTimer > 0) this.shoutTimer -= dt;
  }

  // Called when the turkey trips over something.
  stumble() {
    this.gap = clamp(this.gap - FARMER.stumbleLoss, 0, FARMER.maxGap);
    this.shout = 'GOTCHA, DINNER!';
    this.shoutTimer = 1.4;
  }

  dashAway() {
    this.gap = clamp(this.gap + FARMER.dashGain, 0, FARMER.maxGap);
  }

  startSearch() {
    this.state = 'search';
    this.searchTimer = FARMER.searchTime;
    this.shout = 'HMM... I SMELL TURKEY...';
    this.shoutTimer = FARMER.searchTime;
  }

  get caught() {
    return this.gap <= 0;
  }

  // Screen x: he runs behind the turkey, closer on screen as the gap shrinks.
  screenX(turkeyX) {
    const t = clamp(1 - this.gap / FARMER.maxGap, 0, 1);
    return turkeyX - 90 - (1 - t) * 260;
  }
}
