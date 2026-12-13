// Player verbs and turn resolution: move/bump, shove, brace, gear abilities,
// terrain effects, quest interactions, and the win/death checks.
import { computeIntents, dist, enemyAt, enemyPhase, spawnEnemy } from './actors.js';
import {
  GEAR_DEFS, changePass, damagePlayer, giveGear, hasGear, key, log,
  neighbourId, regionOf, setTile, tileAt,
} from './world.js';

const BLOCKING = ['#', '^', 'T', 'X', 'S', '*'];
const HAZARD = { v: 'the chasm', '~': 'meltwater', '*': 'the brazier fire' };

function completeQuest(state, how) {
  if (state.quest.done) return;
  state.quest.done = true;
  log(state, `QUEST COMPLETE: ${how}. Now return to region 1 and step on <.`);
  changePass(state, spawnEnemy);
  computeIntents(state);
}

function killEnemy(state, region, enemy, how) {
  enemy.hp = 0;
  state.kills += 1;
  region.enemies = region.enemies.filter((e) => e !== enemy);
  log(state, `The ${enemy.name} ${how}.`);
}

function hurtEnemy(state, region, enemy, amount, how) {
  enemy.hp -= amount;
  log(state, `${how} the ${enemy.name} for ${amount} (HP ${Math.max(0, enemy.hp)}/${enemy.maxHp}).`);
  if (enemy.kind === 'beast' && state.quest.type === 'beast' && !state.quest.done) {
    const stage = state.quest.stage;
    if (enemy.hp <= 0 || stage >= 2) {
      killEnemy(state, region, enemy, 'is driven out of the pass, howling');
      completeQuest(state, 'the Hollow Beast is driven out');
      return;
    }
    if (enemy.hp <= 6 - stage * 3) {
      // Wounded, the beast flees to a neighbouring region: hunt it there.
      state.quest.stage += 1;
      region.enemies = region.enemies.filter((e) => e !== enemy);
      const fleeTo = [1, 2, 3, 4, 5, 6, 7, 8, 9]
        .filter((id) => id !== region.id && id !== 1
          && [neighbourId(region.id, { x: 1, y: 0 }), neighbourId(region.id, { x: -1, y: 0 }),
            neighbourId(region.id, { x: 0, y: 1 }), neighbourId(region.id, { x: 0, y: -1 })].includes(id));
      const destId = fleeTo[state.quest.stage % Math.max(1, fleeTo.length)] || 8;
      const dest = state.regions[destId - 1];
      enemy.x = 13; enemy.y = 7;
      if (BLOCKING.includes(tileAt(dest, enemy.x, enemy.y))) setTile(dest, enemy.x, enemy.y, '.');
      dest.enemies.push(enemy);
      state.quest.targetRegion = destId;
      log(state, `Wounded (${state.quest.stage}/3), the Hollow Beast flees to region ${destId} (${dest.name})!`);
      return;
    }
  }
  if (enemy.hp <= 0) killEnemy(state, region, enemy, 'is defeated');
}

/** Terrain the player ends a move on: ice slide, scree noise, snow, curse... */
function terrainEffects(state, dir) {
  const p = state.player;
  const region = regionOf(state);
  let tile = tileAt(region, p.x, p.y);
  if (tile === '=' && !hasGear(state, 'crampons') && dir) {
    let slid = 0;
    while (tileAt(region, p.x + dir.x, p.y + dir.y) === '='
      && !enemyAt(region, p.x + dir.x, p.y + dir.y)) {
      p.x += dir.x; p.y += dir.y; slid += 1;
    }
    const next = tileAt(region, p.x + dir.x, p.y + dir.y);
    if (!BLOCKING.includes(next) && next !== 'v' && next !== '~'
      && !enemyAt(region, p.x + dir.x, p.y + dir.y) && slid > 0) {
      p.x += dir.x; p.y += dir.y;
    } else if (BLOCKING.includes(next)) {
      damagePlayer(state, 1, 'sliding into rock without crampons');
    }
    log(state, 'Without crampons you slide across the ice!');
    tile = tileAt(region, p.x, p.y);
  }
  if (tile === '%') {
    for (const e of region.enemies) e.alerted = true;
    log(state, 'Scree clatters — everything here is alerted and moves faster.');
  }
  if (tile === '"') { p.slowed = true; log(state, 'Deep snow: your next move only digs you out.'); }
  if (tile === 'x' && !hasGear(state, 'ward')) {
    damagePlayer(state, 1, 'the curse on this ground (a ward-charm would stop it)');
  }
  if (tile === ':') {
    p.crackTurns += 1;
    log(state, 'Thin ice cracks under you — do not linger!');
  } else p.crackTurns = 0;
  if (tile === '~') damagePlayer(state, 1, 'icy meltwater');
}

