// EMBERFALL — the game itself: the loop, the day-night clock, the wolf
// packs that come with the dark, and the DOM HUD that reports it all.
import { DAY, FOOD, ITEMS, PLAYER, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { addItem, canAfford, eatFood, findRecipe, listRecipes, payCost } from './crafting.js';
import { createPlayer, createWolf, spawnFloatText, spawnParticles, updateFx, updatePlayer, updateWolf } from './entities.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);

/** Daylight as a number: 1 at noon, ~0.12 at midnight. */
export function lightAt(dayT) {
  if (dayT < DAY.dawn) return 0.25 + (dayT / DAY.dawn) * 0.75;
  if (dayT < DAY.dawn + DAY.day) return 1;
  if (dayT < DAY.dawn + DAY.day + DAY.dusk) {
    const t = (dayT - DAY.dawn - DAY.day) / DAY.dusk;
    return 1 - t * 0.85;
  }
  return 0.15;
}

export function phaseAt(dayT) {
  if (dayT < DAY.dawn) return 'dawn';
  if (dayT < DAY.dawn + DAY.day) return 'day';
  if (dayT < DAY.dawn + DAY.day + DAY.dusk) return 'dusk';
  return 'night';
}

/** A fresh run: a new island, a survivor in its clearing, day one dawning. */
export function createGame(seed) {
  const rng = createRandom(seed);
  const world = createWorld(rng);
  const state = {
    seed,
    rng,
    world,
    player: createPlayer(WORLD.width / 2, WORLD.height / 2 - 40),
    inv: {},
    wolves: [],
    particles: [],
    texts: [],
    dayCount: 1,
    time: 0,
    animTime: 0,
    dayT: 0,
    lightLevel: 0.25,
    night: false,
    phase: 'title',
    spawnedTonight: false,
    weather: { kind: 'clear', timer: 26 },
    stats: { gathered: 0, crafted: 0, kills: 0, damageDealt: 0 },
    camera: { x: 0, y: 0 },
    sfx: new SoundBank(),
    toasts: [],
    frozen: false,
    over: false,
  };
  for (const id of Object.keys(ITEMS)) state.inv[id] = 0;
  addItem(state.inv, 'berry', 2);
  return state;
}

/** Where the camera sits so the player stays centred, clamped to the island. */
function updateCamera(state) {
  const p = state.player;
  state.camera.x = Math.max(-WORLD.margin, Math.min(WORLD.width + WORLD.margin - VIEW.width, p.x - VIEW.width / 2));
  state.camera.y = Math.max(-WORLD.margin, Math.min(WORLD.height + WORLD.margin - VIEW.height, p.y - VIEW.height / 2));
}

/** The night's pack: more wolves each night, an alpha from night three. */
function spawnNightPack(state) {
  const p = state.player;
  const count = Math.min(2 + state.dayCount, 7);
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * Math.PI * 2 + state.rng.range(-0.4, 0.4);
    const d = state.rng.range(620, 820);
    const x = Math.max(60, Math.min(WORLD.width - 60, p.x + Math.cos(a) * d));
    const y = Math.max(60, Math.min(WORLD.height - 60, p.y + Math.sin(a) * d));
    state.wolves.push(createWolf(x, y, false));
  }
  if (state.dayCount >= 3) {
    const a = state.rng.range(0, Math.PI * 2);
    state.wolves.push(createWolf(
      Math.max(60, Math.min(WORLD.width - 60, p.x + Math.cos(a) * 760)),
      Math.max(60, Math.min(WORLD.height - 60, p.y + Math.sin(a) * 760)),
      true,
    ));
  }
  toast(state, `Night ${state.dayCount} — the wolves are coming. Get to the fire!`, '#ffb08a');
  state.sfx.play('wolf');
}

