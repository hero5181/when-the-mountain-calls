// Actors: enemy kinds, telegraphed intents, and the enemy phase.
// Every enemy declares its next move BEFORE the player acts, so each turn
// is a readable tactical choice: step aside, brace, shove, or spend gear.
import { REGION_H, REGION_W, damagePlayer, log, regionOf, tileAt } from './world.js';

export const ENEMY_DEFS = {
  hound: { glyph: 'h', name: 'gale-hound', hp: 4, dmg: 2, color: '#ffb347' },
  warden: { glyph: 'W', name: 'stone warden', hp: 8, dmg: 3, color: '#c9c9d6' },
  imp: { glyph: 'i', name: 'snow imp', hp: 3, dmg: 1, color: '#9fe8ff' },
  raven: { glyph: 'r', name: 'storm raven', hp: 2, dmg: 1, color: '#d6a6ff' },
  beast: { glyph: 'B', name: 'Hollow Beast', hp: 9, dmg: 3, color: '#ff5d5d' },
};

export function spawnEnemy(kind, x, y) {
  const def = ENEMY_DEFS[kind];
  return {
    kind, glyph: def.glyph, name: def.name, x, y,
    hp: def.hp, maxHp: def.hp, dmg: def.dmg, color: def.color,
    intent: { type: 'wait', tiles: [], desc: 'waits' }, stunned: 0, alerted: false,
  };
}

const DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const enemyAt = (region, x, y) => region.enemies.find((e) => e.x === x && e.y === y);
const solidForEnemy = (ch) => ['#', '^', 'T', 'v', '~', 'X', 'S', '*'].includes(ch);

function stepToward(state, enemy) {
  const p = state.player;
  const region = regionOf(state);
  const options = DIRS
    .map((d) => ({ x: enemy.x + d.x, y: enemy.y + d.y }))
    .filter((t) => !solidForEnemy(tileAt(region, t.x, t.y)) && !enemyAt(region, t.x, t.y)
      && !(t.x === p.x && t.y === p.y))
    .sort((a, b) => dist(a, p) - dist(b, p));
  return options[0] || null;
}

/** Decide (and publish) what each enemy in the player's region does next. */
export function computeIntents(state) {
  const p = state.player;
  const region = regionOf(state);
  for (const enemy of region.enemies) {
    if (enemy.stunned > 0) {
      enemy.intent = { type: 'stunned', tiles: [], desc: `is stunned (${enemy.stunned})` };
      continue;
    }
    const d = dist(enemy, p);
    if (enemy.kind === 'hound' || enemy.kind === 'beast') {
      const aligned = enemy.x === p.x || enemy.y === p.y;
      if (aligned && d >= 2 && d <= 5) {
        const dir = { x: Math.sign(p.x - enemy.x), y: Math.sign(p.y - enemy.y) };
        const tiles = [];
        for (let i = 1; i <= d; i += 1) tiles.push({ x: enemy.x + dir.x * i, y: enemy.y + dir.y * i });
        enemy.intent = {
          type: 'lunge', tiles, dir,
          desc: `will LUNGE ${dir.x > 0 ? 'east' : dir.x < 0 ? 'west' : dir.y > 0 ? 'south' : 'north'} (red tiles, ${enemy.dmg} dmg)`,
        };
        continue;
      }
    }
    if (enemy.kind === 'warden' && d <= 3) {
      const tiles = [];
      for (let y = p.y - 1; y <= p.y + 1; y += 1) {
        for (let x = p.x - 1; x <= p.x + 1; x += 1) tiles.push({ x, y });
      }
      enemy.intent = { type: 'slam', tiles, desc: `will SLAM the marked 3x3 (${enemy.dmg} dmg)` };
      continue;
    }
    if (d === 1) {
      enemy.intent = {
        type: 'strike', tiles: [{ x: p.x, y: p.y }],
        desc: `will strike your tile (${enemy.dmg} dmg)`,
      };
      continue;
    }
    if (enemy.kind === 'raven' && d <= 4) {
      enemy.intent = {
        type: 'swoop', tiles: [{ x: p.x, y: p.y }],
        desc: `will SWOOP onto your tile (${enemy.dmg} dmg)`,
      };
      continue;
    }
    const step = stepToward(state, enemy);
    enemy.intent = step
      ? { type: 'move', tiles: [step], to: step, desc: 'stalks closer' }
      : { type: 'wait', tiles: [], desc: 'waits' };
  }
}

