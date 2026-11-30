// EMBERFALL — the screenshot scenes behind ?shot=cover|night|gather|storm.
// Each one plays the real rules forward from a fresh world with a scripted
// driver (walk here, gather that, build this), so the frame is what a real
// game looks like at that moment, and the same seed always gives the same
// frame. The boot freezes the frame after staging.
import { DAY, WORLD } from './config.js';
import { addItem } from './crafting.js';
import { createWolf, spawnFloatText, spawnParticles } from './entities.js';
import { craft, stepGame } from './main.js';
import { nearestNode } from './world.js';

/** A scripted stand-in for the keyboard: walk toward a target, hold keys. */
function fakeInput() {
  const keys = new Set();
  return {
    keys,
    target: null,
    mouseX: 640,
    mouseY: 360,
    mouseDown: false,
    mouseClicked: false,
    down(k) {
      return keys.has(k);
    },
    wasPressed() {
      return false;
    },
    moveVector() {
      if (!this.target) return [0, 0];
      const dx = this.target.x - this._px;
      const dy = this.target.y - this._py;
      const d = Math.hypot(dx, dy);
      if (d < 14) return [0, 0];
      return [dx / d, dy / d];
    },
    endFrame() {},
  };
}

/** Run the real simulation forward `seconds`, steering with `drive` each step. */
function runFor(state, input, seconds, drive) {
  const steps = Math.round(seconds / WORLD.step);
  for (let i = 0; i < steps; i += 1) {
    input._px = state.player.x;
    input._py = state.player.y;
    if (drive) drive(state, input, i * WORLD.step);
    stepGame(state, input, WORLD.step);
    if (state.phase === 'dead' || state.phase === 'win') break;
  }
}

/** Put the player beside the nearest living node of `kind`. */
function standByNode(state, kind) {
  const node = nearestNode(state.world, state.player.x, state.player.y, 4000);
  const pick = state.world.nodes
    .filter((n) => n.kind === kind && n.hits > 0)
    .sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) - Math.hypot(b.x - state.player.x, b.y - state.player.y))[0];
  const target = pick ?? node;
  if (!target) return null;
  state.player.x = target.x + 52;
  state.player.y = target.y + 18;
  return target;
}

/** Face the mouse at the world point (x, y). */
function faceAt(input, state, x, y) {
  input.mouseX = x - state.camera.x;
  input.mouseY = y - state.camera.y;
}

/** Raise a little camp: fire, two walls and a lean-to, by the real recipes. */
function buildCamp(state, input) {
  addItem(state.inv, 'wood', 40);
  addItem(state.inv, 'stone', 20);
  addItem(state.inv, 'fiber', 12);
  const p = state.player;
  p.angle = Math.PI / 2;
  craft(state, 'campfire');
  p.angle = -Math.PI / 2;
  craft(state, 'wall');
  p.angle = Math.PI;
  craft(state, 'wall');
  p.angle = Math.PI / 4;
  craft(state, 'shelter');
  p.angle = -Math.PI / 2;
}

/** Set the clock: dayT is the fraction through the 170-second day. */
function setDayT(state, t) {
  state.time = t * DAY.length;
  state.dayT = t;
}

/** Stage one named scene on a fresh state. */
export function stageShot(state, name) {
  const input = fakeInput();
  const p = state.player;
  if (name === 'cover') {
    // Day one, mid-morning: stand at a pine with the camp raised around you,
    // axe in hand, a wolf watching from the treeline.
    setDayT(state, 0.28);
    const tree = standByNode(state, 'tree');
    buildCamp(state, input);
    addItem(state.inv, 'berry', 5);
    addItem(state.inv, 'meat', 2);
    craft(state, 'axe');
    if (tree) {
      faceAt(input, state, tree.x, tree.y);
      input.keys.add('e');
      runFor(state, input, 0.35);
      input.keys.delete('e');
    }
    const wolf = createWolf(p.x + 320, p.y - 140);
    state.wolves.push(wolf);
    runFor(state, input, 0.8);
    // Freeze the moment mid-swing: the gather ring and the yield, still on screen.
    if (tree && tree.hits > 0) {
      p.gatherTarget = tree;
      p.gatherProgress = 0.3;
      spawnFloatText(state, tree.x, tree.y - 44, '+3 Wood', '#ffe08a');
      spawnParticles(state, tree.x, tree.y, '#ffd76a', 8, 120, 4);
    }
  } else if (name === 'night') {
    // Deep night: the fire is the whole world, torches lit, the pack closes in.
    setDayT(state, 0.86);
    buildCamp(state, input);
    craft(state, 'torch');
    craft(state, 'spear');
    addItem(state.inv, 'meat', 3);
    addItem(state.inv, 'cooked', 2);
    p.health = 74;
    p.hunger = 58;
    for (let i = 0; i < 4; i += 1) {
      const a = -0.6 + i * 0.55;
      state.wolves.push(createWolf(p.x + Math.cos(a) * 330, p.y + Math.sin(a) * 330));
    }
    state.wolves.push(createWolf(p.x - 380, p.y + 260, true));
    runFor(state, input, 2.5);
  } else if (name === 'gather') {
    // Golden dusk: berries in hand, the crafting panel open, supper to make.
    setDayT(state, 0.66);
    const bush = standByNode(state, 'bush');
    buildCamp(state, input);
    addItem(state.inv, 'wood', 6);
    addItem(state.inv, 'stone', 4);
    addItem(state.inv, 'fiber', 3);
    addItem(state.inv, 'berry', 6);
    if (bush) {
      faceAt(input, state, bush.x, bush.y);
      input.keys.add('e');
      runFor(state, input, 0.4);
      input.keys.delete('e');
    }
    const panel = typeof document !== 'undefined' ? document.getElementById('craft-panel') : null;
    if (panel) panel.classList.add('show');
    // Keep the score pill and tool label from peeking out behind the panel.
    if (typeof document !== 'undefined') {
      const score = document.getElementById('score-label');
      if (score) score.style.visibility = 'hidden';
      const tool = document.getElementById('tool-label');
      if (tool) tool.style.visibility = 'hidden';
    }
    runFor(state, input, 0.6);
    // Freeze the moment mid-pick: the gather ring, still on screen.
    if (bush && bush.hits > 0) {
      p.gatherTarget = bush;
      p.gatherProgress = 0.32;
      spawnFloatText(state, bush.x, bush.y - 44, '+4 Berries', '#ffe08a');
    }
  } else if (name === 'storm') {
    // First light in the rain: shelter, a low fire, the alpha at the treeline.
    setDayT(state, 0.03);
    state.dayCount = 2;
    buildCamp(state, input);
    craft(state, 'axe');
    state.weather = { kind: 'rain', timer: 25 };
    addItem(state.inv, 'meat', 2);
    addItem(state.inv, 'cooked', 1);
    p.health = 63;
    p.hunger = 47;
    state.wolves.push(createWolf(p.x + 400, p.y - 240, true));
    state.wolves.push(createWolf(p.x - 420, p.y - 180));
    runFor(state, input, 2.0);
  } else {
    // Unknown scene: the title clearing at dawn.
    setDayT(state, 0.02);
    runFor(state, input, 1.0);
  }
  state.animTime = 12.5;
}