/** One fixed step of the world, while the game is being played. */
export function stepGame(state, input, dt) {
  state.time += dt;
  state.animTime += dt;
  const prevT = state.dayT;
  state.dayT = (state.time % DAY.length) / DAY.length;
  const phase = phaseAt(state.dayT);
  state.night = phase === 'night';
  state.lightLevel = lightAt(state.dayT);
  if (prevT > state.dayT) {
    // A new dawn: one more day survived.
    state.dayCount += 1;
    state.spawnedTonight = false;
    if (state.dayCount > DAY.goal) {
      endGame(state, true);
      return;
    }
    toast(state, `Day ${state.dayCount} — you survived the night.`, '#ffe08a');
    state.sfx.play('dawn');
  }
  if (phase === 'dusk' && !state.spawnedTonight) {
    state.spawnedTonight = true;
    spawnNightPack(state);
    state.sfx.play('dusk');
  }
  // Weather turns over every half minute or so.
  state.weather.timer -= dt;
  if (state.weather.timer <= 0) {
    if (state.weather.kind === 'clear' && state.rng.chance(0.35)) {
      state.weather = { kind: 'rain', timer: state.rng.range(18, 32) };
      toast(state, 'Rain moves in — the fire burns lower.', '#a8c8e8');
    } else {
      state.weather = { kind: 'clear', timer: state.rng.range(24, 46) };
    }
  }
  updatePlayer(state, input, dt, state.sfx);
  if (state.player.health <= 0) {
    endGame(state, false);
    return;
  }
  if (state.phase === 'dead') return;
  for (const wolf of [...state.wolves]) updateWolf(state, wolf, dt, state.sfx);
  if (state.phase === 'dead') return;
  updateFx(state, dt);
  updateCamera(state);
  const fire = state.world.fires.find((f) => f.lit);
  state.sfx.fireCrackle(dt, !!fire && Math.hypot(fire.x - state.player.x, fire.y - state.player.y) < 320);
  // Daytime strays: from day two, a lone wolf may wander in by daylight.
  if (!state.night && state.dayCount >= 2 && state.wolves.length === 0 && state.rng.chance(dt / 90)) {
    const a = state.rng.range(0, Math.PI * 2);
    state.wolves.push(createWolf(
      Math.max(60, Math.min(WORLD.width - 60, state.player.x + Math.cos(a) * 700)),
      Math.max(60, Math.min(WORLD.height - 60, state.player.y + Math.sin(a) * 700)),
    ));
    toast(state, 'A lone wolf circles the clearing…', '#ffb08a');
  }
}

/** Craft or use recipe `id` for the player. Returns a message for the toast. */
export function craft(state, id) {
  const recipe = findRecipe(id);
  if (!recipe) return null;
  const p = state.player;
  if (recipe.id === 'cook') {
    const fire = state.world.fires.find((f) => f.lit && Math.hypot(f.x - p.x, f.y - p.y) < 200);
    if (!fire) return 'Cooking needs a lit campfire nearby.';
  }
  if (recipe.id === 'axe' && p.hasAxe) return 'You already carry a stone axe.';
  if (recipe.id === 'spear' && p.hasSpear) return 'You already carry an ash spear.';
  if (!canAfford(state.inv, recipe.cost)) return `Not enough: ${Object.entries(recipe.cost).map(([k, n]) => `${n} ${k}`).join(', ')}.`;
  payCost(state.inv, recipe.cost);
  state.stats.crafted += 1;
  state.sfx.play('craft');
  switch (recipe.build) {
    case 'fire': {
      const x = p.x + Math.cos(p.angle) * 70;
      const y = p.y + Math.sin(p.angle) * 70;
      state.world.fires.push({ x, y, lit: true });
      spawnParticles(state, x, y, '#ff9d2e', 24, 150, 5);
      state.sfx.play('fire');
      return 'Campfire lit — the dark keeps its distance now.';
    }
    case 'torch':
      p.torchTime = 160;
      addItem(state.inv, 'torch', 1);
      return 'Torch lit. Carry the light with you.';
    case 'tool':
      if (recipe.id === 'axe') p.hasAxe = true;
      if (recipe.id === 'spear') p.hasSpear = true;
      return `${recipe.name} ready — swings hit harder.`;
    case 'wall': {
      const x = p.x + Math.cos(p.angle) * 64;
      const y = p.y + Math.sin(p.angle) * 64;
      state.world.walls.push({ x, y });
      spawnParticles(state, x, y, '#a8824f', 14, 120, 4);
      state.sfx.play('build');
      return 'Palisade wall raised.';
    }
    case 'shelter': {
      const x = p.x + Math.cos(p.angle) * 80;
      const y = p.y + Math.sin(p.angle) * 80;
      state.world.shelters.push({ x, y });
      spawnParticles(state, x, y, '#7fae5f', 16, 120, 4);
      state.sfx.play('build');
      return 'Lean-to shelter built — rest under it to heal.';
    }
    case 'use':
      p.health = Math.min(PLAYER.maxHealth, p.health + 30);
      return 'Bandage bound — +30 health.';
    case 'cook':
      addItem(state.inv, 'cooked', 1);
      return 'Meat cooked over the fire. A real meal.';
    default:
      return `${recipe.name} made.`;
  }
}

/** Eat the best food on hand: cooked meat, then berries, then raw meat. */
export function eatBest(state) {
  const p = state.player;
  for (const id of ['cooked', 'berry', 'meat']) {
    const gained = eatFood(state.inv, id);
    if (gained > 0) {
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + gained);
      state.sfx.play('eat');
      spawnFloatText(state, p.x, p.y - 30, `+${gained} hunger`, '#a8e88a');
      return `Ate ${ITEMS[id].label.toLowerCase()} (+${gained} hunger).`;
    }
  }
  return 'Nothing to eat — gather berries or hunt.';
}

