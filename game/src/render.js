// Renderer: the whole cockpit — top bar, left goals + minimap + log, maze
// viewport with fog of war, right status + decision box, bottom gauges.
import { FIELD, MAZE, LAYOUT, PALETTE, FONT, OPERATOR, GAME_TITLE } from './config.js';
import { cellIndex } from './maze.js';
import { chartedShare, nearestWraithDistance } from './world.js';

function fmtTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function truncate(text, max) {
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function text(str, x, y, font, color, align = 'left') {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.edge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawTopBar(world) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, LAYOUT.topBar.h);
    text(GAME_TITLE.toUpperCase(), 14, 26, FONT.title, PALETTE.parchment);
    text(
      `FLOOR ${world.floorIndex + 1} — ${world.floor.name}`,
      14,
      38,
      FONT.tiny,
      PALETTE.muted,
    );
    const urgent = world.timeLeft < 30;
    text(fmtTime(world.timeLeft), FIELD.width / 2, 32, FONT.big, urgent ? PALETTE.coral : PALETTE.gold, 'center');
    text(`LEG ${world.floorIndex + 1}/3`, FIELD.width - 14, 26, FONT.small, PALETTE.text, 'right');
  }

  function drawLeftPanel(world) {
    const p = LAYOUT.leftPanel;
    panel(p.x, p.y, p.w, p.h);
    let y = p.y + 20;
    text('EXPEDITION GOALS', p.x + 14, y, FONT.small, PALETTE.gold);
    y += 22;
    const keysTaken = world.maze.keys.filter((k) => k.taken).length;
    const goals = [
      { label: `Find the Brass Key (${keysTaken}/${world.keysTotal})`, done: keysTaken >= world.keysTotal },
      { label: 'Open the Sun Gate', done: world.maze.gateOpen },
      { label: `Reach the Exit before ${fmtTime(world.floor.par)}`, done: world.won },
    ];
    const doneCount = goals.filter((g) => g.done).length;
    for (const g of goals) {
      text(g.done ? '✓' : '○', p.x + 14, y, FONT.small, g.done ? PALETTE.teal : PALETTE.muted);
      text(g.label, p.x + 34, y, FONT.small, g.done ? PALETTE.teal : PALETTE.text);
      y += 18;
    }
    y += 4;
    text(`GOALS ${doneCount}/3 · WIN: exit in time`, p.x + 14, y, FONT.tiny, PALETTE.muted);
    y += 14;
    text('LOSE: torch out or HP 0', p.x + 14, y, FONT.tiny, PALETTE.muted);
    y += 24;
    text('CHARTED MAP', p.x + 14, y, FONT.small, PALETTE.gold);
    y += 8;
    const mm = LAYOUT.minimap;
    const cw = mm.cell;
    for (let cy = 0; cy < MAZE.rows; cy++) {
      for (let cx = 0; cx < MAZE.cols; cx++) {
        const idx = cellIndex(cx, cy);
        let color = PALETTE.unseen;
        if (world.explored.has(idx)) color = PALETTE.tealDark;
        if (world.visible.has(idx)) color = PALETTE.floorSeen;
        ctx.fillStyle = color;
        ctx.fillRect(mm.x + cx * cw, mm.y + cy * cw, cw - 1, cw - 1);
      }
    }
    for (const k of world.maze.keys) {
      if (k.taken) continue;
      ctx.fillStyle = PALETTE.exit;
      ctx.fillRect(mm.x + k.x * cw + 2, mm.y + k.y * cw + 2, 3, 3);
    }
    ctx.fillStyle = PALETTE.exit;
    ctx.fillRect(mm.x + world.maze.exit.x * cw, mm.y + world.maze.exit.y * cw, cw - 1, cw - 1);
    ctx.fillStyle = PALETTE.parchment;
    ctx.fillRect(mm.x + world.player.cx * cw + 1, mm.y + world.player.cy * cw + 1, 5, 5);
    text(
      `MAP ${Math.round(chartedShare(world) * 100)}% CHARTED`,
      p.x + 14,
      mm.y + MAZE.rows * cw + 16,
      FONT.tiny,
      PALETTE.muted,
    );
    let ly = mm.y + MAZE.rows * cw + 38;
    text('FIELD LOG', p.x + 14, ly, FONT.small, PALETTE.gold);
    ly += 18;
    for (const entry of world.log) {
      text(truncate(entry, 33), p.x + 14, ly, FONT.body, PALETTE.text);
      ly += 15;
    }
  }

  function drawMaze(world) {
    const { originX, originY, cell } = MAZE;
    // Floor cells with fog.
    for (let y = 0; y < MAZE.rows; y++) {
      for (let x = 0; x < MAZE.cols; x++) {
        const idx = cellIndex(x, y);
        let color = PALETTE.unseen;
        if (world.visible.has(idx)) color = PALETTE.floorSeen;
        else if (world.explored.has(idx)) {
          color = world.floor.mood === 'dark' ? PALETTE.floorDark : PALETTE.tealDark;
        }
        ctx.fillStyle = color;
        ctx.fillRect(originX + x * cell, originY + y * cell, cell, cell);
      }
    }
    // Exit glow + label, drawn only once the exit cell is charted.
    const ex = world.maze.exit;
    if (world.explored.has(cellIndex(ex.x, ex.y))) {
      const cx = originX + (ex.x + 0.5) * cell;
      const cy = originY + (ex.y + 0.5) * cell;
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
      glow.addColorStop(0, 'rgba(255, 215, 106, 0.55)');
      glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 42, cy - 42, 84, 84);
      ctx.fillStyle = PALETTE.exit;
      ctx.fillRect(originX + ex.x * cell + 4, originY + ex.y * cell + 4, cell - 8, cell - 8);
      text('EXIT', cx, cy + 4, 'bold 10px Georgia, serif', PALETTE.backdrop, 'center');
    }
    // Keys: gold dot + stem.
    for (const k of world.maze.keys) {
      if (k.taken) continue;
      if (!world.explored.has(cellIndex(k.x, k.y))) continue;
      const cx = originX + (k.x + 0.5) * cell;
      const cy = originY + (k.y + 0.5) * cell;
      ctx.fillStyle = PALETTE.exit;
      ctx.beginPath();
      ctx.arc(cx - 3, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx + 1, cy - 1, 9, 2);
    }
    // Secrets already found: small gold square.
    for (const s of world.maze.secrets) {
      if (!s.found) continue;
      ctx.fillStyle = PALETTE.exit;
      ctx.fillRect(originX + s.x * cell + 11, originY + s.y * cell + 11, 8, 8);
    }
    // Sun gate: three gold bars across the locked edge.
    if (!world.maze.gateOpen) {
      const g = world.maze.gateCell;
      if (world.explored.has(cellIndex(g.x, g.y))) {
        ctx.fillStyle = PALETTE.gold;
        // The locked edge runs between the gate cell and the exit cell.
        const horizontal = world.maze.gateDir.dx !== 0;
        if (horizontal) {
          const ex0 = g.x > ex.x ? originX + g.x * cell : originX + (g.x + 1) * cell;
          for (let i = 0; i < 3; i++) {
            ctx.fillRect(ex0 - 2, originY + g.y * cell + 5 + i * 9, 4, 6);
          }
        } else {
          const ey0 = g.y > ex.y ? originY + g.y * cell : originY + (g.y + 1) * cell;
          for (let i = 0; i < 3; i++) {
            ctx.fillRect(originX + g.x * cell + 5 + i * 9, ey0 - 2, 6, 4);
          }
        }
      }
    }
    // Walls: 3 px teal lines.
    ctx.strokeStyle = PALETTE.wall;
    ctx.lineWidth = 3;
    for (let y = 0; y < MAZE.rows; y++) {
      for (let x = 0; x < MAZE.cols; x++) {
        const w = world.maze.walls[cellIndex(x, y)];
        const x0 = originX + x * cell;
        const y0 = originY + y * cell;
        ctx.beginPath();
        if (w & 1) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
        if (w & 2) { ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell); }
        if (w & 4) { ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell); }
        if (w & 8) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
        ctx.stroke();
      }
    }
    // Wraiths, only where the lantern reaches.
    for (const w of world.wraiths) {
      if (!world.visible.has(cellIndex(w.cx, w.cy))) continue;
      ctx.fillStyle = PALETTE.wraith;
      ctx.beginPath();
      ctx.arc(w.px, w.py, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(w.px - 4, w.py - 2, 2, 0, Math.PI * 2);
      ctx.arc(w.px + 4, w.py - 2, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Lantern glow on the dark floor.
    if (world.floor.mood === 'dark') {
      const glow = ctx.createRadialGradient(
        world.player.px, world.player.py, 10,
        world.player.px, world.player.py, 150,
      );
      glow.addColorStop(0, 'rgba(255, 179, 71, 0.20)');
      glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(world.player.px - 150, world.player.py - 150, 300, 300);
    }
    // Player: parchment circle + gold core; blinks while invulnerable.
    const blink = world.invulnerable > 0 && Math.floor(world.elapsed * 10) % 2 === 0;
    if (!blink) {
      ctx.fillStyle = PALETTE.parchment;
      ctx.beginPath();
      ctx.arc(world.player.px, world.player.py, PLAYER_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(world.player.px, world.player.py, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRightPanel(world) {
    const p = LAYOUT.rightPanel;
    panel(p.x, p.y, p.w, p.h);
    let y = p.y + 20;
    text('CARTOGRAPHER', p.x + 14, y, FONT.small, PALETTE.gold);
    y += 16;
    text(`${OPERATOR} — INK & LANTERN`, p.x + 14, y, FONT.tiny, PALETTE.muted);
    y += 22;
    text(`FLOOR ${world.floorIndex + 1}/3 · ${world.floor.name}`, p.x + 14, y, FONT.small, PALETTE.text);
    y += 24;
    text('STATUS', p.x + 14, y, FONT.small, PALETTE.gold);
    y += 20;
    const hearts = '♥'.repeat(world.hp) + '♡'.repeat(Math.max(0, 3 - world.hp));
    text(`HP ${hearts}`, p.x + 14, y, FONT.small, PALETTE.coral);
    y += 18;
    const keysTaken = world.maze.keys.filter((k) => k.taken).length;
    text(`KEYS ${'◆'.repeat(keysTaken)}${'◇'.repeat(Math.max(0, world.keysTotal - keysTaken))}`, p.x + 14, y, FONT.small, PALETTE.gold);
    y += 18;
    text(`STEPS ${world.steps}`, p.x + 14, y, FONT.small, PALETTE.text);
    y += 18;
    text(`SECRETS ${world.secretsFound}/12`, p.x + 14, y, FONT.small, PALETTE.text);
    y += 18;
    text(`SCORE ${world.score}`, p.x + 14, y, FONT.small, PALETTE.text);
    y += 26;
    text('DECISION', p.x + 14, y, FONT.small, PALETTE.gold);
    y += 18;
    const danger = nearestWraithDistance(world);
    let situation = 'THE WAY IS CLEAR — PRESS ON';
    let second = 'TO THE EXIT.';
    let recommendFallBack = false;
    if (!world.maze.gateOpen && world.keysHeld >= 1) {
      situation = 'GATE READY — OPEN IT, THEN RUN';
      second = 'FOR THE EXIT.';
    } else if (danger <= 3) {
      situation = 'WRAITH CLOSE — FALL BACK TO LIT';
      second = 'GROUND, OR PRESS ON?';
      recommendFallBack = true;
    }
    text(situation, p.x + 14, y, FONT.tiny, PALETTE.text);
    y += 13;
    text(second, p.x + 14, y, FONT.tiny, PALETTE.text);
    y += 22;
    const bw = 98;
    const bh = 26;
    const bx = p.x + 14;
    ctx.fillStyle = recommendFallBack ? PALETTE.panel : PALETTE.gold;
    ctx.fillRect(bx, y, bw, bh);
    ctx.strokeStyle = PALETTE.edge;
    ctx.strokeRect(bx + 0.5, y + 0.5, bw - 1, bh - 1);
    text('PRESS ON', bx + bw / 2, y + 18, FONT.small, recommendFallBack ? PALETTE.text : PALETTE.backdrop, 'center');
    ctx.fillStyle = recommendFallBack ? PALETTE.gold : PALETTE.panel;
    ctx.fillRect(bx + bw + 8, y, bw, bh);
    ctx.strokeRect(bx + bw + 8.5, y + 0.5, bw - 1, bh - 1);
    text('FALL BACK', bx + bw + 8 + bw / 2, y + 18, FONT.small, recommendFallBack ? PALETTE.backdrop : PALETTE.text, 'center');
    y += bh + 22;
    text('WASD move · E open · P pause · M mute', p.x + 14, y, FONT.tiny, PALETTE.muted);
  }

  function drawBottomStrip(world) {
    const y = LAYOUT.bottomStrip.y;
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, y, FIELD.width, LAYOUT.bottomStrip.h);
    const danger = nearestWraithDistance(world);
    const gauges = [
      { label: 'TORCH', value: fmtTime(world.timeLeft) },
      { label: 'MAP', value: `${Math.round(chartedShare(world) * 100)}%` },
      { label: 'KEYS', value: `${world.maze.keys.filter((k) => k.taken).length}/${world.keysTotal}` },
      { label: 'DANGER', value: Number.isFinite(danger) ? `${danger} cells` : '—' },
      { label: 'HP', value: `${world.hp}/3` },
      { label: 'SCORE', value: String(world.score) },
    ];
    const gw = 176;
    gauges.forEach((g, i) => {
      const x = 14 + i * gw;
      text(g.label, x, y + 15, FONT.tiny, PALETTE.muted);
      text(g.value, x, y + 32, FONT.small, PALETTE.text);
    });
    const lampX = FIELD.width - 120;
    const wraithNear = danger <= 3;
    ctx.fillStyle = wraithNear ? PALETTE.coral : PALETTE.teal;
    ctx.beginPath();
    ctx.arc(lampX, y + 20, 7, 0, Math.PI * 2);
    ctx.fill();
    text(wraithNear ? 'WRAITH!' : 'CLEAR', lampX + 14, y + 24, FONT.small, wraithNear ? PALETTE.coral : PALETTE.teal);
  }

  function drawBanner(world) {
    if (!world.banner || world.elapsed >= world.banner.until) return;
    const cx = MAZE.originX + (MAZE.cols * MAZE.cell) / 2;
    const cy = MAZE.originY + (MAZE.rows * MAZE.cell) / 2;
    ctx.font = FONT.banner;
    const w = ctx.measureText(world.banner.text).width + 36;
    ctx.fillStyle = 'rgba(5, 15, 19, 0.88)';
    ctx.fillRect(cx - w / 2, cy - 24, w, 44);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - w / 2 + 0.5, cy - 23.5, w - 1, 43);
    text(world.banner.text, cx, cy + 8, FONT.banner, PALETTE.gold, 'center');
  }

  function drawOverlayTitle(world, best) {
    ctx.fillStyle = 'rgba(5, 15, 19, 0.82)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    text(GAME_TITLE, FIELD.width / 2, 130, 'bold 34px Georgia, serif', PALETTE.parchment, 'center');
    text(
      'Three floors down. Twelve secret rooms.',
      FIELD.width / 2,
      168,
      FONT.small,
      PALETTE.text,
      'center',
    );
    text(
      'One way out — before the torch dies.',
      FIELD.width / 2,
      188,
      FONT.small,
      PALETTE.text,
      'center',
    );
    text(
      'WASD / arrows to move · E to open the gate · P to pause · M to mute',
      FIELD.width / 2,
      228,
      FONT.small,
      PALETTE.muted,
      'center',
    );
    text('PRESS SPACE OR CLICK TO DESCEND', FIELD.width / 2, 272, FONT.small, PALETTE.gold, 'center');
    if (best > 0) {
      text(`BEST SCORE ${best}`, FIELD.width / 2, 306, FONT.small, PALETTE.muted, 'center');
    }
  }

  function drawOverlayOver(world, best) {
    ctx.fillStyle = 'rgba(5, 15, 19, 0.86)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    if (world.won) {
      text('DESCENT COMPLETE!', FIELD.width / 2, 150, 'bold 34px Georgia, serif', PALETTE.gold, 'center');
      text('THE MAP IS YOURS, CARTOGRAPHER.', FIELD.width / 2, 186, FONT.small, PALETTE.text, 'center');
    } else {
      text('THE MAP ENDS HERE', FIELD.width / 2, 150, 'bold 34px Georgia, serif', PALETTE.coral, 'center');
      text(world.loseReason, FIELD.width / 2, 186, FONT.small, PALETTE.text, 'center');
    }
    const stats = `SCORE ${world.score} · STEPS ${world.steps} · SECRETS ${world.secretsFound}/12 · TIME ${fmtTime(world.timeUsed)}`;
    text(stats, FIELD.width / 2, 232, FONT.small, PALETTE.text, 'center');
    if (best > 0) {
      text(`BEST ${best}`, FIELD.width / 2, 260, FONT.small, PALETTE.muted, 'center');
    }
    text('PRESS SPACE TO CHART AGAIN', FIELD.width / 2, 300, FONT.small, PALETTE.gold, 'center');
  }

  function draw(world, screen, best) {
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawTopBar(world);
    drawLeftPanel(world);
    drawMaze(world);
    drawRightPanel(world);
    drawBottomStrip(world);
    if (screen === 'play' || screen === 'paused') drawBanner(world);
    if (screen === 'title') drawOverlayTitle(world, best);
    if (screen === 'paused') {
      ctx.fillStyle = 'rgba(5, 15, 19, 0.6)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      text('PAUSED — THE MAZE WAITS', FIELD.width / 2, 240, FONT.banner, PALETTE.parchment, 'center');
    }
    if (screen === 'over') drawOverlayOver(world, best);
  }

  return { draw };
}

const PLAYER_RADIUS = 10;