function pickupAt(state) {
  const p = state.player;
  const region = regionOf(state);
  const item = region.items.find((i) => i.x === p.x && i.y === p.y);
  if (!item) return;
  region.items = region.items.filter((i) => i !== item);
  if (item.kind === 'gear') giveGear(state, item.gear);
  if (item.kind === 'relic') {
    p.hasRelic = true;
    completeQuest(state, 'you hold the Sun Relic');
  }
}

function crossExit(state, exit) {
  const p = state.player;
  const dest = state.regions[exit.to - 1];
  const back = Object.values(dest.exits).find((e) => e.to === p.region);
  p.region = exit.to;
  state.visited.add(exit.to);
  state.regionsReached = Math.max(state.regionsReached, state.visited.size);
  if (back) {
    p.x = back.x - back.dir.x;
    p.y = back.y - back.dir.y;
  } else { p.x = 13; p.y = 7; }
  p.anchored = false;
  log(state, `Region ${dest.id}/9: ${dest.name}.`);
  computeIntents(state);
}

function tryMove(state, dir) {
  const p = state.player;
  const region = regionOf(state);
  if (p.slowed) {
    p.slowed = false;
    log(state, 'You dig out of the deep snow.');
    return true;
  }
  const nx = p.x + dir.x;
  const ny = p.y + dir.y;
  const tile = tileAt(region, nx, ny);
  const enemy = enemyAt(region, nx, ny);
  if (enemy) { // bump attack
    hurtEnemy(state, region, enemy, 2, 'You strike');
    return true;
  }
  if (tile === '+') {
    const exit = Object.values(region.exits).find((e) => e.x === nx && e.y === ny);
    if (exit) { crossExit(state, exit); return true; }
  }
  if (tile === 'v' && !hasGear(state, 'rope')) {
    log(state, 'A chasm. Without a climbing rope (region 3) you cannot cross.');
    return false;
  }
  if (BLOCKING.includes(tile)) {
    if (tile === 'S') log(state, 'The cursed shrine. Press E beside it to channel (3 turns).');
    else if (tile === 'X') log(state, 'Avalanche rubble seals this way. Find another route.');
    return false;
  }
  p.x = nx; p.y = ny;
  p.anchored = false;
  if (tile === '!') log(state, state.clue);
  if (tile === '<' && state.quest.done) {
    state.over = true;
    state.victory = true;
    state.cause = 'returned home alive';
    log(state, 'You step out of the pass, alive. The mountain lets you go.');
    return true;
  }
  if (tile === '<') log(state, 'The way home. Finish the quest first, then return here.');
  pickupAt(state);
  terrainEffects(state, dir);
  return true;
}

function tryShove(state, dir) {
  const p = state.player;
  const region = regionOf(state);
  if (p.stam < 2) { log(state, 'Shove needs 2 stamina.'); return false; }
  const enemy = enemyAt(region, p.x + dir.x, p.y + dir.y);
  if (!enemy) { log(state, 'Nothing to shove that way.'); return false; }
  p.stam -= 2;
  let { x, y } = enemy;
  let moved = 0;
  for (let i = 0; i < 2; i += 1) {
    const nx = x + dir.x; const ny = y + dir.y;
    const tile = tileAt(region, nx, ny);
    if (HAZARD[tile]) {
      killEnemy(state, region, enemy, `is shoved into ${HAZARD[tile]}`);
      return true;
    }
    if (BLOCKING.includes(tile) || enemyAt(region, nx, ny)) {
      hurtEnemy(state, region, enemy, 3, 'Shoved into stone, you slam');
      return true;
    }
    x = nx; y = ny; moved += 1;
  }
  enemy.x = x; enemy.y = y;
  const landing = tileAt(region, x, y);
  if (landing === '=') { enemy.stunned = 1; log(state, `Shoved onto ice, the ${enemy.name} sprawls, stunned!`); }
  else hurtEnemy(state, region, enemy, 1, 'You shove');
  if (moved === 0) log(state, 'The shove barely moves it.');
  return true;
}

function useGear(state, verb) {
  const p = state.player;
  const region = regionOf(state);
  if (verb === 'flare') {
    if (!hasGear(state, 'lantern')) { log(state, 'No storm lantern yet (region 4).'); return false; }
    if (p.gear.lantern.charges <= 0) { log(state, 'Lantern charges spent.'); return false; }
    p.gear.lantern.charges -= 1;
    let blinded = 0;
    for (const e of region.enemies) if (dist(e, p) <= 2) { e.stunned = Math.max(e.stunned, 2); blinded += 1; }
    log(state, `Lantern flare! ${blinded} foe(s) blinded. Charges left ${p.gear.lantern.charges}.`);
    return true;
  }
  if (verb === 'bell') {
    if (!hasGear(state, 'bell')) { log(state, 'No iron bell carried.'); return false; }
    if (p.gear.bell.charges <= 0) { log(state, 'The bell has cracked silent.'); return false; }
    p.gear.bell.charges -= 1;
    let stunned = 0;
    for (const e of region.enemies) {
      if (['hound', 'beast'].includes(e.kind) && dist(e, p) <= 4) { e.stunned = Math.max(e.stunned, 2); stunned += 1; }
    }
    log(state, `The iron bell tolls — ${stunned} beast(s) stunned. Charges left ${p.gear.bell.charges}.`);
    return true;
  }
  if (verb === 'anchor') {
    if (!hasGear(state, 'rope')) { log(state, 'No rope to anchor with (region 3).'); return false; }
    p.anchored = !p.anchored;
    log(state, p.anchored ? 'Rope anchored: wind and ice cannot move you.' : 'Rope unanchored.');
    return false; // toggling is free, not a turn
  }
  return false;
}

