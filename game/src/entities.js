// EMBERFALL — the living things: the survivor, the wolves, and the sparks
// and words that fly when they meet. All movement and combat rules live here.
import { NODE, PLAYER, WOLF } from './config.js';
import { addItem } from './crafting.js';
import { moveCircle, nearFire, nearShelter, nearestNode } from './world.js';

/** The survivor, standing in the island's clearing at dawn of day one. */
export function createPlayer(x, y) {
  return {
    x, y,
    radius: PLAYER.radius,
    angle: -Math.PI / 2,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    stamina: PLAYER.maxStamina,
    hasAxe: false,
    hasSpear: false,
    torchTime: 0,
    attackCd: 0,
    swing: 0,
    swingAngle: 0,
    gatherTarget: null,
    gatherProgress: 0,
    moving: false,
    sprinting: false,
    stepTimer: 0,
  };
}

/** A wolf at (x, y); `alpha` makes the big grey one that leads the pack. */
export function createWolf(x, y, alpha = false) {
  return {
    x, y,
    alpha,
    radius: alpha ? WOLF.radius + 7 : WOLF.radius,
    health: alpha ? WOLF.alphaHealth : WOLF.maxHealth,
    maxHealth: alpha ? WOLF.alphaHealth : WOLF.maxHealth,
    speed: alpha ? WOLF.alphaSpeed : WOLF.speed,
    attackCd: 0,
    bite: 0,
    growlCd: 2 + Math.random() * 4,
    flash: 0,
    wanderAngle: Math.random() * Math.PI * 2,
    wanderTimer: 0,
  };
}

/** A burst of sparks, leaves or blood: visual only, fades on its own. */
export function spawnParticles(state, x, y, color, count, speed = 120, size = 4, gravity = 0) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 30,
      life: 0.4 + Math.random() * 0.5,
      maxLife: 0.9,
      size: size * (0.6 + Math.random() * 0.8),
      color,
      gravity,
    });
  }
}

/** A word that floats up from the world and fades: "+3 Wood", "Cooked!". */
export function spawnFloatText(state, x, y, text, color = '#ffffff') {
  state.texts.push({ x, y, text, color, life: 1.4, maxLife: 1.4 });
}

/** Hurt the player by `n`, with a red flash and a sound. Returns true if dead. */
export function hurtPlayer(state, n, sfx) {
  const p = state.player;
  p.health = Math.max(0, p.health - n);
  p.flash = 0.25;
  if (sfx) sfx.play('hurt');
  spawnParticles(state, p.x, p.y, '#e0483e', 8, 140, 4);
  return p.health <= 0;
}

/** The player's whole turn: move, gather, swing, eat away at hunger. */
export function updatePlayer(state, input, dt, sfx) {
  const p = state.player;
  const world = state.world;
  const [mx, my] = input.moveVector();
  p.moving = mx !== 0 || my !== 0;
  p.sprinting = p.moving && input.down('shift') && p.stamina > 1;
  const speed = p.sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (p.moving) {
    const [nx, ny] = moveCircle(world, p.x, p.y, p.radius, mx * speed * dt, my * speed * dt);
    p.x = nx;
    p.y = ny;
    p.stepTimer -= dt;
    if (p.stepTimer <= 0) {
      p.stepTimer = p.sprinting ? 0.22 : 0.32;
      spawnParticles(state, p.x, p.y + 14, 'rgba(60,50,30,0.5)', 1, 20, 3);
    }
  }
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else p.stamina = Math.min(PLAYER.maxStamina, p.stamina + PLAYER.staminaRegen * dt);

  // Face the mouse: the survivor always looks where the player looks.
  const cam = state.camera;
  const wx = cam.x + input.mouseX;
  const wy = cam.y + input.mouseY;
  p.angle = Math.atan2(wy - p.y, wx - p.x);

  // Hunger drains; an empty belly eats health instead.
  const drain = p.sprinting ? PLAYER.hungerSprintDrain : PLAYER.hungerDrain;
  p.hunger = Math.max(0, p.hunger - drain * dt);
  if (p.hunger <= 0) p.health = Math.max(0, p.health - PLAYER.starveDps * dt);
  // A lit fire and a full belly mend wounds; a roof mends them faster.
  const fire = nearFire(world, p.x, p.y, 170);
  if (fire && p.hunger > 20) p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.firesideHeal * dt);
  if (nearShelter(world, p.x, p.y, 130)) {
    p.health = Math.min(PLAYER.maxHealth, p.health + PLAYER.firesideHeal * 1.6 * dt);
  }
  if (p.torchTime > 0) p.torchTime -= dt;
  if (p.attackCd > 0) p.attackCd -= dt;
  if (p.swing > 0) p.swing -= dt;
  if (p.flash > 0) p.flash -= dt;

  // Gathering: hold E beside a tree, rock, bush or tuft of grass.
  const node = nearestNode(world, p.x, p.y, PLAYER.gatherRange);
  if (input.down('e') && node) {
    if (p.gatherTarget !== node) {
      p.gatherTarget = node;
      p.gatherProgress = 0;
    }
    const rate = p.hasAxe ? 2.1 : 1;
    p.gatherProgress += dt * rate;
    if (Math.random() < dt * 6) {
      spawnParticles(state, node.x, node.y, node.kind === 'tree' ? '#7a5a34' : '#9a9a9a', 1, 60, 3);
    }
    if (p.gatherProgress >= PLAYER.gatherTime) {
      p.gatherProgress = 0;
      node.hits -= 1;
      for (const [id, n] of Object.entries(node.yield)) addItem(state.inv, id, n);
      state.stats.gathered += 1;
      const got = Object.entries(node.yield).map(([id, n]) => `+${n} ${id}`).join(' ');
      spawnFloatText(state, node.x, node.y - 30, got, '#ffe08a');
      if (sfx) sfx.play(node.kind === 'tree' || node.kind === 'rock' ? 'chop' : 'pickup');
      spawnParticles(state, node.x, node.y, '#ffd76a', 10, 130, 4);
      if (node.hits <= 0) {
        spawnParticles(state, node.x, node.y, '#8a6b48', 22, 170, 5);
        world.nodes = world.nodes.filter((n) => n !== node);
        p.gatherTarget = null;
      }
    }
  } else {
    p.gatherTarget = null;
    p.gatherProgress = 0;
  }

  // Attack: click or Space swings whatever the survivor holds.
  if ((input.mouseClicked || input.wasPressed(' ')) && p.attackCd <= 0) {
    p.attackCd = PLAYER.attackCooldown * (p.hasSpear ? 1.25 : 1);
    p.swing = 0.22;
    p.swingAngle = p.angle;
    const reach = PLAYER.attackRange + (p.hasSpear ? 34 : 0);
    const damage = PLAYER.attackDamage * (p.hasAxe ? 1.8 : 1) * (p.hasSpear ? 1.4 : 1);
    if (sfx) sfx.play('hit');
    for (const wolf of [...state.wolves]) {
      const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
      if (d > reach + wolf.radius) continue;
      const ang = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      let diff = Math.abs(ang - p.angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > PLAYER.attackArc) continue;
      wolf.health -= damage;
      wolf.flash = 0.2;
      wolf.x += Math.cos(ang) * 26;
      wolf.y += Math.sin(ang) * 26;
      state.stats.damageDealt += damage;
      spawnParticles(state, wolf.x, wolf.y, '#e0483e', 10, 150, 4);
      if (wolf.health <= 0) killWolf(state, wolf, sfx);
    }
  }
}

