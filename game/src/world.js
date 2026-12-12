// World simulation: floors, the player walker, wraith patrols, fog of war,
// keys, gates, secrets, timer and score. Deterministic from the seed.
import {
  MAZE,
  FLOORS,
  PLAYER,
  WRAITH,
  START_HP,
  SCORE,
} from './config.js';
import { createRandom, shuffle } from './random.js';
import {
  cellIndex,
  passageOpen,
  openNeighbours,
  findPath,
  floodDistances,
  createMaze,
  openGate,
} from './maze.js';

export const EVENT_KEY = 1;
export const EVENT_GATE = 2;
export const EVENT_SECRET = 4;
export const EVENT_HIT = 8;
export const EVENT_FLOOR = 16;
export const EVENT_WIN = 32;
export const EVENT_LOSE = 64;

function cellCentre(x, y) {
  return {
    x: MAZE.originX + (x + 0.5) * MAZE.cell,
    y: MAZE.originY + (y + 0.5) * MAZE.cell,
  };
}

function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

function objectiveCells(world) {
  const cells = [];
  for (const k of world.maze.keys) if (!k.taken) cells.push({ x: k.x, y: k.y });
  cells.push({ x: world.maze.gateCell.x, y: world.maze.gateCell.y });
  cells.push({ x: world.maze.exit.x, y: world.maze.exit.y });
  return cells;
}

function isObjective(world, x, y) {
  return objectiveCells(world).some((c) => c.x === x && c.y === y);
}

export function createWorld(seed) {
  const world = {
    seed,
    rng: createRandom(seed),
    floorIndex: 0,
    floor: FLOORS[0],
    maze: null,
    player: null,
    wraiths: [],
    hp: START_HP,
    score: 0,
    steps: 0,
    secretsFound: 0,
    keysHeld: 0,
    keysTotal: 0,
    timeLeft: 0,
    timeUsed: 0,
    elapsed: 0,
    invulnerable: 0,
    over: false,
    won: false,
    screen: 'play',
    loseReason: '',
    log: [],
    banner: null,
    explored: new Set(),
    visible: new Set(),
  };
  loadFloor(world, 0);
  return world;
}

function spawnWraiths(world) {
  // Wraiths never spawn on (or within 2 cells of) a key, the gate or the
  // exit, and start at least 6 cells from the cartographer.
  const floor = world.floor;
  const blocked = objectiveCells(world);
  const candidates = [];
  for (let y = 0; y < MAZE.rows; y++) {
    for (let x = 0; x < MAZE.cols; x++) {
      if (manhattan(x, y, world.player.cx, world.player.cy) < 6) continue;
      if (blocked.some((c) => manhattan(x, y, c.x, c.y) < 2)) continue;
      if (isObjective(world, x, y)) continue;
      candidates.push({ x, y });
    }
  }
  const picked = shuffle(world.rng, candidates).slice(0, floor.wraiths);
  world.wraiths = picked.map((cell) => {
    const p = cellCentre(cell.x, cell.y);
    return {
      cx: cell.x,
      cy: cell.y,
      px: p.x,
      py: p.y,
      tx: cell.x,
      ty: cell.y,
      moving: false,
      dir: { dx: 0, dy: 1 },
      receding: false,
    };
  });
}

export function loadFloor(world, index) {
  world.floorIndex = index;
  world.floor = FLOORS[index];
  world.maze = createMaze(world.floor.seed, world.floor);
  const c = cellCentre(world.maze.start.x, world.maze.start.y);
  world.player = {
    cx: world.maze.start.x,
    cy: world.maze.start.y,
    px: c.x,
    py: c.y,
    tx: world.maze.start.x,
    ty: world.maze.start.y,
    moving: false,
  };
  world.hp = START_HP;
  world.timeLeft = world.floor.par;
  world.keysHeld = 0;
  world.keysTotal = world.floor.keys;
  world.invulnerable = 0;
  world.explored = new Set();
  world.visible = new Set();
  updateFog(world);
  spawnWraiths(world);
  pushLog(world, `FLOOR ${index + 1} — ${world.floor.name}.`);
}

function updateFog(world) {
  const sight = world.floor.sight;
  const px = world.player.cx;
  const py = world.player.cy;
  world.visible = new Set();
  for (let y = 0; y < MAZE.rows; y++) {
    for (let x = 0; x < MAZE.cols; x++) {
      const d = manhattan(x, y, px, py);
      const diagonal = x !== px && y !== py;
      if (d <= sight || (diagonal && d <= sight + 1)) {
        world.visible.add(cellIndex(x, y));
        world.explored.add(cellIndex(x, y));
      }
    }
  }
}

export function chartedShare(world) {
  return world.explored.size / (MAZE.cols * MAZE.rows);
}

export function nearestWraithDistance(world) {
  let best = Infinity;
  for (const w of world.wraiths) {
    best = Math.min(best, manhattan(w.cx, w.cy, world.player.cx, world.player.cy));
  }
  return best;
}

