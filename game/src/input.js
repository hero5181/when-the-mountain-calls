// Keyboard input: arrows / WASD / vi-keys move, Shift+direction shoves,
// single keys fire the tactical verbs. Returns action objects for actions.js.
const DIRS = {
  arrowup: { x: 0, y: -1 }, w: { x: 0, y: -1 }, k: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 }, s: { x: 0, y: 1 }, j: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, h: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 }, d: { x: 1, y: 0 }, l: { x: 1, y: 0 },
  y: { x: -1, y: -1 }, u: { x: 1, y: -1 }, b: { x: -1, y: 1 }, n: { x: 1, y: 1 },
};
const VERBS = {
  '.': 'wait', ' ': 'wait', e: 'channel', f: 'flare', g: 'bell',
};
// Note: 'b' is vi south-west; brace is capital B (or z), anchor capital A,
// so WASD/vi movement never collides with the verbs.
export function actionForKey(event) {
  const raw = event.key;
  const keyName = raw.length === 1 ? raw.toLowerCase() : raw.toLowerCase();
  if (raw === 'B' || keyName === 'z') return { type: 'brace' };
  if (raw === 'A') return { type: 'anchor' };
  if (raw === 'R') return { type: 'restart' };
  if (raw === 'N') return { type: 'newseed' };
  const dir = DIRS[keyName];
  if (dir && (dir.x === 0 || dir.y === 0)) {
    return event.shiftKey ? { type: 'shove', dir } : { type: 'move', dir };
  }
  if (dir) return { type: 'move', dir }; // diagonals move only
  if (VERBS[keyName]) return { type: VERBS[keyName] };
  return null;
}
