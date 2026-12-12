// Maze generation: a perfect maze from recursive backtracking, plus the
// Sun Gate, brass keys and secret rooms placed on far dead ends.
import { MAZE, WALL, DIRS } from './config.js';
import { createRandom, shuffle } from './random.js';

export function cellIndex(x, y) {
  return y * MAZE.cols + x;
}

export function inBounds(x, y) {
  return x >= 0 && x < MAZE.cols && y >= 0 && y < MAZE.rows;
}

// True when the wall between (x,y) and its neighbour in direction d is open.
export function passageOpen(walls, x, y, d) {
  if (!inBounds(x, y)) return false;
  return (walls[cellIndex(x, y)] & d.bit) === 0;
}

// Neighbour cells reachable from (x,y) through open passages.
export function openNeighbours(walls, x, y) {
  const out = [];
  for (const d of DIRS) {
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (inBounds(nx, ny) && passageOpen(walls, x, y, d)) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

// Breadth-first search from (sx,sy) to (tx,ty). Returns the path as a list
// of cells, start excluded, or null when no path exists.
export function findPath(walls, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map();
  const queue = [{ x: sx, y: sy }];
  prev.set(cellIndex(sx, sy), null);
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const n of openNeighbours(walls, cur.x, cur.y)) {
      const key = cellIndex(n.x, n.y);
      if (prev.has(key)) continue;
      prev.set(key, cur);
      if (n.x === tx && n.y === ty) {
        const path = [];
        let node = n;
        while (node && !(node.x === sx && node.y === sy)) {
          path.unshift({ x: node.x, y: node.y });
          node = prev.get(cellIndex(node.x, node.y));
        }
        return path;
      }
      queue.push(n);
    }
  }
  return null;
}

// Flood distances (in steps) from (sx,sy) over open passages. -1 = unreachable.
export function floodDistances(walls, sx, sy) {
  const dist = new Int32Array(MAZE.cols * MAZE.rows).fill(-1);
  const queue = [{ x: sx, y: sy }];
  dist[cellIndex(sx, sy)] = 0;
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const n of openNeighbours(walls, cur.x, cur.y)) {
      const key = cellIndex(n.x, n.y);
      if (dist[key] !== -1) continue;
      dist[key] = dist[cellIndex(cur.x, cur.y)] + 1;
      queue.push(n);
    }
  }
  return dist;
}

function wallCount(walls, x, y) {
  let n = 0;
  for (const d of DIRS) if (walls[cellIndex(x, y)] & d.bit) n++;
  return n;
}

// Build one floor's maze. Keys and secrets go on dead ends (3-wall cells)
// at flood distance >= 18 from the start, keys placed first. The Sun Gate
// is the locked edge from the exit's approach cell into the exit cell.
//
// Topology guard: in a perfect maze the exit's approach edge can be a
// bridge for a large region (the depth-first route may pass through the
// exit cell itself). Locking such an edge would cut that region off from
// the start, so each candidate edge is flood-tested after locking — every
// cell except the exit must stay reachable — and the maze is regenerated
// with a fresh carving seed until one passes.
export function createMaze(seed, floor) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const rng = createRandom(seed + attempt * 7919);
    const maze = tryMaze(rng, floor);
    if (maze) return maze;
  }
  throw new Error('no gateable maze found');
}