function pushLog(world, message) {
  world.log.push(message);
  while (world.log.length > 3) world.log.shift();
}

function showBanner(world, text) {
  world.banner = { text, until: world.elapsed + 1.7 };
}

function lose(world, reason) {
  world.over = true;
  world.won = false;
  world.screen = 'over';
  world.loseReason = reason;
  pushLog(world, reason);
}

function onEnterCell(world, x, y) {
  let events = 0;
  for (const key of world.maze.keys) {
    if (!key.taken && key.x === x && key.y === y) {
      key.taken = true;
      world.keysHeld++;
      world.score += SCORE.key;
      showBanner(world, 'KEY FOUND!');
      pushLog(world, 'Brass key found. +100');
      events |= EVENT_KEY;
    }
  }
  for (const secret of world.maze.secrets) {
    if (!secret.found && secret.x === x && secret.y === y) {
      secret.found = true;
      world.secretsFound++;
      world.score += SCORE.secret;
      showBanner(world, 'SECRET ROOM!');
      pushLog(world, 'Secret room charted. +150');
      events |= EVENT_SECRET;
    }
  }
  const gate = world.maze.gateCell;
  if (!world.maze.gateOpen && gate.x === x && gate.y === y && world.keysHeld >= 1) {
    openGate(world.maze);
    world.keysHeld--;
    showBanner(world, 'SUN GATE OPEN!');
    pushLog(world, 'The Sun Gate swings open.');
    events |= EVENT_GATE;
  }
  const exit = world.maze.exit;
  if (world.maze.gateOpen && exit.x === x && exit.y === y) {
    const bonus = SCORE.floorBonus + SCORE.perSecondLeft * Math.floor(world.timeLeft);
    world.score += bonus;
    pushLog(world, `Floor ${world.floorIndex + 1} cleared. +${bonus}`);
    events |= EVENT_FLOOR;
    if (world.floorIndex >= FLOORS.length - 1) {
      world.over = true;
      world.won = true;
      world.screen = 'over';
      events |= EVENT_WIN;
    } else {
      loadFloor(world, world.floorIndex + 1);
    }
  }
  return events;
}

function moveWalker(walker, speedCells, dt) {
  const target = cellCentre(walker.tx, walker.ty);
  const step = speedCells * MAZE.cell * dt;
  const dx = target.x - walker.px;
  const dy = target.y - walker.py;
  const dist = Math.hypot(dx, dy);
  if (dist <= step) {
    walker.px = target.x;
    walker.py = target.y;
    walker.cx = walker.tx;
    walker.cy = walker.ty;
    walker.moving = false;
    return true; // arrived
  }
  walker.px += (dx / dist) * step;
  walker.py += (dy / dist) * step;
  return false;
}

function decideWraithMove(world, w) {
  const playerDist = manhattan(w.cx, w.cy, world.player.cx, world.player.cy);
  const neighbours = openNeighbours(world.maze.walls, w.cx, w.cy).filter(
    (n) => !isObjective(world, n.x, n.y),
  );
  if (neighbours.length === 0) {
    dissolveWraith(world, w);
    return;
  }
  if (playerDist <= WRAITH.recedeRadius) {
    // Back away: take the branch that gets farthest from the player, fast.
    const ranked = shuffle(world.rng, neighbours).sort(
      (a, b) =>
        manhattan(b.x, b.y, world.player.cx, world.player.cy) -
        manhattan(a.x, a.y, world.player.cx, world.player.cy),
    );
    const best = ranked[0];
    const bestDist = manhattan(best.x, best.y, world.player.cx, world.player.cy);
    if (bestDist <= playerDist) {
      dissolveWraith(world, w);
      return;
    }
    w.tx = best.x;
    w.ty = best.y;
    w.dir = best.dir;
    w.receding = true;
    w.moving = true;
    return;
  }
  // Patrol: keep going straight most of the time, never reverse unless forced.
  const straight = neighbours.find(
    (n) => n.dir.dx === w.dir.dx && n.dir.dy === w.dir.dy,
  );
  const reverse = neighbours.find(
    (n) => n.dir.dx === -w.dir.dx && n.dir.dy === -w.dir.dy,
  );
  let options = neighbours;
  if (options.length > 1 && reverse) {
    options = neighbours.filter(
      (n) => !(n.dir.dx === -w.dir.dx && n.dir.dy === -w.dir.dy),
    );
  }
  let choice = null;
  if (straight && options.includes(straight) && world.rng() < WRAITH.straightBias) {
    choice = straight;
  } else {
    choice = options[Math.floor(world.rng() * options.length)];
  }
  w.tx = choice.x;
  w.ty = choice.y;
  w.dir = choice.dir;
  w.receding = false;
  w.moving = true;
}