function toast(state, text, color = '#ffffff') {
  state.toasts.push({ text, color, at: state.time });
  if (state.toasts.length > 3) state.toasts.shift();
  if (typeof document === 'undefined') return;
  const el = $('toast');
  if (el) {
    el.textContent = text;
    el.style.color = color;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
  }
}

/** Show the end of the run: survived five nights, or fell to the island. */
export function endGame(state, won) {
  state.phase = won ? 'win' : 'dead';
  state.over = true;
  const score = state.dayCount * 100 + state.stats.kills * 25 + state.stats.crafted * 15 + state.stats.gathered;
  const el = typeof document !== 'undefined' ? $('end-screen') : null;
  if (el) {
    $('end-title').textContent = won ? 'You survived Emberfall!' : 'The island claims another…';
    $('end-title').style.color = won ? '#ffd76a' : '#ff8a7a';
    $('end-stats').innerHTML =
      `Days survived: <b>${Math.min(state.dayCount, DAY.goal)}</b> &nbsp;·&nbsp; ` +
      `Wolves driven off: <b>${state.stats.kills}</b> &nbsp;·&nbsp; ` +
      `Things crafted: <b>${state.stats.crafted}</b> &nbsp;·&nbsp; ` +
      `Score: <b>${score}</b>`;
    $('end-sub').textContent = won
      ? 'Five nights, five dawns. The rescue boat finds you at first light.'
      : 'Tip: keep a campfire lit, cook your meat, and never let hunger empty.';
    el.classList.add('show');
  }
  state.sfx.play(won ? 'win' : 'die');
}

/** The hotbar: one slot per item, count on it, click food to eat it. */
function buildHotbar(state) {
  const bar = $('hotbar');
  if (!bar) return;
  bar.innerHTML = '';
  for (const id of ['wood', 'stone', 'fiber', 'berry', 'meat', 'cooked', 'torch', 'bandage']) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.dataset.item = id;
    slot.innerHTML = `<span class="slot-icon">${ITEMS[id].icon}</span><span class="slot-count">0</span><span class="slot-name">${ITEMS[id].label}</span>`;
    if (FOOD[id]) {
      slot.title = `Click to eat (+${FOOD[id]} hunger)`;
      slot.addEventListener('click', () => {
        const gained = eatFood(state.inv, id);
        if (gained > 0) {
          state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + gained);
          state.sfx.play('eat');
          toast(state, `Ate ${ITEMS[id].label.toLowerCase()} (+${gained} hunger).`, '#a8e88a');
        }
      });
    }
    bar.appendChild(slot);
  }
}

/** The crafting panel: every recipe, its cost, and whether it can be made. */
function buildCraftPanel(state) {
  const panel = $('craft-list');
  if (!panel) return;
  panel.innerHTML = '';
  for (const recipe of listRecipes(state.inv)) {
    const row = document.createElement('button');
    row.className = `craft-row${recipe.affordable ? '' : ' disabled'}`;
    row.innerHTML = `<span class="craft-key">${recipe.key}</span><span class="craft-name">${recipe.name}</span><span class="craft-cost">${recipe.costText}</span><span class="craft-desc">${recipe.desc}</span>`;
    row.addEventListener('click', () => {
      const msg = craft(state, recipe.id);
      if (msg) toast(state, msg, recipe.affordable ? '#ffe08a' : '#ff9a8a');
      refreshHud(state);
    });
    panel.appendChild(row);
  }
}

/** Push the whole state into the DOM HUD. */
export function refreshHud(state) {
  const p = state.player;
  const setW = (id, pct) => {
    const el = $(id);
    if (el) el.style.width = `${Math.max(0, Math.min(100, pct))}%`;
  };
  setW('health-fill', (p.health / PLAYER.maxHealth) * 100);
  setW('hunger-fill', (p.hunger / PLAYER.maxHunger) * 100);
  setW('stamina-fill', (p.stamina / PLAYER.maxStamina) * 100);
  const hp = $('health-text');
  if (hp) hp.textContent = `${Math.ceil(p.health)}`;
  const hu = $('hunger-text');
  if (hu) hu.textContent = `${Math.ceil(p.hunger)}`;
  const day = $('day-label');
  if (day) day.textContent = `Day ${Math.min(state.dayCount, DAY.goal)} / ${DAY.goal}`;
  const phase = $('phase-label');
  if (phase) phase.textContent = phaseAt(state.dayT).toUpperCase() + (state.weather.kind === 'rain' ? ' · RAIN' : '');
  const dial = $('clock-hand');
  if (dial) dial.style.transform = `rotate(${state.dayT * 360}deg)`;
  const score = $('score-label');
  if (score) score.textContent = `Wolves ${state.stats.kills} · Crafted ${state.stats.crafted} · Gathered ${state.stats.gathered}`;
  const obj = $('objective');
  if (obj) {
    obj.textContent = state.dayCount >= DAY.goal
      ? 'Last night — hold until dawn!'
      : `Survive ${DAY.goal} days. Gather, craft, keep the fire lit.`;
  }
  for (const slot of document.querySelectorAll('#hotbar .slot')) {
    const id = slot.dataset.item;
    const count = slot.querySelector('.slot-count');
    if (count) count.textContent = String(state.inv[id] ?? 0);
    slot.classList.toggle('empty', (state.inv[id] ?? 0) <= 0);
  }
  const torch = $('torch-label');
  if (torch) torch.textContent = p.torchTime > 0 ? `Torch ${Math.ceil(p.torchTime)}s` : '';
  const tool = $('tool-label');
  if (tool) tool.textContent = [p.hasAxe ? 'Axe' : '', p.hasSpear ? 'Spear' : ''].filter(Boolean).join(' · ') || 'Bare hands';
}

