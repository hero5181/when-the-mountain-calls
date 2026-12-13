// Boot and loop: read ?seed= / ?shot=, build the world, wire keyboard turns.
import { takeTurn } from './actions.js';
import { computeIntents, spawnEnemy } from './actors.js';
import { actionForKey } from './input.js';
import { VIEW_H, VIEW_W, render } from './render.js';
import { stageShot } from './shots.js';
import { createWorld } from './world.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'mountain-1';
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

let state = createWorld(seed, spawnEnemy);
computeIntents(state);
if (shot) state = stageShot(shot, state);

function draw() {
  render(ctx, state);
  const region = state.regions[state.player.region - 1];
  status.textContent = `Region ${region.id} of 9, ${region.name}. HP ${state.player.hp}. `
    + `${state.quest.name}. ${state.log[state.log.length - 1] || ''}`;
}
draw();

window.addEventListener('keydown', (event) => {
  const action = actionForKey(event);
  if (!action) return;
  event.preventDefault();
  if (action.type === 'restart') {
    state = createWorld(seed, spawnEnemy);
    computeIntents(state);
  } else if (action.type === 'newseed') {
    const next = `mountain-${Math.floor(Math.random() * 100000)}`;
    location.search = `?seed=${encodeURIComponent(next)}`;
    return;
  } else if (state.over && action.type !== 'restart') {
    return;
  } else {
    takeTurn(state, action);
  }
  draw();
});
