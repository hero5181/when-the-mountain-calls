// Canvas rendering: big ASCII map, readable panels (seed, region, quest,
// clue, gear, telegraphed intents), minimap, prompt line and end report.
import { dangerTiles } from './actors.js';
import { GEAR_DEFS, REGION_H, REGION_POS, REGION_W, hasGear, key, regionOf } from './world.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;
const CELL = 29;
const MAP_X = 16;
const MAP_Y = 66;
const PANEL_X = 786;
const PANEL_W = 478;
const FONT = 'ui-monospace, "DejaVu Sans Mono", Menlo, monospace';

const TILE_STYLE = {
  '#': ['#3a4157', '#8b93ad'], '^': ['#2c3247', '#aeb6cf'], T: ['#123524', '#4ade80'],
  '.': ['#171c2b', '#39415c'], '=': ['#164e63', '#a5f3fc'], '%': ['#3f2f1d', '#d6a35c'],
  '"': ['#27324d', '#e2e8f0'], '~': ['#0c3a5e', '#38bdf8'], ':': ['#155e75', '#cffafe'],
  v: ['#05070d', '#475569'], '*': ['#431407', '#fb923c'], ',': ['#33270f', '#facc15'],
  f: ['#7c2d12', '#fdba74'], '+': ['#14532d', '#86efac'], '<': ['#713f12', '#fde68a'],
  '!': ['#4a044e', '#f0abfc'], S: ['#3b0764', '#c084fc'], x: ['#2e1065', '#a78bfa'],
  X: ['#450a0a', '#f87171'],
};
const ITEM_COLOR = { C: '#fde68a', R: '#fca5a5', L: '#fde047', b: '#e7e5e4', a: '#c4b5fd', '&': '#fbbf24' };

function text(ctx, str, x, y, size, color, bold = false, align = 'left') {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(str, x, y);
}

function wrap(ctx, str, size, maxWidth, bold = false) {
  ctx.font = `${bold ? '700 ' : ''}${size}px ${FONT}`;
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  return lines;
}

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = '#101625';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  text(ctx, title, x + 12, y + 7, 16, '#fbbf24', true);
  return y + 32;
}

function drawMap(ctx, state) {
  const region = regionOf(state);
  const p = state.player;
  const danger = dangerTiles(state);
  const dark = region.theme === 'dark' && !hasGear(state, 'lantern');
  ctx.fillStyle = '#0b0f1a';
  ctx.fillRect(MAP_X - 4, MAP_Y - 4, REGION_W * CELL + 8, REGION_H * CELL + 8);
  for (let y = 0; y < REGION_H; y += 1) {
    for (let x = 0; x < REGION_W; x += 1) {
      const ch = region.grid[y][x];
      const px = MAP_X + x * CELL;
      const py = MAP_Y + y * CELL;
      const [bg, fg] = TILE_STYLE[ch] || TILE_STYLE['.'];
      const unseen = dark && Math.abs(x - p.x) + Math.abs(y - p.y) > 3;
      ctx.fillStyle = unseen ? '#05070d' : bg;
      ctx.fillRect(px, py, CELL - 1, CELL - 1);
      if (danger.has(key(x, y)) && !unseen) {
        ctx.fillStyle = 'rgba(220,38,38,0.55)';
        ctx.fillRect(px, py, CELL - 1, CELL - 1);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, CELL - 3, CELL - 3);
      }
      if (region.changedTiles.has(key(x, y))) {
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 2, py + 2, CELL - 5, CELL - 5);
      }
      if (!unseen && ch !== '.') {
        text(ctx, ch, px + CELL / 2, py + 2, 24, fg, true, 'center');
      }
    }
  }
  for (const item of region.items) {
    const px = MAP_X + item.x * CELL;
    const py = MAP_Y + item.y * CELL;
    ctx.fillStyle = '#422006';
    ctx.fillRect(px + 2, py + 2, CELL - 5, CELL - 5);
    text(ctx, item.glyph, px + CELL / 2, py + 2, 24, ITEM_COLOR[item.glyph] || '#fde68a', true, 'center');
  }
  for (const enemy of region.enemies) {
    const px = MAP_X + enemy.x * CELL;
    const py = MAP_Y + enemy.y * CELL;
    ctx.fillStyle = enemy.stunned > 0 ? '#334155' : '#450a0a';
    ctx.fillRect(px + 1, py + 1, CELL - 3, CELL - 3);
    text(ctx, enemy.glyph, px + CELL / 2, py + 1, 25, enemy.color, true, 'center');
    ctx.fillStyle = '#111827';
    ctx.fillRect(px + 3, py + CELL - 6, CELL - 7, 4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(px + 3, py + CELL - 6, (CELL - 7) * Math.max(0, enemy.hp) / enemy.maxHp, 4);
    if (enemy.stunned > 0) text(ctx, 'z', px + CELL - 8, py, 14, '#93c5fd', true);
  }
  const px = MAP_X + p.x * CELL;
  const py = MAP_Y + p.y * CELL;
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(px, py, CELL - 1, CELL - 1);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.strokeRect(px + 1, py + 1, CELL - 3, CELL - 3);
  text(ctx, '@', px + CELL / 2, py + 1, 26, '#fef08a', true, 'center');
  if (dark) text(ctx, 'DARK — a storm lantern (region 4) lights this place', MAP_X + 8, MAP_Y + REGION_H * CELL - 24, 16, '#fde047', true);
  if (state.bannerTurns > 0 && state.banner) {
    ctx.fillStyle = 'rgba(88,28,135,0.92)';
    ctx.fillRect(MAP_X, MAP_Y, REGION_W * CELL, 58);
    const lines = wrap(ctx, state.banner, 21, REGION_W * CELL - 24, true);
    lines.slice(0, 2).forEach((line, i) => text(ctx, line, MAP_X + 12, MAP_Y + 6 + i * 25, 21, '#fdf4ff', true));
  }
}

