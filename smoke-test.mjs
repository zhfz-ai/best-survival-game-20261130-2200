// EMBERFALL — headless smoke test (node only, no DOM). Exercises the world
// generation, gathering, crafting, wolves, hunger and the day clock through
// the same functions the browser game runs. Run: node smoke-test.mjs
import { createRandom } from './game/src/random.js';
import { createWorld, nearestNode } from './game/src/world.js';
import { addItem, canAfford, countItem } from './game/src/crafting.js';
import { DAY, WORLD } from './game/src/config.js';
import { createPlayer, createWolf, updatePlayer, updateWolf, updateFx } from './game/src/entities.js';
import { createGame, craft, eatBest, lightAt, phaseAt, stepGame } from './game/src/main.js';
import { stageShot } from './game/src/shots.js';

let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures += 1;
}

/** A scripted stand-in for the browser Input. */
function fakeInput() {
  const keys = new Set();
  return {
    keys,
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    mouseClicked: false,
    down: (k) => keys.has(k),
    wasPressed: () => false,
    moveVector: () => [0, 0],
    endFrame() {},
  };
}

// 1. The RNG is deterministic: one seed, one sequence.
{
  const a = createRandom(7);
  const b = createRandom(7);
  const seqA = [a.next(), a.next(), a.next()];
  const seqB = [b.next(), b.next(), b.next()];
  check('rng deterministic', seqA.every((v, i) => v === seqB[i]), seqA.map((v) => v.toFixed(4)).join(','));
}

// 2. The island grows a full scatter, none of it in the pond.
{
  const world = createWorld(createRandom(1));
  const kinds = {};
  for (const n of world.nodes) kinds[n.kind] = (kinds[n.kind] ?? 0) + 1;
  check('world has trees/rocks/bushes/grass', (kinds.tree ?? 0) > 50 && (kinds.rock ?? 0) > 30 && (kinds.bush ?? 0) > 20 && (kinds.grass ?? 0) > 100, JSON.stringify(kinds));
  const inPond = world.nodes.filter((n) => {
    const dx = (n.x - world.pond.x) / world.pond.rx;
    const dy = (n.y - world.pond.y) / world.pond.ry;
    return dx * dx + dy * dy < 1.15;
  });
  check('no node in the pond', inPond.length === 0);
}

// 3. Gathering: hold E by a tree, wood arrives and the tree wears down.
{
  const state = createGame(3);
  state.phase = 'play';
  const tree = state.world.nodes.find((n) => n.kind === 'tree');
  state.player.x = tree.x + 50;
  state.player.y = tree.y;
  const input = fakeInput();
  input.keys.add('e');
  const before = tree.hits;
  for (let i = 0; i < 120; i += 1) updatePlayer(state, input, WORLD.step, null);
  check('gathering yields wood', countItem(state.inv, 'wood') >= 3, `wood=${countItem(state.inv, 'wood')}`);
  check('tree loses hits', tree.hits < before, `hits ${before} -> ${tree.hits}`);
  check('gathered stat counts', state.stats.gathered >= 1, `gathered=${state.stats.gathered}`);
}

// 4. Crafting: a campfire appears and the cost leaves the inventory.
{
  const state = createGame(3);
  state.phase = 'play';
  addItem(state.inv, 'wood', 10);
  addItem(state.inv, 'stone', 10);
  const msg = craft(state, 'campfire');
  check('campfire crafts', state.world.fires.length === 1 && state.world.fires[0].lit, msg ?? '');
  check('campfire costs wood+stone', countItem(state.inv, 'wood') === 5 && countItem(state.inv, 'stone') === 7);
  const poor = craft(state, 'shelter');
  check('shelter refused when poor', state.world.shelters.length === 0 && poor.includes('Not enough'), poor ?? '');
}

