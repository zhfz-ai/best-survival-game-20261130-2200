// EMBERFALL — everything the eye sees: the island, its trees and pond, the
// survivor and the wolves, the firelight that holds the night back, and the
// rain and ash that drift through it. Canvas only; the HUD is DOM.
import { PALETTE, VIEW, WORLD } from './config.js';

let lightCanvas = null;
let lightCtx = null;

/** A stable hash of two integers, for grass that never moves between frames. */
function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

/** Draw one radial pool of light onto the darkness canvas. */
function punchLight(ctx, x, y, radius, strength) {
  const g = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
  g.addColorStop(0, `rgba(0,0,0,${strength})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGame(state, ctx, time) {
  const cam = state.camera;
  const light = state.lightLevel; // 1 = full day, 0 = deep night
  ctx.save();
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  ctx.translate(-Math.round(cam.x), -Math.round(cam.y));

  drawGround(state, ctx);
  drawPond(state, ctx, time);
  drawNodes(state, ctx, time);
  drawStructures(state, ctx, time);
  drawPlayer(state, ctx, time);
  for (const wolf of state.wolves) drawWolf(state, ctx, wolf, time);
  drawParticles(state, ctx);
  drawTexts(state, ctx);
  ctx.restore();

  drawLighting(state, ctx, time);
  drawWeather(state, ctx, time);
  drawVignette(ctx);
}

function drawGround(state, ctx) {
  const cam = state.camera;
  const light = state.lightLevel;
  const grass = mixHex(PALETTE.grassNight, PALETTE.grassDay, light);
  ctx.fillStyle = grass;
  ctx.fillRect(cam.x - 20, cam.y - 20, VIEW.width + 40, VIEW.height + 40);
  // Dirt patches and grass blades, placed by tile hash so they never shift.
  const tile = 46;
  const x0 = Math.max(0, Math.floor(cam.x / tile) - 1);
  const x1 = Math.min(Math.ceil(WORLD.width / tile), Math.ceil((cam.x + VIEW.width) / tile) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / tile) - 1);
  const y1 = Math.min(Math.ceil(WORLD.height / tile), Math.ceil((cam.y + VIEW.height) / tile) + 1);
  for (let tx = x0; tx <= x1; tx += 1) {
    for (let ty = y0; ty <= y1; ty += 1) {
      const h = hash2(tx, ty);
      if (h < 0.12) {
        ctx.fillStyle = mixHex(PALETTE.dirt, '#6b4f30', 1 - light);
        ctx.beginPath();
        ctx.ellipse(tx * tile + 20, ty * tile + 20, 26 + h * 30, 16 + h * 20, h * 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (h < 0.55) {
        ctx.strokeStyle = mixHex('#2c4a26', '#7fae5f', light);
        ctx.lineWidth = 2;
        const bx = tx * tile + h * 40;
        const by = ty * tile + (hash2(ty, tx) * 40);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx - 3, by - 9);
        ctx.moveTo(bx + 4, by);
        ctx.lineTo(bx + 7, by - 8);
        ctx.stroke();
      }
    }
  }
  for (const f of state.world.flowers) {
    if (f.x < cam.x - 20 || f.x > cam.x + VIEW.width + 20 || f.y < cam.y - 20 || f.y > cam.y + VIEW.height + 20) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of state.world.pebbles) {
    if (p.x < cam.x - 20 || p.x > cam.x + VIEW.width + 20 || p.y < cam.y - 20 || p.y > cam.y + VIEW.height + 20) continue;
    ctx.fillStyle = 'rgba(120,110,95,0.7)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPond(state, ctx, time) {
  const pond = state.world.pond;
  const light = state.lightLevel;
  ctx.fillStyle = mixHex(PALETTE.waterNight, PALETTE.waterDay, light);
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${0.25 * light + 0.05})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    const wob = Math.sin(time * 0.8 + i * 2.1) * 4;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.rx * (0.4 + i * 0.22), pond.ry * (0.4 + i * 0.22), 0, 0.3 + wob * 0.01, Math.PI * 2 - 0.6);
    ctx.stroke();
  }
}

function drawNodes(state, ctx, time) {
  const cam = state.camera;
  for (const node of state.world.nodes) {
    if (node.x < cam.x - 80 || node.x > cam.x + VIEW.width + 80 || node.y < cam.y - 80 || node.y > cam.y + VIEW.height + 80) continue;
    const sway = Math.sin(time * 1.1 + node.sway) * 2;
    if (node.kind === 'tree') {
      const s = node.size;
      ctx.fillStyle = '#6b4a2c';
      ctx.fillRect(node.x - 5 * s, node.y - 6, 10 * s, 22);
      const greens = ['#2f6b2a', '#3a7d33', '#2a5e26'];
      const g = greens[Math.floor(node.tint * 3)];
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(node.x + sway, node.y - 26 * s, 26 * s, 0, Math.PI * 2);
      ctx.arc(node.x - 16 * s + sway, node.y - 10 * s, 18 * s, 0, Math.PI * 2);
      ctx.arc(node.x + 16 * s + sway, node.y - 10 * s, 18 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath();
      ctx.arc(node.x - 8 * s + sway, node.y - 34 * s, 10 * s, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = '#8d8d94';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y, 24 * node.size, 17 * node.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6f6f76';
      ctx.beginPath();
      ctx.ellipse(node.x - 5, node.y - 5, 12 * node.size, 8 * node.size, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(node.x - 7, node.y - 8, 7 * node.size, 4 * node.size, -0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = '#2c5a24';
      ctx.beginPath();
      ctx.arc(node.x, node.y, 20 * node.size, 0, Math.PI * 2);
      ctx.arc(node.x - 12, node.y + 4, 13 * node.size, 0, Math.PI * 2);
      ctx.arc(node.x + 12, node.y + 4, 13 * node.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d6455a';
      for (let i = 0; i < 5; i += 1) {
        const a = node.sway + i * 1.3;
        ctx.beginPath();
        ctx.arc(node.x + Math.cos(a) * 12, node.y + Math.sin(a) * 8 - 4, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (node.kind === 'grass') {
      ctx.strokeStyle = '#c9a94e';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i += 1) {
        ctx.beginPath();
        ctx.moveTo(node.x + i * 6, node.y + 6);
        ctx.quadraticCurveTo(node.x + i * 6 + sway, node.y - 8, node.x + i * 7 + sway * 1.4, node.y - 14);
        ctx.stroke();
      }
    }
    // Hits left: a shrinking ring under a half-cut node.
    if (node.hits < node.maxHits) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(node.x - 18, node.y + 22, 36, 5);
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(node.x - 18, node.y + 22, 36 * (node.hits / node.maxHits), 5);
    }
  }
}

function drawStructures(state, ctx, time) {
  const world = state.world;
  for (const shelter of world.shelters) {
    ctx.fillStyle = '#7a5a34';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 52, shelter.y + 22);
    ctx.lineTo(shelter.x - 44, shelter.y - 34);
    ctx.lineTo(shelter.x + 44, shelter.y - 34);
    ctx.lineTo(shelter.x + 52, shelter.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4a7a35';
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(shelter.x + i * 18, shelter.y - 30, 16, 7, 0.2 * i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(shelter.x - 40, shelter.y + 8, 80, 14);
  }
  for (const wall of world.walls) {
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(wall.x - 36, wall.y - 14, 72, 28);
    ctx.fillStyle = '#6e5233';
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(wall.x + i * 14 - 2, wall.y - 14, 4, 28);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(wall.x - 36, wall.y - 14, 72, 4);
  }
  for (const fire of world.fires) drawFire(ctx, fire.x, fire.y, time, fire.lit);
  for (const fire of world.fires) {
    if (!fire.lit) continue;
    ctx.fillStyle = 'rgba(255,120,40,0.25)';
    ctx.beginPath();
    ctx.arc(fire.x, fire.y, 10 + Math.sin(time * 9) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A campfire: stone ring, crossed logs, a flame that never sits still. */
export function drawFire(ctx, x, y, time, lit) {
  ctx.fillStyle = '#7d7d84';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 13, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#5a3d22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 13, y - 7);
  ctx.lineTo(x + 13, y + 7);
  ctx.moveTo(x + 13, y - 7);
  ctx.lineTo(x - 13, y + 7);
  ctx.stroke();
  if (!lit) return;
  const flick = Math.sin(time * 11) * 3 + Math.sin(time * 23) * 2;
  ctx.fillStyle = '#ff9d2e';
  ctx.beginPath();
  ctx.moveTo(x, y - 34 - flick);
  ctx.quadraticCurveTo(x + 13, y - 8, x + 6, y + 2);
  ctx.quadraticCurveTo(x, y + 8, x - 6, y + 2);
  ctx.quadraticCurveTo(x - 13, y - 8, x, y - 34 - flick);
  ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath();
  ctx.moveTo(x, y - 20 - flick * 0.6);
  ctx.quadraticCurveTo(x + 7, y - 4, x, y + 2);
  ctx.quadraticCurveTo(x - 7, y - 4, x, y - 20 - flick * 0.6);
  ctx.fill();
}

function drawPlayer(state, ctx, time) {
  const p = state.player;
  const bob = p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.4);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.rotate(p.angle + Math.PI / 2);
  ctx.fillStyle = p.flash > 0 ? '#ff6a5e' : '#3f6db3';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(16, -6, 14, 14);
  ctx.quadraticCurveTo(0, 20, -14, 14);
  ctx.quadraticCurveTo(-16, -6, 0, -20);
  ctx.fill();
  ctx.fillStyle = '#2c4f86';
  ctx.fillRect(-14, 8, 28, 6);
  // Head and hood.
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath();
  ctx.arc(0, -8, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f6db3';
  ctx.beginPath();
  ctx.arc(0, -11, 11, Math.PI, 0);
  ctx.fill();
  // Tool in hand, swinging when attacking.
  const swing = p.swing > 0 ? Math.sin((p.swing / 0.22) * Math.PI) * 1.4 : 0;
  ctx.rotate(-0.6 + swing);
  ctx.strokeStyle = p.hasSpear ? '#8a6a42' : '#6b4a2c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(12, 4);
  ctx.lineTo(12, p.hasSpear ? -34 : -24);
  ctx.stroke();
  if (p.hasAxe) {
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(12, -24);
    ctx.lineTo(24, -18);
    ctx.lineTo(12, -12);
    ctx.closePath();
    ctx.fill();
  } else if (p.hasSpear) {
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(12, -34);
    ctx.lineTo(18, -24);
    ctx.lineTo(6, -24);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Torch glow is drawn by the lighting pass; the flame itself sits here.
  if (p.torchTime > 0) {
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.angle) * 26, p.y + Math.sin(p.angle) * 26 - 6, 5 + Math.sin(time * 12) * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gathering progress ring.
  if (p.gatherTarget) {
    const t = p.gatherTarget;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(t.x, t.y - 34, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(t.x, t.y - 34, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p.gatherProgress / 0.55));
    ctx.stroke();
  }
}

function drawWolf(state, ctx, wolf, time) {
  const lope = Math.sin(time * 10 + wolf.x) * 3;
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(wolf.angle ?? 0);
  const fur = wolf.alpha ? '#4a4a52' : '#7a7468';
  const belly = wolf.alpha ? '#33333a' : '#a89e8d';
  // Tail.
  ctx.strokeStyle = fur;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.quadraticCurveTo(-32, -6 + lope, -30, -12 + lope);
  ctx.stroke();
  // Body.
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(2, 5, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head.
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.arc(22, -2, 11, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(16, -10);
  ctx.lineTo(19, -19);
  ctx.lineTo(24, -11);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(24, -11);
  ctx.lineTo(28, -19);
  ctx.lineTo(31, -10);
  ctx.closePath();
  ctx.fill();
  // Snout + eye. At night the eyes burn.
  ctx.fillStyle = belly;
  ctx.beginPath();
  ctx.ellipse(30, 0, 7, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = state.night ? '#ff3b30' : '#1d1d1d';
  ctx.beginPath();
  ctx.arc(24, -5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Legs, mid-lope.
  ctx.strokeStyle = fur;
  ctx.lineWidth = 4;
  for (const [lx, phase] of [[-14, 0], [-6, 1], [8, 1], [15, 0]]) {
    ctx.beginPath();
    ctx.moveTo(lx, 8);
    ctx.lineTo(lx + (phase ? lope : -lope) * 0.7, 16);
    ctx.stroke();
  }
  ctx.restore();
  if (wolf.flash > 0) {
    ctx.fillStyle = 'rgba(255,80,60,0.35)';
    ctx.beginPath();
    ctx.arc(wolf.x, wolf.y, wolf.radius + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  if (wolf.health < wolf.maxHealth) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(wolf.x - 20, wolf.y - 30, 40, 5);
    ctx.fillStyle = '#e0483e';
    ctx.fillRect(wolf.x - 20, wolf.y - 30, 40 * (wolf.health / wolf.maxHealth), 5);
  }
}

function drawParticles(state, ctx) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTexts(state, ctx) {
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const t of state.texts) {
    ctx.globalAlpha = Math.max(0, Math.min(1, t.life / 0.7));
    ctx.fillStyle = t.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 3;
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function drawLighting(state, ctx, time) {
  const light = state.lightLevel;
  if (light > 0.97) return;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW.width;
    lightCanvas.height = VIEW.height;
    lightCtx = lightCanvas.getContext('2d');
  }
  const lctx = lightCtx;
  const cam = state.camera;
  lctx.clearRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'source-over';
  const dark = 1 - light;
  lctx.fillStyle = `rgba(6,10,26,${0.82 * dark})`;
  lctx.fillRect(0, 0, VIEW.width, VIEW.height);
  lctx.globalCompositeOperation = 'destination-out';
  const p = state.player;
  punchLight(lctx, p.x - cam.x, p.y - cam.y, p.torchTime > 0 ? 240 : 150, 0.9);
  for (const fire of state.world.fires) {
    if (!fire.lit) continue;
    const flick = 260 + Math.sin(time * 9) * 18 + Math.sin(time * 17) * 10;
    punchLight(lctx, fire.x - cam.x, fire.y - cam.y, flick, 0.95);
  }
  for (const shelter of state.world.shelters) {
    punchLight(lctx, shelter.x - cam.x, shelter.y - cam.y, 120, 0.5);
  }
  ctx.drawImage(lightCanvas, 0, 0);
}

function drawWeather(state, ctx, time) {
  const weather = state.weather;
  if (weather.kind === 'rain') {
    ctx.strokeStyle = 'rgba(180,200,220,0.45)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 137 + time * 340) % (VIEW.width + 60)) - 30;
      const y = ((i * 89 + time * 520) % (VIEW.height + 40)) - 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 16);
      ctx.stroke();
    }
  }
  // Ash embers drift on the wind, always, thicker at dusk.
  const count = state.night ? 26 : 12;
  ctx.fillStyle = 'rgba(255,170,80,0.5)';
  for (let i = 0; i < count; i += 1) {
    const x = ((i * 211 + time * 26) % (VIEW.width + 40)) - 20;
    const y = ((i * 157 + time * 14) % (VIEW.height + 40)) - 20 + Math.sin(time + i) * 8;
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVignette(ctx) {
  const g = ctx.createRadialGradient(
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45,
    VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.85,
  );
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}