function drawMinimapAndLegend(ctx, state) {
  const y = MAP_Y + REGION_H * CELL + 14;
  text(ctx, 'PASS MAP (3x3)', MAP_X, y, 16, '#fbbf24', true);
  const cell = 36;
  for (let id = 1; id <= 9; id += 1) {
    const [cx, cy] = REGION_POS[id - 1];
    const px = MAP_X + cx * (cell + 4);
    const py = y + 24 + cy * (cell + 4);
    const here = state.player.region === id;
    ctx.fillStyle = here ? '#1d4ed8' : state.visited.has(id) ? '#1e293b' : '#0f172a';
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = here ? '#facc15' : '#475569';
    ctx.lineWidth = here ? 3 : 1;
    ctx.strokeRect(px, py, cell, cell);
    const mark = here ? '@' : id === state.quest.targetRegion && !state.quest.done ? '*' : id === 1 ? '<' : String(id);
    text(ctx, mark, px + cell / 2, py + 5, 22, here ? '#fef08a' : '#e2e8f0', true, 'center');
    if (here) text(ctx, String(id), px + cell - 11, py + cell - 15, 13, '#fef08a', true);
  }
  const lx = MAP_X + 3 * (cell + 4) + 26;
  text(ctx, 'TERRAIN LEGEND    @ you   * quest   < home', lx, y, 16, '#fbbf24', true);
  const legend = [
    '= ice (slide; crampons stop it)   % scree (noise alerts foes)',
    '" deep snow (slow)   v chasm (needs rope)   ~ water   : thin ice',
    '* brazier + , oil = fire spreads   x cursed ground (ward-charm)',
    'X avalanche rubble   + exit to next region   ! clue stone',
    'Red tiles = telegraphed danger next turn. Pink outline = changed.',
  ];
  legend.forEach((line, i) => text(ctx, line, lx, y + 26 + i * 21, 16, '#cbd5e1'));
  const region = regionOf(state);
  text(ctx, `Region ${region.id}/9 ${region.name} — exits: ${Object.entries(region.exits).map(([d, e]) => `${d}->${e.to}`).join('  ') || 'none'}`,
    lx, y + 26 + 5 * 21, 15, '#93c5fd', true);
}