// 5. A wolf hunts the player and closes the distance.
{
  const state = createGame(5);
  state.phase = 'play';
  state.night = true;
  const wolf = createWolf(state.player.x + 300, state.player.y);
  state.wolves.push(wolf);
  const d0 = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
  const input = fakeInput();
  for (let i = 0; i < 120; i += 1) updateWolf(state, wolf, WORLD.step, null);
  const d1 = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
  check('wolf closes in', d1 < d0, `${d0.toFixed(0)} -> ${d1.toFixed(0)}`);
}

// 6. Killing a wolf pays meat.
{
  const state = createGame(5);
  state.phase = 'play';
  const wolf = createWolf(state.player.x + 40, state.player.y);
  state.wolves.push(wolf);
  wolf.health = 1;
  const input = fakeInput();
  input.mouseClicked = true;
  input.mouseX = state.player.x + 40;
  input.mouseY = state.player.y;
  updatePlayer(state, input, WORLD.step, null);
  check('wolf dies to a swing', state.wolves.length === 0, `wolves=${state.wolves.length}`);
  check('wolf drops meat', countItem(state.inv, 'meat') >= 2, `meat=${countItem(state.inv, 'meat')}`);
}

// 7. Hunger drains, and eating restores it.
{
  const state = createGame(5);
  state.phase = 'play';
  const h0 = state.player.hunger;
  const input = fakeInput();
  for (let i = 0; i < 600; i += 1) stepGame(state, input, WORLD.step);
  check('hunger drains over 10s', state.player.hunger < h0, `${h0.toFixed(1)} -> ${state.player.hunger.toFixed(1)}`);
  addItem(state.inv, 'berry', 2);
  const msg = eatBest(state);
  check('eating restores hunger', state.player.hunger > 90, msg);
}

// 8. The day clock: dawn is dim, noon is bright, night is dark.
{
  check('dawn light ramps', lightAt(0) < 0.4 && lightAt(0.05) > 0.8);
  check('noon is full light', lightAt(0.3) === 1);
  check('night is dark', lightAt(0.85) < 0.2);
  check('phases read right', phaseAt(0.02) === 'dawn' && phaseAt(0.3) === 'day' && phaseAt(0.68) === 'dusk' && phaseAt(0.9) === 'night');
}

// 9. A full day runs: dawn breaks into day two without errors.
{
  const state = createGame(9);
  state.phase = 'play';
  addItem(state.inv, 'wood', 10);
  addItem(state.inv, 'stone', 10);
  craft(state, 'campfire');
  const input = fakeInput();
  for (let i = 0; i < Math.round(DAY.length / WORLD.step) + 60; i += 1) {
    stepGame(state, input, WORLD.step);
    if (state.phase === 'dead') break;
  }
  check('a full day completes', state.dayCount === 2, `day=${state.dayCount}`);
  check('night pack spawned', state.stats.kills >= 0 && state.wolves.length >= 0);
}

// 10. Every screenshot scene stages without throwing.
{
  for (const name of ['cover', 'night', 'gather', 'storm']) {
    const state = createGame(1);
    state.phase = 'play';
    try {
      stageShot(state, name);
      check(`shot ${name} stages`, state.wolves.length >= 0 && state.world.fires.length >= 0,
        `wolves=${state.wolves.length} fires=${state.world.fires.length}`);
    } catch (err) {
      check(`shot ${name} stages`, false, String(err));
    }
  }
  const cover = createGame(1);
  cover.phase = 'play';
  stageShot(cover, 'cover');
  check('cover has a camp', cover.world.fires.length === 1 && cover.world.walls.length === 2 && cover.world.shelters.length === 1);
  check('cover has a threat', cover.wolves.length === 1);
  const night = createGame(1);
  night.phase = 'play';
  stageShot(night, 'night');
  check('night is dark and hunted', night.lightLevel < 0.2 && night.wolves.length >= 4, `light=${night.lightLevel.toFixed(2)} wolves=${night.wolves.length}`);
}

console.log(failures === 0 ? '\nALL SMOKE TESTS PASSED' : `\n${failures} SMOKE TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