/** All tiles currently marked dangerous, for rendering and prompts. */
export function dangerTiles(state) {
  const set = new Set();
  for (const enemy of regionOf(state).enemies) {
    if (['lunge', 'slam', 'strike', 'swoop'].includes(enemy.intent.type)) {
      for (const t of enemy.intent.tiles) set.add(`${t.x},${t.y}`);
    }
  }
  return set;
}

function executeIntent(state, enemy) {
  const p = state.player;
  const region = regionOf(state);
  const intent = enemy.intent;
  if (enemy.stunned > 0) { enemy.stunned -= 1; return; }
  if (intent.type === 'move' && intent.to) {
    if (!enemyAt(region, intent.to.x, intent.to.y) && !(intent.to.x === p.x && intent.to.y === p.y)) {
      enemy.x = intent.to.x; enemy.y = intent.to.y;
    }
    // Alerted (scree noise) or hunger-hounds on the return take a second step.
    if ((enemy.alerted || state.changed) && dist(enemy, p) > 1) {
      const step = stepToward(state, enemy);
      if (step) { enemy.x = step.x; enemy.y = step.y; }
    }
    return;
  }
  if (intent.type === 'lunge') {
    const hit = intent.tiles.some((t) => t.x === p.x && t.y === p.y);
    // The hound ends its lunge beside (or on) the last marked tile.
    const end = intent.tiles[intent.tiles.length - 1];
    const stop = { x: end.x - intent.dir.x, y: end.y - intent.dir.y };
    if (!solidForEnemy(tileAt(region, stop.x, stop.y)) && !enemyAt(region, stop.x, stop.y)) {
      enemy.x = stop.x; enemy.y = stop.y;
    }
    if (hit) damagePlayer(state, enemy.dmg, `${enemy.name} lunge`);
    else log(state, `The ${enemy.name} lunges through empty air.`);
    return;
  }
  if (intent.type === 'slam') {
    if (intent.tiles.some((t) => t.x === p.x && t.y === p.y)) {
      damagePlayer(state, enemy.dmg, `${enemy.name} slam`);
    } else log(state, `The ${enemy.name} slams cracked stone, missing you.`);
    return;
  }
  if (intent.type === 'strike' || intent.type === 'swoop') {
    if (intent.tiles.some((t) => t.x === p.x && t.y === p.y)) {
      const before = p.hp;
      damagePlayer(state, enemy.dmg, enemy.name);
      // Brace counter: a blocked strike is answered.
      if (before === p.hp && dist(enemy, p) === 1) {
        enemy.hp -= 2;
        log(state, `Your brace counters the ${enemy.name} for 2!`);
      }
    }
    if (intent.type === 'swoop' && dist(enemy, p) > 1) {
      const step = stepToward(state, enemy);
      if (step) { enemy.x = step.x; enemy.y = step.y; }
    }
  }
}

/** Enemies act on their published intents, then publish the next ones. */
export function enemyPhase(state) {
  const region = regionOf(state);
  for (const enemy of [...region.enemies]) {
    if (state.over) break;
    if (enemy.hp > 0) executeIntent(state, enemy);
  }
  region.enemies = region.enemies.filter((e) => {
    if (e.hp > 0) return true;
    state.kills += 1;
    log(state, `The ${e.name} is defeated.`);
    return false;
  });
  computeIntents(state);
}

export { REGION_W, REGION_H };