function drawSidePanel(ctx, state) {
  const p = state.player;
  let y = panel(ctx, PANEL_X, MAP_Y, PANEL_W, 96, `QUEST — ${state.quest.type.toUpperCase()}${state.quest.done ? ' (DONE: GO HOME)' : ''}`);
  for (const line of wrap(ctx, state.quest.name, 18, PANEL_W - 24, true)) {
    text(ctx, line, PANEL_X + 12, y, 18, '#f8fafc', true); y += 22;
  }
  text(ctx, `Target: region ${state.quest.targetRegion} (${state.regions[state.quest.targetRegion - 1].name})   Stage ${state.quest.stage}`, PANEL_X + 12, y + 2, 16, '#93c5fd');

  y = panel(ctx, PANEL_X, MAP_Y + 102, PANEL_W, 96, 'TRUE CLUE');
  wrap(ctx, state.clue.replace('CLUE (true): ', ''), 16, PANEL_W - 24).slice(0, 3)
    .forEach((line, i) => text(ctx, line, PANEL_X + 12, y + i * 20, 16, '#f0abfc'));

  y = panel(ctx, PANEL_X, MAP_Y + 204, PANEL_W, 128, 'GEAR (gates hazards + active abilities)');
  Object.entries(GEAR_DEFS).forEach(([gear, def], i) => {
    const owned = p.gear[gear];
    const charges = owned && def.charges ? ` (${owned.charges})` : '';
    const label = owned ? `${def.glyph} ${def.name}${charges} — ${def.use}` : `${def.glyph} ${def.name} — not found yet`;
    text(ctx, label, PANEL_X + 12, y + i * 19, 15, owned ? '#fde68a' : '#64748b', Boolean(owned));
  });

  y = panel(ctx, PANEL_X, MAP_Y + 338, PANEL_W, 104, 'ENEMY INTENTS (telegraphed — plan around them)');
  const foes = regionOf(state).enemies;
  if (!foes.length) text(ctx, 'No foes here. Breathe.', PANEL_X + 12, y, 17, '#94a3b8');
  let intentY = y;
  for (const enemy of foes.slice(0, 4)) {
    const line = `${enemy.glyph} ${enemy.name} (HP ${enemy.hp}) ${enemy.intent.desc}`;
    const parts = wrap(ctx, line, 15, PANEL_W - 24).slice(0, 2);
    parts.forEach((part, j) => text(ctx, part, PANEL_X + 12, intentY + j * 18, 15, enemy.color, j === 0));
    intentY += parts.length * 18 + 3;
    if (intentY > MAP_Y + 338 + 96) break;
  }

  y = panel(ctx, PANEL_X, MAP_Y + 448, PANEL_W, 140, 'CONTROLS + LOG');
  const controls = [
    'Move/attack: arrows/WASD/vi-keys (bump=strike)',
    'Shift+arrow SHOVE (2 stam): ice/fire/chasm/stone',
    'B brace (block+counter)   . wait   E channel',
    'F flare   G bell   A anchor   R restart   N seed',
  ];
  controls.forEach((line, i) => text(ctx, line, PANEL_X + 12, y + i * 20, 15, '#cbd5e1'));
  const lastLog = state.log[state.log.length - 1] || '';
  wrap(ctx, `> ${lastLog}`, 13, PANEL_W - 24).slice(0, 2)
    .forEach((line, i) => text(ctx, line, PANEL_X + 12, y + 84 + i * 16, 13, '#a5b4fc'));
}

