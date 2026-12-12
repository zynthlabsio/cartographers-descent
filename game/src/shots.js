// Shot staging: play the real rules forward with the autopilot until each
// scene's moment arrives. Every shot is a genuine position in a real game,
// never a posed frame.
import { STEP } from './config.js';
import { stepWorld } from './world.js';

const MAX_STEPS = 60 * 900; // 900 s of simulated play, hard cap

function runUntil(world, condition) {
  let steps = 0;
  while (!world.over && steps < MAX_STEPS) {
    stepWorld(world, STEP, { dx: 0, dy: 0 }, true);
    steps++;
    if (condition(world)) break;
  }
  return steps;
}

function finishFloor(world) {
  // Play until this floor ends — cleared, or the run is over.
  const floor = world.floorIndex;
  runUntil(world, (w) => w.over || w.floorIndex !== floor);
}

export function stageShot(name, world) {
  world.screen = 'play';
  if (name === 'cover') {
    // Floor 1, gate just opened, a good way into the run, banner up.
    runUntil(world, (w) => w.maze.gateOpen && w.steps > 60);
  } else if (name === 'stacks') {
    // Clear floor 1, then play floor 2 until a key is held and the clock
    // has run down a little.
    finishFloor(world);
    runUntil(world, (w) => w.over || (w.keysHeld >= 1 && w.timeLeft < 150));
  } else if (name === 'lantern') {
    // Clear floors 1–2, then play the dark floor 3 until a key is held.
    finishFloor(world);
    finishFloor(world);
    runUntil(world, (w) => w.over || (w.keysHeld >= 1 && w.timeLeft < 175));
  } else if (name === 'triumph') {
    // Autopilot all three floors to the win screen.
    runUntil(world, (w) => w.over);
  } else if (name === 'title') {
    // Five seconds of attract-mode play behind the title card.
    let steps = 0;
    while (steps < 60 * 5) {
      stepWorld(world, STEP, { dx: 0, dy: 0 }, true);
      steps++;
      if (world.over) break;
    }
    world.screen = 'title';
  }
  return { screen: world.screen, best: 0 };
}
