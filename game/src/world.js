// World generation: nine seeded regions in a 3x3 pass, one quest, one true
// clue, and gear placed before the hazards it gates. DOM-free so Node can
// smoke-test generation across seeds.
import { makeRng, pick, randInt, shuffle } from './rng.js';

export const REGION_W = 26;
export const REGION_H = 15;
// Snake numbering: 1 2 3 / 6 5 4 / 7 8 9, so 1->2->...->9 is always a path.
export const REGION_POS = [
  [0, 0], [1, 0], [2, 0],
  [2, 1], [1, 1], [0, 1],
  [0, 2], [1, 2], [2, 2],
];
const NAME_POOLS = [
  ['Trailhead', 'First Cairn', 'Pine Gate'],
  ['Scree Slope', 'Loose Shale', 'Echo Gully'],
  ['Ice Field', 'Glass Shelf', 'Frozen Tarn'],
  ['Wind Ridge', 'Howling Col', 'Gale Saddle'],
  ['Chasm Bridge', 'Rope Span', 'The Cut'],
  ['Dark Pines', 'Night Hollow', 'Black Firwood'],
  ['Thin Ice', 'Meltwater Flats', 'Cracking Lake'],
  ['Old Shrine Steps', 'Warden Terrace', 'Stone Court'],
  ['Summit Den', 'High Reliquary', 'The Last Cairn'],
];
const THEMES = ['trailhead', 'scree', 'ice', 'wind', 'chasm', 'dark', 'thinice', 'court', 'summit'];

export const GEAR_DEFS = {
  crampons: { glyph: 'C', name: 'crampons', use: 'cross ice, no sliding', charges: 0 },
  rope: { glyph: 'R', name: 'climbing rope', use: 'cross chasms; A anchors', charges: 3 },
  lantern: { glyph: 'L', name: 'storm lantern', use: 'lights dark; F blinds', charges: 3 },
  bell: { glyph: 'b', name: 'iron bell', use: 'G rings: stuns beasts', charges: 3 },
  ward: { glyph: 'a', name: 'ward-charm', use: 'blocks curse drain', charges: 2 },
};
export const QUEST_GEAR = { relic: 'lantern', curse: 'ward', beast: 'bell' };

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < REGION_W && y < REGION_H;
export const regionOf = (state, id = state.player.region) => state.regions[id - 1];
export const tileAt = (region, x, y) => (inBounds(x, y) ? region.grid[y][x] : '#');
export function setTile(region, x, y, ch) { if (inBounds(x, y)) region.grid[y][x] = ch; }
export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

/** Neighbour region id in a compass direction, or 0 when there is none. */
export function neighbourId(id, dir) {
  const [cx, cy] = REGION_POS[id - 1];
  const nx = cx + dir.x;
  const ny = cy + dir.y;
  if (nx < 0 || ny < 0 || nx > 2 || ny > 2) return 0;
  return REGION_POS.findIndex(([x, y]) => x === nx && y === ny) + 1;
}

function blankRegion(id, rng) {
  const grid = [];
  for (let y = 0; y < REGION_H; y += 1) {
    const row = [];
    for (let x = 0; x < REGION_W; x += 1) {
      const border = x === 0 || y === 0 || x === REGION_W - 1 || y === REGION_H - 1;
      row.push(border ? (rng() < 0.25 ? '^' : '#') : '.');
    }
    grid.push(row);
  }
  return {
    id, name: pick(rng, NAME_POOLS[id - 1]), theme: THEMES[id - 1],
    grid, enemies: [], items: [], exits: {}, changedTiles: new Set(),
  };
}

function scatter(region, rng, ch, count, area = {}) {
  const x0 = area.x0 ?? 2; const x1 = area.x1 ?? REGION_W - 3;
  const y0 = area.y0 ?? 2; const y1 = area.y1 ?? REGION_H - 3;
  let placed = 0;
  for (let tries = 0; tries < count * 30 && placed < count; tries += 1) {
    const x = randInt(rng, x0, x1);
    const y = randInt(rng, y0, y1);
    if (region.grid[y][x] === '.') { region.grid[y][x] = ch; placed += 1; }
  }
}

function blob(region, rng, ch, cx, cy, radius) {
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      if (inBounds(x, y) && x > 0 && y > 0 && x < REGION_W - 1 && y < REGION_H - 1
        && Math.abs(x - cx) + Math.abs(y - cy) <= radius + (rng() < 0.4 ? 1 : 0)
        && region.grid[y][x] === '.') region.grid[y][x] = ch;
    }
  }
}

function carveExits(region) {
  const midX = Math.floor(REGION_W / 2);
  const midY = Math.floor(REGION_H / 2);
  const spots = {
    '0,-1': [midX, 0], '0,1': [midX, REGION_H - 1],
    '-1,0': [0, midY], '1,0': [REGION_W - 1, midY],
  };
  for (const [name, dir] of Object.entries({ N: { x: 0, y: -1 }, S: { x: 0, y: 1 }, W: { x: -1, y: 0 }, E: { x: 1, y: 0 } })) {
    const to = neighbourId(region.id, dir);
    if (!to) continue;
    const [x, y] = spots[`${dir.x},${dir.y}`];
    region.grid[y][x] = '+';
    // Keep the approach tile clear so exits are never sealed by scenery.
    region.grid[y - dir.y][x - dir.x] = '.';
    region.exits[name] = { x, y, to, dir };
  }
}