function dissolveWraith(world, w) {
  const dist = floodDistances(world.maze.walls, world.player.cx, world.player.cy);
  const candidates = [];
  for (let y = 0; y < MAZE.rows; y++) {
    for (let x = 0; x < MAZE.cols; x++) {
      if (dist[cellIndex(x, y)] < WRAITH.minRespawnSteps) continue;
      if (isObjective(world, x, y)) continue;
      candidates.push({ x, y });
    }
  }
  const spot = candidates.length > 0
    ? candidates[Math.floor(world.rng() * candidates.length)]
    : { x: world.maze.start.x, y: world.maze.start.y };
  const p = cellCentre(spot.x, spot.y);
  w.cx = spot.x;
  w.cy = spot.y;
  w.px = p.x;
  w.py = p.y;
  w.tx = spot.x;
  w.ty = spot.y;
  w.moving = false;
  w.receding = false;
  pushLog(world, 'A cornered wraith dissolves into the dark.');
}

export function autopilotDirection(world) {
  // Objective order: a nearby secret while there is time to spare, then
  // the first untaken key, then the gate cell, then the exit. Secrets sit
  // on far dead ends, so the detour is checked before the gate run — once
  // the cartographer stands on the gate cell the exit is one step away
  // and there is no window left to wander.
  let target = null;
  if (world.timeLeft > 120) {
    let bestSecret = null;
    let bestLen = Infinity;
    for (const s of world.maze.secrets) {
      if (s.found) continue;
      const path = findPath(
        world.maze.walls,
        world.player.cx,
        world.player.cy,
        s.x,
        s.y,
      );
      if (path && path.length <= 12 && path.length < bestLen) {
        bestSecret = s;
        bestLen = path.length;
      }
    }
    if (bestSecret) target = bestSecret;
  }
  if (!target) {
    const key = world.maze.keys.find((k) => !k.taken);
    if (key) {
      target = key;
    } else if (!world.maze.gateOpen) {
      target = world.maze.gateCell;
    } else {
      target = world.maze.exit;
    }
  }
  const path = findPath(
    world.maze.walls,
    world.player.cx,
    world.player.cy,
    target.x,
    target.y,
  );
  if (!path || path.length === 0) return { dx: 0, dy: 0 };
  const next = path[0];
  return { dx: next.x - world.player.cx, dy: next.y - world.player.cy };
}

export function stepWorld(world, dt, dir, autopilot) {
  if (world.over || world.screen !== 'play') return 0;
  let events = 0;
  world.elapsed += dt;
  world.timeUsed += dt;
  world.timeLeft -= dt;
  if (world.timeLeft <= 0) {
    world.timeLeft = 0;
    lose(world, 'The torch burned out before the exit.');
    return EVENT_LOSE;
  }
  if (world.invulnerable > 0) world.invulnerable -= dt;

  const move = autopilot ? autopilotDirection(world) : dir || { dx: 0, dy: 0 };
  let p = world.player;
  if (!p.moving && (move.dx !== 0 || move.dy !== 0)) {
    const nx = p.cx + move.dx;
    const ny = p.cy + move.dy;
    // The exit cell is sealed until the Sun Gate opens, even if a second
    // approach edge reaches it — the gate is the only way out.
    const intoExit = nx === world.maze.exit.x && ny === world.maze.exit.y;
    const d = openNeighbours(world.maze.walls, p.cx, p.cy).find(
      (n) => n.x === nx && n.y === ny,
    );
    if (d && !(intoExit && !world.maze.gateOpen)) {
      p.tx = nx;
      p.ty = ny;
      p.moving = true;
    }
  }
  if (p.moving) {
    const arrived = moveWalker(p, PLAYER.speed, dt);
    if (arrived) {
      world.steps++;
      updateFog(world);
      events |= onEnterCell(world, p.cx, p.cy);
      if (world.over) return events;
      p = world.player; // onEnterCell may have loaded the next floor
    }
  }

  for (const w of world.wraiths) {
    if (!w.moving) decideWraithMove(world, w);
    if (w.moving) {
      const speed = w.receding ? WRAITH.recedeSpeed : WRAITH.patrolSpeed;
      moveWalker(w, speed, dt);
    }
  }

  // A wraith touch lands only when the centres are nearly on top of each
  // other, and never twice inside the invulnerability window.
  if (world.invulnerable <= 0) {
    for (const w of world.wraiths) {
      const d = Math.hypot(w.px - p.px, w.py - p.py);
      if (d < 12) {
        world.hp--;
        world.invulnerable = PLAYER.invulnerableSeconds;
        showBanner(world, 'WRAITH TOUCH! −1 HP');
        pushLog(world, 'A wraith brushes the cartographer. −1 HP');
        events |= EVENT_HIT;
        const c = cellCentre(p.cx, p.cy);
        p.px = c.x;
        p.py = c.y;
        p.tx = p.cx;
        p.ty = p.cy;
        p.moving = false;
        if (world.hp <= 0) {
          lose(world, 'The wraiths took the cartographer.');
          events |= EVENT_LOSE;
        }
        break;
      }
    }
  }
  return events;
}
