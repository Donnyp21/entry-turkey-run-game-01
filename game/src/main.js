// Gobble Dash bootstrap: canvas setup, the frame loop, and screenshot mode.
// The game renders at a fixed 1280x720 and scales to the window with CSS.
import { VIEW_W, VIEW_H } from './config.js';
import { Game } from './game.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const sound = new SoundEngine();
const input = new Input(canvas);
const game = new Game(canvas, input, sound);
window.__game = game;

const params = new URLSearchParams(window.location.search);
const shot = applyShot(game, params);
if (shot) {
  game.frozen = true;
  // One more paint, then tell the screenshot runner the frame is ready.
  requestAnimationFrame(() => {
    game.render();
    window.__shotReady = true;
  });
} else {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    game.handleKeys();
    game.handleClicks();
    game.update(dt);
    game.render();
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// Screen-reader status line: announce the state, not the pixels.
const status = document.getElementById('status');
let lastAnnounced = '';
setInterval(() => {
  const text =
    game.state === 'title'
      ? 'Gobble Dash title screen. Press Enter to start the run.'
      : game.state === 'playing'
        ? `Running. Score ${Math.floor(game.score)}. Distance ${Math.floor(game.distanceM)} metres. Lives ${game.lives}. Farmer ${Math.round(game.farmer.gap)} metres behind.`
        : game.state === 'paused'
          ? 'Game paused.'
          : game.state === 'caught'
            ? `Caught! Score ${game.endStats ? game.endStats.score : 0}. Press R to run again.`
            : `Escaped! Score ${game.endStats ? game.endStats.score : 0}. Press R to run again.`;
  if (text !== lastAnnounced) {
    status.textContent = text;
    lastAnnounced = text;
  }
}, 1000);