function decorate(region, rng) {
  const t = region.theme;
  scatter(region, rng, '^', randInt(rng, 3, 6));
  if (t === 'trailhead') {
    scatter(region, rng, 'T', 7);
    region.grid[7][3] = '<'; // the way home: win by returning here
    region.grid[5][6] = '!'; // the true clue, carved on a sign stone
    region.grid[9][6] = '*';
  } else if (t === 'scree') {
    scatter(region, rng, '%', 34); scatter(region, rng, 'T', 4);
    region.grid[4][18] = '*'; region.grid[5][18] = ','; region.grid[5][19] = ',';
    region.grid[10][7] = '*'; region.grid[10][8] = ',';
  } else if (t === 'ice') {
    blob(region, rng, '=', 13, 7, 6); blob(region, rng, '=', 7, 4, 3); blob(region, rng, '=', 19, 10, 3);
    scatter(region, rng, '"', 8);
  } else if (t === 'wind') {
    scatter(region, rng, '"', 16); scatter(region, rng, '^', 8);
    region.grid[7][13] = '*';
  } else if (t === 'chasm') {
    // A chasm band across the middle; only the rope makes it crossable.
    for (let y = 1; y < REGION_H - 1; y += 1) {
      region.grid[y][12] = 'v'; region.grid[y][13] = 'v';
    }
    region.grid[7][12] = '='; region.grid[7][13] = '='; // one icy ledge
    scatter(region, rng, '%', 10);
  } else if (t === 'dark') {
    scatter(region, rng, 'T', 30); scatter(region, rng, '"', 14);
    region.grid[7][13] = '*';
  } else if (t === 'thinice') {
    blob(region, rng, ':', 13, 7, 6); blob(region, rng, '~', 13, 7, 2);
    scatter(region, rng, '=', 12); scatter(region, rng, '"', 8);
  } else if (t === 'court') {
    scatter(region, rng, '#', 10); scatter(region, rng, '%', 12);
    region.grid[4][6] = '*'; region.grid[10][19] = '*';
    region.grid[4][7] = ','; region.grid[10][18] = ',';
  } else if (t === 'summit') {
    scatter(region, rng, '"', 18); scatter(region, rng, '=', 10); scatter(region, rng, '^', 8);
    region.grid[3][13] = '*'; region.grid[11][13] = '*';
  }
}

function freeTile(region, rng, avoid = []) {
  for (let tries = 0; tries < 200; tries += 1) {
    const x = randInt(rng, 2, REGION_W - 3);
    const y = randInt(rng, 2, REGION_H - 3);
    if (region.grid[y][x] === '.' && !avoid.some((a) => a.x === x && a.y === y)) return { x, y };
  }
  return { x: 3, y: 3 };
}

const ENEMY_PLAN = {
  1: [], 2: ['imp'], 3: ['hound'], 4: ['hound', 'raven'], 5: ['imp', 'warden'],
  6: ['imp', 'imp'], 7: ['hound', 'imp'], 8: ['warden', 'raven'], 9: ['warden', 'hound'],
};