/** The one-line tactical prompt: names the threat and the real options. */
export function promptFor(state) {
  const p = state.player;
  const region = regionOf(state);
  const danger = dangerTiles(state);
  const threatened = region.enemies.filter((e) => ['lunge', 'slam', 'strike', 'swoop'].includes(e.intent.type));
  if (state.quest.done && p.region === 1) return 'HOME IS IN SIGHT: step on < to win. Mind the changed pass behind you.';
  if (threatened.length) {
    const e = threatened[0];
    const inDanger = danger.has(key(p.x, p.y));
    const options = ['step off the red tiles', 'brace (B)', 'shove it onto ice/fire/chasm (Shift+dir)'];
    if (hasGear(state, 'lantern') && p.gear.lantern.charges > 0) options.push('burn a lantern charge (F)');
    if (hasGear(state, 'bell') && p.gear.bell.charges > 0) options.push('ring the iron bell (G)');
    return `${e.glyph} ${e.name} ${e.intent.desc}. ${inDanger ? 'YOU ARE IN THE RED.' : 'Red tiles are marked.'} Choose: ${options.join(', ')}.`;
  }
  if (region.theme === 'wind') {
    return `Wind will gust ${state.windDir.x > 0 ? 'EAST' : 'WEST'} after your move${state.changed ? ' (reversed + stronger!)' : ''}. Anchor rope (A), brace (B), or use the push.`;
  }
  if (state.quest.done) return 'Quest done and the pass has changed: avalanche, floodwater, hunger-hounds. Return to region 1, step on <.';
  return `Region ${region.id}/9 ${region.name}. Quest target: region ${state.quest.targetRegion}. Gear gates the hazards ahead — check the clue.`;
}

function drawEnd(ctx, state) {
  ctx.fillStyle = 'rgba(5,8,16,0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const title = state.victory ? '*** YOU CAME HOME ***' : '*** THE MOUNTAIN KEEPS YOU ***';
  text(ctx, title, VIEW_W / 2, 150, 44, state.victory ? '#fde68a' : '#f87171', true, 'center');
  const lines = [
    `Outcome: ${state.victory ? 'quest complete, returned to region 1 alive' : `died — ${state.cause}`}`,
    `Seed: ${state.seed}    Quest: ${state.quest.type} (target region ${state.quest.targetRegion})`,
    `Regions reached: ${state.regionsReached}/9    Turns: ${state.turn}    Foes defeated: ${state.kills}`,
    `Gear carried: ${Object.keys(state.player.gear).map((g) => GEAR_DEFS[g].name).join(', ') || 'none'}`,
    state.quest.done ? 'The quest was completed before the end.' : 'The quest was left unfinished.',
    '',
    'Press R to retry this seed, or N for a new seed.',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 240 + i * 38, 24, '#e2e8f0', i === 0, 'center'));
  text(ctx, 'All ASCII art & code original — no external assets.', VIEW_W / 2, 560, 18, '#94a3b8', false, 'center');
}

export function render(ctx, state) {
  const p = state.player;
  const region = regionOf(state);
  ctx.fillStyle = '#0b0f1a';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'WHEN THE MOUNTAIN CALLS', 16, 10, 30, '#f8fafc', true);
  text(ctx, `seed ${state.seed}   region ${region.id}/9 ${region.name}   turn ${state.turn}`,
    520, 16, 19, '#93c5fd', true);
  const hpBar = '#'.repeat(Math.max(0, p.hp)) + '-'.repeat(Math.max(0, p.maxHp - p.hp));
  text(ctx, `HP [${hpBar}] ${Math.max(0, p.hp)}/${p.maxHp}  STAM ${p.stam}/${p.maxStam}${p.braced ? '  BRACED' : ''}${p.anchored ? '  ANCHORED' : ''}`,
    520, 38, 17, p.hp <= 4 ? '#f87171' : '#86efac', true);

  drawMap(ctx, state);
  drawMinimapAndLegend(ctx, state);
  drawSidePanel(ctx, state);

  // Prompt bar: the tactical choice, in big type.
  ctx.fillStyle = '#1c1408';
  ctx.fillRect(12, 668, VIEW_W - 24, 88);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 668, VIEW_W - 24, 88);
  wrap(ctx, promptFor(state), 21, VIEW_W - 56, true).slice(0, 3)
    .forEach((line, i) => text(ctx, line, 28, 678 + i * 26, 21, '#fef3c7', true));
  text(ctx, 'All ASCII art & code original — no external assets.  H help is the CONTROLS panel.',
    VIEW_W - 16, 764, 15, '#64748b', false, 'right');
  if (state.over) drawEnd(ctx, state);
}
