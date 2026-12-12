// Boot + game loop: ?seed= picks the maze, ?shot= stages a screenshot
// scene, otherwise the game runs with a fixed-step accumulator. The title
// screen plays an autopilot attract mode behind its card.
import { FIELD, STEP, MAX_FRAME, BEST_KEY } from './config.js';
import { createWorld, stepWorld, EVENT_KEY, EVENT_GATE, EVENT_SECRET, EVENT_HIT, EVENT_WIN, EVENT_LOSE } from './world.js';
import { createRenderer } from './render.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed')) || 120712;
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY)) || 0;
} catch {
  best = 0;
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function saveBest(score) {
  if (score > best) {
    best = score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Storage unavailable (private mode): best score is session-only.
    }
  }
}

function handleEvents(world, events) {
  if (events & EVENT_KEY) {
    audio.key();
    setStatus('Brass key found — the Sun Gate can open.');
  }
  if (events & EVENT_GATE) {
    audio.gate();
    setStatus('Sun Gate open — run for the exit!');
  }
  if (events & EVENT_SECRET) {
    audio.secret();
    setStatus('Secret room charted! +150');
  }
  if (events & EVENT_HIT) {
    audio.hit();
    setStatus(`Wraith touch! ${world.hp} HP left.`);
  }
  if (events & EVENT_WIN) {
    audio.win();
    saveBest(world.score);
    setStatus(`Descent complete! Score ${world.score}.`);
  }
  if (events & EVENT_LOSE) {
    audio.lose();
    saveBest(world.score);
    setStatus(world.loseReason);
  }
}

// ---- Screenshot mode: stage the scene, paint twice, signal readiness. ----
if (shot) {
  const world = createWorld(seed);
  stageShot(shot, world);
  renderer.draw(world, world.screen, best);
  renderer.draw(world, world.screen, best);
  setStatus(shot === 'triumph' || world.won ? 'Descent complete!' : 'Playing…');
  window.__shotReady = true;
} else {
  // ---- Interactive mode ----
  const world = createWorld(seed);
  world.screen = 'title';
  let attract = createWorld(seed);
  attract.screen = 'play';

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.screen === 'play') world.screen = 'paused';
  });

  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.toggleMute();

    if (world.screen === 'title') {
      if (actions & ACTION_CONFIRM) {
        world.screen = 'play';
        setStatus('Playing…');
      } else {
        // Attract mode: a finished world is silently reset.
        stepWorld(attract, frameDt, { dx: 0, dy: 0 }, true);
        if (attract.over) {
          attract = createWorld(seed);
          attract.screen = 'play';
        }
        renderer.draw(attract, 'title', best);
        requestAnimationFrame(frame);
        return;
      }
    }

    if (actions & ACTION_PAUSE) {
      if (world.screen === 'play') world.screen = 'paused';
      else if (world.screen === 'paused') world.screen = 'play';
    }

    if (world.screen === 'play') {
      // Fixed-step accumulator: simulation advances in 1/60 s slices no
      // matter how fast or slow the display refreshes.
      accumulator += frameDt;
      while (accumulator >= STEP) {
        const events = stepWorld(world, STEP, input.direction(), false);
        handleEvents(world, events);
        accumulator -= STEP;
        if (world.over) break;
      }
    } else if (world.screen === 'over' && (actions & ACTION_CONFIRM)) {
      const fresh = createWorld(seed);
      Object.assign(world, fresh);
      world.screen = 'play';
      setStatus('Playing…');
    }

    renderer.draw(world, world.screen, best);
    requestAnimationFrame(frame);
  }
  setStatus('Press Space or click to descend.');
  requestAnimationFrame(frame);
}
