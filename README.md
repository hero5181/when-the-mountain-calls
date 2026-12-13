# When the Mountain Calls

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/hero5181/when-the-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/hero5181/when-the-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Entered on [make.fun](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) for the "When the Mountain Calls: The ASCII Roguelike" bounty.

An original desktop-browser ASCII roguelike. One `@` adventurer crosses a
seeded mountain pass of **nine connected regions** (3x3, snake-numbered
1-9), one keyboard turn at a time. Each seed sets exactly one quest —
**recover a relic, break a curse, or drive out a beast** — and a clue stone
(`!`) in region 1 truthfully names the quest's target region and the gear
you must carry. Win by completing the quest and returning to region 1 alive
(step on `<`). Death ends the run and reports the outcome.

Play locally: `node serve.ts`, then open http://localhost:8080
Pick a seed with `?seed=anything` (default `mountain-1`); the same seed
always builds the same pass, quest and clue.

## Controls

- Move / bump-attack: arrow keys, WASD, or vi-keys (diagonals: y u b n)
- **Shift+arrow — SHOVE** (2 stamina): knock a foe two tiles; into a chasm,
  meltwater or brazier fire it dies, into stone it takes 3, onto ice it is
  stunned
- **B — BRACE** (1 stamina): block the next hit and counter for 2
- **F — lantern flare** (charge): blind foes within 2 tiles for 2 turns
- **G — ring the iron bell** (charge): stun beasts within 4 tiles
- **A — rope anchor** (free toggle): wind and ice cannot move you
- **E — channel** at the cursed shrine (3 turns, waves attack)
- `.` wait, **R** restart this seed, **N** new seed

## Design notes

**Tactical choice is the star.** Every enemy publishes a telegraphed intent
before you act — gale-hounds mark their lunge line in red, stone wardens
mark a 3x3 slam, ravens mark their swoop tile — and the prompt bar names
the real options: step off the red tiles, brace, shove it onto ice/fire/
chasm, or burn a gear charge. Stamina and limited charges make each answer
cost something.

**Gear gates danger.** Crampons (region 2) stop ice sliding, the climbing
rope (region 3) makes chasm tiles crossable and anchors against wind, the
storm lantern (region 4) lights the dark pines and flares, and the quest
gear in region 6 — iron bell vs the beast, ward-charm vs cursed ground —
is named by the true clue. Terrain matters throughout: scree noise alerts
foes, deep snow slows, thin ice cracks, oil catches fire from braziers and
spreads, and wind gusts shove you after every move on the ridge.

**The pass changes on the way back.** Completing the quest triggers an
avalanche that seals the region 5-6 shortcut, meltwater flooding low tiles
in regions 2 and 7, reversed and stronger wind, and hunger-hounds moving
into regions 3, 4 and 6. Changed tiles are outlined in pink and a banner
announces it. The return journey is a different, harder pass.

**Quests by seed.** Relic: fetch `&` from the target region and carry it
home. Curse: channel at the shrine `S` for 3 turns while wraiths pour in,
over cursed ground that drains the unwarded. Beast: wound the Hollow Beast
`B` and it flees to a neighbouring region — wound it in three regions to
drive it out.

## Source layout

`game/src/` is split by job: `rng.js` (seeded RNG), `world.js` (nine-region
generation, quest/clue/gear placement, the changed pass), `actors.js`
(enemy kinds, telegraphed intents, enemy phase), `actions.js` (player
verbs, terrain effects, quest interactions), `render.js` (ASCII canvas,
panels, minimap, prompt), `input.js` (keyboard mapping), `shots.js`
(deterministic `?shot=cover|quest|return|end` scenes), `main.js` (boot).
Vanilla JS ES modules and canvas only — no libraries, no network, no
external assets.

All ASCII art & code original — no external assets.