/** Wire the buttons and keys that are not per-frame input. */
function wireUi(state, input) {
  const startBtn = $('start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      state.sfx.ensure();
      state.phase = 'play';
      $('title-screen').classList.remove('show');
      toast(state, 'Gather wood and stone before dark — press C to craft.', '#ffe08a');
    });
  }
  const resumeBtn = $('resume-btn');
  if (resumeBtn) {
    resumeBtn.addEventListener('click', () => {
      state.phase = 'play';
      $('pause-screen').classList.remove('show');
    });
  }
  const restartBtn = $('restart-btn');
  if (restartBtn) {
    restartBtn.addEventListener('click', () => window.location.reload());
  }
  const muteBtn = $('mute-btn');
  if (muteBtn) {
    muteBtn.addEventListener('click', () => {
      state.sfx.ensure();
      state.sfx.setMuted(!state.sfx.muted);
      muteBtn.textContent = state.sfx.muted ? '🔇' : '🔊';
    });
  }
  const pauseBtn = $('pause-btn');
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      if (state.phase !== 'play') return;
      state.phase = 'pause';
      $('pause-screen').classList.add('show');
    });
  }
  const craftBtn = $('craft-btn');
  if (craftBtn) {
    craftBtn.addEventListener('click', () => {
      const panel = $('craft-panel');
      if (!panel) return;
      panel.classList.toggle('show');
      buildCraftPanel(state);
    });
  }
  const closeCraft = $('craft-close');
  if (closeCraft) {
    closeCraft.addEventListener('click', () => $('craft-panel').classList.remove('show'));
  }
}

/** Boot the game: build the world, wire the UI, run the loop. */
export function boot() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') ?? 1);
  const canvas = $('game');
  const ctx = canvas.getContext('2d');
  const state = createGame(seed);
  const input = new Input(canvas);
  window.__game = state;
  buildHotbar(state);
  buildCraftPanel(state);
  wireUi(state, input);
  updateCamera(state);
  refreshHud(state);

  const shot = params.get('shot');
  if (shot) {
    // Screenshot mode: hide the title card, stage the named scene from the
    // real rules, then hold the frame still so any capture shows the same game.
    const title = $('title-screen');
    if (title) title.classList.remove('show');
    state.phase = 'play';
    stageShot(state, shot);
    state.frozen = true;
    updateCamera(state);
    refreshHud(state);
    buildCraftPanel(state);
  }

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.phase === 'play' && !state.frozen) {
      acc += dt;
      while (acc >= WORLD.step) {
        stepGame(state, input, WORLD.step);
        if (state.phase === 'dead' || state.phase === 'win') break;
        acc -= WORLD.step;
      }
      if (input.wasPressed('c')) {
        const panel = $('craft-panel');
        if (panel) {
          panel.classList.toggle('show');
          buildCraftPanel(state);
        }
      }
      if (input.wasPressed('q')) {
        const msg = eatBest(state);
        toast(state, msg, '#a8e88a');
      }
      if (input.wasPressed('m')) {
        state.sfx.setMuted(!state.sfx.muted);
        const mb = $('mute-btn');
        if (mb) mb.textContent = state.sfx.muted ? '🔇' : '🔊';
      }
      if (input.wasPressed('p') || input.wasPressed('escape')) {
        state.phase = 'pause';
        $('pause-screen').classList.add('show');
      }
      for (const recipe of listRecipes(state.inv)) {
        if (input.wasPressed(recipe.key)) {
          const msg = craft(state, recipe.id);
          if (msg) toast(state, msg, '#ffe08a');
          break;
        }
      }
      refreshHud(state);
    } else if (state.phase === 'title') {
      state.animTime += dt;
    }
    drawGame(state, ctx, state.animTime);
    input.endFrame();
    window.__ready = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return state;
}

if (typeof document !== 'undefined') {
  boot();
}
