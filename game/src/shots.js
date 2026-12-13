// Staged screenshot scenes (?shot=cover|quest|return|end). Each scene drives
// the real rules/state helpers into a deterministic, representative frame:
// an ordinary telegraphed encounter, the quest/clue/gear picture, the changed
// return pass, and the outcome report.
import { computeIntents, spawnEnemy } from './actors.js';
import { changePass, giveGear, log } from './world.js';

function place(state, regionId, x, y) {
  state.player.region = regionId;
  state.player.x = x;
  state.player.y = y;
  state.visited = new Set(Array.from({ length: regionId }, (_, i) => i + 1));
  state.regionsReached = regionId;
}

export function stageShot(name, state) {
  const p = state.player;
  if (name === 'cover') {
    // Ordinary encounter in the ice field: a gale-hound telegraphs its lunge
    // across red tiles; the prompt names step-aside / brace / shove / flare.
    giveGear(state, 'crampons');
    giveGear(state, 'lantern');
    place(state, 3, 13, 7);
    const region = state.regions[2];
    region.enemies = [spawnEnemy('hound', 8, 7), spawnEnemy('imp', 17, 4)];
    region.grid[7][13] = '=';
    p.stam = 5;
    state.turn = 23;
    log(state, 'Ice field. Crampons bite; the hound is winding up a lunge.');
    computeIntents(state);
    return state;
  }
  if (name === 'quest') {
    // At the chasm with rope in hand: quest, true clue, gear and map all read.
    giveGear(state, 'crampons');
    giveGear(state, 'rope');
    giveGear(state, 'lantern');
    place(state, 5, 10, 7);
    state.turn = 41;
    log(state, 'The chasm band: your rope makes the v tiles crossable.');
    computeIntents(state);
    return state;
  }
  if (name === 'return') {
    // Quest done, pass changed: flooded scree, hunger-hound, banner showing.
    giveGear(state, 'crampons');
    giveGear(state, 'rope');
    giveGear(state, 'lantern');
    state.quest.done = true;
    if (state.quest.type === 'relic') p.hasRelic = true;
    changePass(state, spawnEnemy);
    state.regions[1].items = state.regions[1].items.filter((i) => i.gear !== 'crampons');
    place(state, 2, 8, 6);
    state.turn = 87;
    p.hp = 8;
    log(state, 'Meltwater floods the low scree (pink = changed tiles).');
    computeIntents(state);
    return state;
  }
  if (name === 'end') {
    giveGear(state, 'crampons');
    giveGear(state, 'rope');
    giveGear(state, 'lantern');
    state.quest.done = true;
    state.over = true;
    state.victory = true;
    state.cause = 'returned home alive';
    state.turn = 112;
    state.regionsReached = 9;
    state.kills = 7;
    place(state, 1, 3, 7);
    state.visited = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    state.regionsReached = 9;
    return state;
  }
  computeIntents(state);
  return state;
}