/** Build a fresh run. Enemy objects are created by actors.js via `spawn`. */
export function createWorld(seed, spawn) {
  const rng = makeRng(seed);
  const questType = pick(rng, ['relic', 'curse', 'beast']);
  const targetRegion = pick(rng, [8, 9, 9]);
  const regions = [];
  for (let id = 1; id <= 9; id += 1) {
    const region = blankRegion(id, rng);
    decorate(region, rng);
    carveExits(region);
    regions.push(region);
  }
  // Gear gating order: every tool sits before the hazard that needs it.
  const gearPlan = [
    ['crampons', 2], ['rope', 3], ['lantern', 4],
    [QUEST_GEAR[questType] === 'lantern' ? 'ward' : QUEST_GEAR[questType], 6],
  ];
  for (const [gear, regionId] of gearPlan) {
    const region = regions[regionId - 1];
    const spot = freeTile(region, rng);
    region.items.push({ kind: 'gear', gear, x: spot.x, y: spot.y, glyph: GEAR_DEFS[gear].glyph });
  }
  // Quest objective in the target region.
  const target = regions[targetRegion - 1];
  const questNames = {
    relic: 'Recover the Sun Relic (&) and bring it home',
    curse: 'Break the curse at the shrine (S): channel with E, 3 turns',
    beast: 'Drive out the Hollow Beast (B): wound it in 3 regions',
  };
  let objective = null;
  if (questType === 'relic') {
    const spot = freeTile(target, rng);
    objective = { kind: 'relic', x: spot.x, y: spot.y, glyph: '&' };
    target.items.push(objective);
  } else if (questType === 'curse') {
    target.grid[7][20] = 'S';
    // Cursed ground around the shrine drains the unwarded.
    for (let y = 4; y <= 10; y += 1) for (let x = 17; x <= 23; x += 1) {
      if (target.grid[y][x] === '.') target.grid[y][x] = 'x';
    }
    target.grid[7][20] = 'S';
    objective = { kind: 'shrine', x: 20, y: 7, glyph: 'S' };
  } else {
    objective = { kind: 'beast', x: 19, y: 7, glyph: 'B' };
    target.grid[7][19] = '.';
  }
  const neededGear = GEAR_DEFS[QUEST_GEAR[questType]].name;
  const clue = `CLUE (true): the ${questType} waits in region ${targetRegion} `
    + `(${target.name}). Carry the ${neededGear}. Crampons in 2, rope in 3, lantern in 4.`;
  const state = {
    seed: String(seed), rng, regions, turn: 0, over: false, victory: false,
    cause: '', banner: '', bannerTurns: 0, changed: false, windDir: { x: 1, y: 0 },
    quest: {
      type: questType, targetRegion, name: questNames[questType],
      done: false, stage: 0, objective,
    },
    clue, log: [], visited: new Set([1]), regionsReached: 1, kills: 0,
    player: {
      x: 4, y: 7, region: 1, hp: 12, maxHp: 12, stam: 5, maxStam: 5,
      gear: {}, braced: false, anchored: false, slowed: false, hasRelic: false,
      crackTurns: 0,
    },
  };
  for (const region of regions) {
    for (const kind of ENEMY_PLAN[region.id]) {
      const spot = freeTile(region, rng, [{ x: 4, y: 7 }]);
      region.enemies.push(spawn(kind, spot.x, spot.y));
    }
  }
  if (questType === 'beast') {
    const beast = spawn('beast', objective.x, objective.y);
    target.enemies.push(beast);
    state.quest.beast = beast;
  }
  log(state, 'The mountain calls. Read the clue stone (!), then head east.');
  log(state, clue);
  return state;
}

/** Damage the player, honouring brace; sets death. Returns damage dealt. */
export function damagePlayer(state, amount, cause) {
  const p = state.player;
  if (state.over) return 0;
  if (p.braced) {
    p.braced = false;
    log(state, `You brace and shrug off the ${cause}!`);
    return 0;
  }
  p.hp -= amount;
  log(state, `${cause} hits you for ${amount}. HP ${Math.max(0, p.hp)}/${p.maxHp}.`);
  if (p.hp <= 0) {
    state.over = true;
    state.victory = false;
    state.cause = cause;
  }
  return amount;
}

export function giveGear(state, gear) {
  state.player.gear[gear] = { charges: GEAR_DEFS[gear].charges };
  log(state, `Picked up the ${GEAR_DEFS[gear].name}: ${GEAR_DEFS[gear].use}.`);
}
export const hasGear = (state, gear) => Boolean(state.player.gear[gear]);

/**
 * The return journey: once the quest is done the pass itself changes.
 * Avalanche seals a shortcut, meltwater floods low ground, wind reverses,
 * and hungrier beasts move in. Changed tiles are marked for the renderer.
 */
export function changePass(state, spawn) {
  if (state.changed) return;
  state.changed = true;
  state.banner = 'THE PASS HAS CHANGED — avalanche, meltwater, reversed wind. Get home!';
  state.bannerTurns = 6;
  state.windDir = { x: -1, y: 0 };
  // Avalanche seals the region 5 <-> 6 shortcut exit.
  for (const id of [5, 6]) {
    const region = state.regions[id - 1];
    for (const exit of Object.values(region.exits)) {
      if (exit.to === (id === 5 ? 6 : 5)) {
        setTile(region, exit.x, exit.y, 'X');
        region.changedTiles.add(key(exit.x, exit.y));
        delete region.exits[Object.keys(region.exits).find((k) => region.exits[k] === exit)];
      }
    }
  }
  // Meltwater floods low tiles in the scree and thin-ice regions.
  for (const id of [2, 7]) {
    const region = state.regions[id - 1];
    for (let y = 9; y < REGION_H - 1; y += 1) {
      for (let x = 2; x < REGION_W - 2; x += 1) {
        if (['.', '%', ':'].includes(region.grid[y][x]) && state.rng() < 0.55) {
          region.grid[y][x] = '~';
          region.changedTiles.add(key(x, y));
        }
      }
    }
  }
  // Hungrier beasts move into regions 3, 4 and 6.
  for (const id of [3, 4, 6]) {
    const region = state.regions[id - 1];
    const spot = freeTile(region, state.rng, [state.player]);
    const beast = spawn('hound', spot.x, spot.y);
    beast.name = 'hunger-hound';
    beast.hp = beast.maxHp = 5;
    region.enemies.push(beast);
    region.changedTiles.add(key(spot.x, spot.y));
  }
  log(state, 'Avalanche seals the 5-6 shortcut. Meltwater floods regions 2 and 7.');
  log(state, 'Wind now blows WEST, harder. Hunger-hounds prowl 3, 4 and 6.');
}