function channelShrine(state) {
  const p = state.player;
  const region = regionOf(state);
  if (state.quest.type !== 'curse' || state.quest.done) return false;
  const shrine = state.quest.objective;
  if (p.region !== state.quest.targetRegion || dist(p, shrine) > 1) {
    log(state, 'Nothing to channel here. The shrine (S) is in the quest region.');
    return false;
  }
  state.quest.stage += 1;
  log(state, `You channel at the shrine (${state.quest.stage}/3). Hold on!`);
  if (state.quest.stage === 1) {
    for (const [x, y] of [[16, 4], [16, 10], [13, 7]]) {
      if (!enemyAt(region, x, y)) region.enemies.push(spawnEnemy('imp', x, y));
    }
    log(state, 'Curse-wraiths pour in to stop you!');
  }
  if (state.quest.stage >= 3) completeQuest(state, 'the curse is broken');
  return true;
}

/** Wind, fire spread and thin-ice collapse at the end of the player turn. */
function endOfTurnHazards(state) {
  const p = state.player;
  const region = regionOf(state);
  if (region.theme === 'wind' && !p.anchored && !p.braced && !state.over) {
    const dir = state.windDir;
    const nx = p.x + dir.x; const ny = p.y + dir.y;
    const tile = tileAt(region, nx, ny);
    if (!BLOCKING.includes(tile) && tile !== 'v' && !enemyAt(region, nx, ny)) {
      p.x = nx; p.y = ny;
      log(state, `Wind gust shoves you ${dir.x > 0 ? 'east' : 'west'}! (A anchors your rope.)`);
      pickupAt(state);
    }
  }
  // Oil catches from braziers and fire spreads one tile a turn.
  const ignite = [];
  for (let y = 1; y < region.grid.length - 1; y += 1) {
    for (let x = 1; x < region.grid[y].length - 1; x += 1) {
      if (region.grid[y][x] !== ',') continue;
      const nearFire = [[1, 0], [-1, 0], [0, 1], [0, -1]]
        .some(([dx, dy]) => ['*', 'f'].includes(tileAt(region, x + dx, y + dy)));
      if (nearFire) ignite.push([x, y]);
    }
  }
  for (const [x, y] of ignite) setTile(region, x, y, 'f');
  if (ignite.length) log(state, 'Oil catches fire and spreads!');
  if (tileAt(region, p.x, p.y) === 'f') damagePlayer(state, 2, 'burning oil');
  for (const e of [...region.enemies]) {
    if (tileAt(region, e.x, e.y) === 'f') hurtEnemy(state, region, e, 2, 'Fire burns');
  }
  if (p.crackTurns >= 2 && tileAt(region, p.x, p.y) === ':') {
    setTile(region, p.x, p.y, '~');
    region.changedTiles.add(key(p.x, p.y));
    damagePlayer(state, 3, 'thin ice giving way');
    p.crackTurns = 0;
    log(state, 'The ice breaks! You haul yourself out, half-frozen.');
  }
}

/**
 * One full turn. `action`: {type:'move'|'shove', dir} or
 * {type:'brace'|'wait'|'flare'|'bell'|'anchor'|'channel'}.
 * Returns true when a turn was spent.
 */
export function takeTurn(state, action) {
  if (state.over) return false;
  const p = state.player;
  let spent = false;
  if (action.type === 'move') spent = tryMove(state, action.dir);
  else if (action.type === 'shove') spent = tryShove(state, action.dir);
  else if (action.type === 'brace') {
    if (p.stam < 1) { log(state, 'Brace needs 1 stamina.'); return false; }
    p.stam -= 1; p.braced = true; spent = true;
    log(state, 'You brace: next hit is blocked and countered.');
  } else if (action.type === 'wait') { spent = true; log(state, 'You wait, watching their intents.'); }
  else if (action.type === 'channel') spent = channelShrine(state);
  else if (['flare', 'bell', 'anchor'].includes(action.type)) spent = useGear(state, action.type);
  if (!spent) { computeIntents(state); return false; }
  state.turn += 1;
  if (state.bannerTurns > 0) state.bannerTurns -= 1;
  if (!state.over) enemyPhase(state);
  if (!state.over) endOfTurnHazards(state);
  p.stam = Math.min(p.maxStam, p.stam + 1);
  computeIntents(state);
  return true;
}

export { GEAR_DEFS };