/** A wolf falls: meat for the pot, and the pack thins for tonight. */
export function killWolf(state, wolf, sfx) {
  state.wolves = state.wolves.filter((w) => w !== wolf);
  state.stats.kills += 1;
  addItem(state.inv, 'meat', wolf.alpha ? 4 : 2);
  spawnFloatText(state, wolf.x, wolf.y - 20, wolf.alpha ? '+4 Raw Meat' : '+2 Raw Meat', '#ffb08a');
  spawnParticles(state, wolf.x, wolf.y, '#c9a06a', 18, 160, 5);
  if (sfx) sfx.play('die');
}

/** One wolf's turn: smell the survivor, circle the fire, bite. */
export function updateWolf(state, wolf, dt, sfx) {
  const p = state.player;
  const world = state.world;
  if (wolf.attackCd > 0) wolf.attackCd -= dt;
  if (wolf.bite > 0) wolf.bite -= dt;
  if (wolf.flash > 0) wolf.flash -= dt;
  if (wolf.growlCd > 0) {
    wolf.growlCd -= dt;
    if (wolf.growlCd <= 0) {
      wolf.growlCd = 6 + Math.random() * 6;
      if (sfx && Math.hypot(wolf.x - p.x, wolf.y - p.y) < 700) sfx.play('wolf');
    }
  }
  const dist = Math.hypot(p.x - wolf.x, p.y - wolf.y);
  const sense = state.night ? WOLF.senseNight : WOLF.senseDay;
  const fire = nearFire(world, wolf.x, wolf.y, WOLF.fireFear + 40);
  const afraid = fire && !wolf.alpha && state.dayCount < 4;
  let tx = wolf.x;
  let ty = wolf.y;
  let hunting = false;
  if (dist < sense && !afraid) {
    tx = p.x;
    ty = p.y;
    hunting = true;
  } else if (afraid) {
    // Circle the firelight, waiting for the flame to die.
    const a = Math.atan2(wolf.y - fire.y, wolf.x - fire.x) + dt * 0.5;
    tx = fire.x + Math.cos(a) * (WOLF.fireFear + 30);
    ty = fire.y + Math.sin(a) * (WOLF.fireFear + 30);
  } else {
    wolf.wanderTimer -= dt;
    if (wolf.wanderTimer <= 0) {
      wolf.wanderTimer = 2 + Math.random() * 3;
      wolf.wanderAngle = Math.random() * Math.PI * 2;
    }
    tx = wolf.x + Math.cos(wolf.wanderAngle) * 120;
    ty = wolf.y + Math.sin(wolf.wanderAngle) * 120;
  }
  const dx = tx - wolf.x;
  const dy = ty - wolf.y;
  const d = Math.hypot(dx, dy);
  if (d > 4) {
    const sp = hunting ? wolf.speed : wolf.speed * 0.45;
    const [nx, ny] = moveCircle(world, wolf.x, wolf.y, wolf.radius, (dx / d) * sp * dt, (dy / d) * sp * dt);
    wolf.x = nx;
    wolf.y = ny;
    wolf.angle = Math.atan2(dy, dx);
  }
  if (dist < WOLF.attackRange + p.radius && wolf.attackCd <= 0) {
    wolf.attackCd = WOLF.attackCooldown;
    wolf.bite = 0.25;
    const damage = wolf.alpha ? WOLF.alphaDamage : WOLF.damage;
    if (hurtPlayer(state, damage, sfx)) state.phase = 'dead';
  }
}

/** Sparks and words age out; call once per frame. */
export function updateFx(state, dt) {
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.gravity * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const t of state.texts) {
    t.life -= dt;
    t.y -= 26 * dt;
  }
  state.texts = state.texts.filter((t) => t.life > 0);
}