function tryMaze(rng, floor) {
  const walls = new Uint8Array(MAZE.cols * MAZE.rows).fill(
    WALL.N | WALL.E | WALL.S | WALL.W,
  );
  const visited = new Uint8Array(MAZE.cols * MAZE.rows);
  const stack = [{ x: 0, y: 0 }];
  visited[cellIndex(0, 0)] = 1;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (inBounds(nx, ny) && !visited[cellIndex(nx, ny)]) options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = options[Math.floor(rng() * options.length)];
    const nx = cur.x + d.dx;
    const ny = cur.y + d.dy;
    walls[cellIndex(cur.x, cur.y)] &= ~d.bit;
    walls[cellIndex(nx, ny)] &= ~d.opp;
    visited[cellIndex(nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }

  const start = { x: 0, y: 0 };
  const exit = { x: MAZE.cols - 1, y: MAZE.rows - 1 };

  // Try each connected approach edge (west, then north) as the gate.
  for (const d of [DIRS[3], DIRS[0]]) {
    const nx = exit.x + d.dx;
    const ny = exit.y + d.dy;
    if (!inBounds(nx, ny) || !passageOpen(walls, exit.x, exit.y, d)) continue;
    // Tentatively lock this edge on both sides.
    walls[cellIndex(exit.x, exit.y)] |= d.bit;
    walls[cellIndex(nx, ny)] |= d.opp;
    // Flood with the exit cell sealed shut: in play the exit cannot be
    // entered — or passed through — until the gate opens, so every other
    // cell must be reachable without it.
    const sealed = walls.slice();
    sealed[cellIndex(exit.x, exit.y)] = WALL.N | WALL.E | WALL.S | WALL.W;
    const dist = floodDistances(sealed, start.x, start.y);
    let connected = true;
    for (let y = 0; y < MAZE.rows && connected; y++) {
      for (let x = 0; x < MAZE.cols; x++) {
        if (x === exit.x && y === exit.y) continue;
        if (dist[cellIndex(x, y)] === -1) { connected = false; break; }
      }
    }
    if (!connected) {
      // Unlock and try the next approach edge.
      walls[cellIndex(exit.x, exit.y)] &= ~d.bit;
      walls[cellIndex(nx, ny)] &= ~d.opp;
      continue;
    }
    return finishMaze(rng, walls, start, exit, { x: nx, y: ny }, d, dist, floor);
  }
  return null;
}

function finishMaze(rng, walls, start, exit, gateCell, gateDir, dist, floor) {
  // Dead ends far from the start, farthest first — keys and secrets belong
  // where a careless cartographer would never look. Distances are measured
  // on the locked maze, so every placement is reachable.
  const deadEnds = [];
  for (let y = 0; y < MAZE.rows; y++) {
    for (let x = 0; x < MAZE.cols; x++) {
      if (x === start.x && y === start.y) continue;
      if (x === exit.x && y === exit.y) continue;
      if (x === gateCell.x && y === gateCell.y) continue;
      if (wallCount(walls, x, y) !== 3) continue;
      const d = dist[cellIndex(x, y)];
      if (d >= 18) deadEnds.push({ x, y, d });
    }
  }
  deadEnds.sort((a, b) => b.d - a.d);
  const shuffled = shuffle(rng, deadEnds);

  const keys = [];
  const secrets = [];
  for (const cell of shuffled) {
    if (keys.length < floor.keys) {
      keys.push({ x: cell.x, y: cell.y, taken: false });
    } else if (secrets.length < floor.secrets) {
      secrets.push({ x: cell.x, y: cell.y, found: false });
    }
    if (keys.length >= floor.keys && secrets.length >= floor.secrets) break;
  }
  // Fallback: if the maze yielded too few far dead ends, use any dead end.
  if (keys.length < floor.keys || secrets.length < floor.secrets) {
    for (let y = 0; y < MAZE.rows && (keys.length < floor.keys || secrets.length < floor.secrets); y++) {
      for (let x = 0; x < MAZE.cols && (keys.length < floor.keys || secrets.length < floor.secrets); x++) {
        if (wallCount(walls, x, y) !== 3) continue;
        if (x === start.x && y === start.y) continue;
        if (x === exit.x && y === exit.y) continue;
        if (x === gateCell.x && y === gateCell.y) continue;
        if (keys.some((k) => k.x === x && k.y === y)) continue;
        if (secrets.some((s) => s.x === x && s.y === y)) continue;
        if (keys.length < floor.keys) keys.push({ x, y, taken: false });
        else secrets.push({ x, y, found: false });
      }
    }
  }

  return {
    walls,
    start,
    exit,
    gateCell,
    gateDir,
    gateOpen: false,
    keys,
    secrets,
  };
}

// Knock the gate walls out on both sides of the approach edge.
export function openGate(maze) {
  maze.walls[cellIndex(maze.exit.x, maze.exit.y)] &= ~maze.gateDir.bit;
  maze.walls[cellIndex(maze.gateCell.x, maze.gateCell.y)] &= ~maze.gateDir.opp;
  maze.gateOpen = true;
}
