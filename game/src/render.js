// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 window
// onto the 2560x1600 world follows the survivor; the margin is filled with the backdrop
// colour. Day and night are a dark overlay with light punched out around the survivor, the
// torch and every campfire; rain is streaks over the view. The HUD is drawn in the same art
// as the world: health and hunger bars, the day dial, the inventory and the crafting bar.
import {
  DAY, FONT, PALETTE, PLAYER, RECIPES, VIEW, WORLD,
} from './config.js';
import { canCraft, KIND_BUSH, KIND_GRASS, KIND_ROCK, KIND_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const DAY_LENGTH = DAY.daySeconds + DAY.nightSeconds;
const DAY_FRACTION = DAY.daySeconds / DAY_LENGTH;
const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };
const BAR = { width: 220, height: 18 };

const ITEM_NAMES = { wood: '木材', stone: '石头', fiber: '纤维', berry: '浆果', meat: '狼肉' };
const ITEM_COLORS = { wood: '#c98f4e', stone: '#c9c9cf', fiber: '#b8c46a', berry: '#e86a7a', meat: '#e8a34c' };

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const nightCanvas = document.createElement('canvas');
  const nightContext = nightCanvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0, camX: 0, camY: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    nightCanvas.width = width;
    nightCanvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.ox = (width - VIEW.width * view.scale) / 2;
    view.oy = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  /** World coordinates into device pixels of the canvas. */
  function toView(x, y) {
    return { x: view.ox + (x - view.camX) * view.scale, y: view.oy + (y - view.camY) * view.scale };
  }

  function updateCamera(state) {
    const p = state.player;
    view.camX = clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
    view.camY = clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
  }

  function drawGround(state) {
    context.fillStyle = PALETTE.grass;
    context.fillRect(view.ox, view.oy, VIEW.width * view.scale, VIEW.height * view.scale);
    for (const patch of state.decor.patches) {
      const pos = toView(patch.x, patch.y);
      const pr = patch.r * view.scale;
      if (pos.x < view.ox - pr || pos.x > view.ox + VIEW.width * view.scale + pr || pos.y < view.oy - pr || pos.y > view.oy + VIEW.height * view.scale + pr) continue;
      context.fillStyle = patch.shade < 0.5 ? 'rgba(62,107,49,0.35)' : 'rgba(87,138,68,0.30)';
      context.beginPath();
      context.arc(pos.x, pos.y, patch.r * view.scale, 0, Math.PI * 2);
      context.fill();
    }
    for (const clearing of state.decor.clearings) {
      const pos = toView(clearing.x, clearing.y);
      context.fillStyle = 'rgba(122,92,56,0.5)';
      context.beginPath();
      context.ellipse(pos.x, pos.y, clearing.r * view.scale, clearing.r * 0.62 * view.scale, 0.4, 0, Math.PI * 2);
      context.fill();
    }
    const pond = state.decor.pond;
    const pondPos = toView(pond.x, pond.y);
    context.fillStyle = PALETTE.pond;
    context.beginPath();
    context.ellipse(pondPos.x, pondPos.y, pond.rx * view.scale, pond.ry * view.scale, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.pondDeep;
    context.beginPath();
    context.ellipse(pondPos.x, pondPos.y, pond.rx * 0.62 * view.scale, pond.ry * 0.6 * view.scale, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(pondPos.x - pond.rx * 0.2 * view.scale, pondPos.y, pond.rx * 0.3 * view.scale, pond.ry * 0.22 * view.scale, 0, 0, Math.PI * 2);
    context.stroke();
    for (const flower of state.decor.flowers) {
      const pos = toView(flower.x, flower.y);
      if (pos.x < view.ox || pos.x > view.ox + VIEW.width * view.scale || pos.y < view.oy || pos.y > view.oy + VIEW.height * view.scale) continue;
      context.fillStyle = flower.color;
      context.beginPath();
      context.arc(pos.x, pos.y, 3 * view.scale, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawNode(node, flicker) {
    const pos = toView(node.x, node.y);
    const s = view.scale;
    if (pos.x < view.ox - 80 || pos.x > view.ox + VIEW.width * s + 80 || pos.y < view.oy - 80 || pos.y > view.oy + VIEW.height * s + 80) return;
    if (!node.active) {
      // What is left after the harvest: a stump, rubble, a bare bush, cut grass.
      if (node.kind === KIND_TREE) {
        context.fillStyle = PALETTE.trunk;
        context.beginPath();
        context.arc(pos.x, pos.y + 8 * s, 12 * s, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = '#8a6a3f';
        context.beginPath();
        context.arc(pos.x, pos.y + 6 * s, 9 * s, 0, Math.PI * 2);
        context.fill();
      } else if (node.kind === KIND_ROCK) {
        context.fillStyle = PALETTE.rockDark;
        context.beginPath();
        context.ellipse(pos.x, pos.y + 8 * s, 16 * s, 7 * s, 0, 0, Math.PI * 2);
        context.fill();
      } else if (node.kind === KIND_BUSH) {
        context.fillStyle = '#356b2b';
        context.beginPath();
        context.arc(pos.x, pos.y - 2 * s, 12 * s, 0, Math.PI * 2);
        context.fill();
      } else {
        context.strokeStyle = 'rgba(184,196,106,0.6)';
        context.lineWidth = 2 * s;
        context.lineCap = 'round';
        context.beginPath();
        context.moveTo(pos.x - 8 * s, pos.y + 6 * s);
        context.lineTo(pos.x - 6 * s, pos.y - 2 * s);
        context.moveTo(pos.x + 8 * s, pos.y + 6 * s);
        context.lineTo(pos.x + 6 * s, pos.y - 2 * s);
        context.stroke();
      }
      return;
    }
    const sway = Math.sin(flicker * 1.4 + node.phase) * 2 * s;
    if (node.kind === KIND_TREE) {
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(pos.x, pos.y + 18 * s, 20 * s, 7 * s, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.trunk;
      context.fillRect(pos.x - 5 * s, pos.y - 6 * s, 10 * s, 26 * s);
      if (node.pine) {
        context.fillStyle = node.hits < node.maxHits ? PALETTE.pineDark : PALETTE.pine;
        for (let layer = 0; layer < 3; layer += 1) {
          const w = (34 - layer * 9) * s;
          const y = pos.y - (8 + layer * 20) * s;
          context.beginPath();
          context.moveTo(pos.x + sway * (layer + 1) * 0.4 - w, y + 22 * s);
          context.lineTo(pos.x + sway * (layer + 1) * 0.4, y - 6 * s);
          context.lineTo(pos.x + sway * (layer + 1) * 0.4 + w, y + 22 * s);
          context.closePath();
          context.fill();
        }
      } else {
        context.fillStyle = node.hits < node.maxHits ? PALETTE.oak : PALETTE.oak;
        context.beginPath();
        context.arc(pos.x + sway - 16 * s, pos.y - 26 * s, 20 * s, 0, Math.PI * 2);
        context.arc(pos.x + sway + 16 * s, pos.y - 26 * s, 20 * s, 0, Math.PI * 2);
        context.arc(pos.x + sway, pos.y - 44 * s, 24 * s, 0, Math.PI * 2);
        context.fill();
      }
      if (node.hits < node.maxHits) {
        context.fillStyle = 'rgba(255,255,255,0.75)';
        context.fillRect(pos.x - 14 * s, pos.y - 58 * s, 28 * s * (node.hits / node.maxHits), 4 * s);
      }
    } else if (node.kind === KIND_ROCK) {
      context.fillStyle = 'rgba(0,0,0,0.25)';
      context.beginPath();
      context.ellipse(pos.x, pos.y + 14 * s, 24 * s, 7 * s, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = node.hits < node.maxHits ? PALETTE.rockDark : PALETTE.rock;
      context.beginPath();
      context.moveTo(pos.x - 24 * s, pos.y + 12 * s);
      context.lineTo(pos.x - 16 * s, pos.y - 16 * s);
      context.lineTo(pos.x + 6 * s, pos.y - 22 * s);
      context.lineTo(pos.x + 24 * s, pos.y + 2 * s);
      context.lineTo(pos.x + 14 * s, pos.y + 14 * s);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.moveTo(pos.x - 16 * s, pos.y - 16 * s);
      context.lineTo(pos.x + 6 * s, pos.y - 22 * s);
      context.lineTo(pos.x + 2 * s, pos.y - 4 * s);
      context.closePath();
      context.fill();
      if (node.hits < node.maxHits) {
        context.fillStyle = 'rgba(255,255,255,0.75)';
        context.fillRect(pos.x - 14 * s, pos.y - 32 * s, 28 * s * (node.hits / node.maxHits), 4 * s);
      }
    } else if (node.kind === KIND_BUSH) {
      context.fillStyle = 'rgba(0,0,0,0.22)';
      context.beginPath();
      context.ellipse(pos.x, pos.y + 10 * s, 18 * s, 6 * s, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.bush;
      context.beginPath();
      context.arc(pos.x + sway - 10 * s, pos.y - 4 * s, 13 * s, 0, Math.PI * 2);
      context.arc(pos.x + sway + 10 * s, pos.y - 4 * s, 13 * s, 0, Math.PI * 2);
      context.arc(pos.x + sway, pos.y - 14 * s, 15 * s, 0, Math.PI * 2);
      context.fill();
      if (node.active) {
        context.fillStyle = PALETTE.berry;
        for (let index = 0; index < 5; index += 1) {
          const a = node.phase + index * 1.256;
          context.beginPath();
          context.arc(pos.x + sway + Math.cos(a) * 12 * s, pos.y - 8 * s + Math.sin(a) * 8 * s, 3.4 * s, 0, Math.PI * 2);
          context.fill();
        }
      }
    } else {
      context.strokeStyle = PALETTE.fiber;
      context.lineWidth = 2.4 * s;
      context.lineCap = 'round';
      for (let index = -1; index <= 1; index += 1) {
        context.beginPath();
        context.moveTo(pos.x + index * 7 * s, pos.y + 6 * s);
        context.quadraticCurveTo(pos.x + index * 9 * s + sway * 0.5, pos.y - 8 * s, pos.x + index * 11 * s + sway, pos.y - 16 * s);
        context.stroke();
      }
    }
  }

  function drawFire(fire, flicker) {
    const pos = toView(fire.x, fire.y);
    const s = view.scale;
    const fl = 1 + Math.sin(flicker * 9 + fire.x) * 0.12;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(pos.x, pos.y + 10 * s, 26 * s, 8 * s, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rockDark;
    for (let index = 0; index < 7; index += 1) {
      const a = (index / 7) * Math.PI * 2;
      context.beginPath();
      context.arc(pos.x + Math.cos(a) * 20 * s, pos.y + Math.sin(a) * 12 * s, 6 * s, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.ember;
    context.beginPath();
    context.arc(pos.x, pos.y, 12 * s, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.fire;
    context.beginPath();
    context.moveTo(pos.x - 9 * s * fl, pos.y + 2 * s);
    context.quadraticCurveTo(pos.x - 5 * s, pos.y - 22 * s * fl, pos.x, pos.y - 30 * s * fl);
    context.quadraticCurveTo(pos.x + 5 * s, pos.y - 22 * s * fl, pos.x + 9 * s * fl, pos.y + 2 * s);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(pos.x, pos.y - 4 * s, 5.5 * s * fl, 0, Math.PI * 2);
    context.fill();
  }

  function drawWolf(wolf, isNight) {
    const pos = toView(wolf.x, wolf.y);
    const s = view.scale;
    if (pos.x < view.ox - 60 || pos.x > view.ox + VIEW.width * s + 60 || pos.y < view.oy - 60 || pos.y > view.oy + VIEW.height * s + 60) return;
    context.save();
    context.globalAlpha = wolf.alpha;
    context.fillStyle = 'rgba(0,0,0,0.3)';
    context.beginPath();
    context.ellipse(pos.x, pos.y + 12 * s, 20 * s, 6 * s, 0, 0, Math.PI * 2);
    context.fill();
    const ang = Math.atan2(wolf.y - (wolf.py ?? wolf.y), wolf.x - (wolf.px ?? wolf.x));
    const face = Math.abs(wolf.x - (wolf.px ?? wolf.x)) + Math.abs(wolf.y - (wolf.py ?? wolf.y)) > 0.5 ? ang : 0;
    const fx = Math.cos(face);
    const fy = Math.sin(face);
    context.fillStyle = WOLF_COLOR;
    context.beginPath();
    context.ellipse(pos.x, pos.y, 22 * s, 13 * s, face, 0, Math.PI * 2);
    context.fill();
    const hx = pos.x + fx * 20 * s;
    const hy = pos.y + fy * 20 * s - 4 * s;
    context.beginPath();
    context.arc(hx, hy, 10 * s, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(hx - 7 * s, hy - 6 * s);
    context.lineTo(hx - 9 * s, hy - 15 * s);
    context.lineTo(hx - 2 * s, hy - 9 * s);
    context.moveTo(hx + 7 * s, hy - 6 * s);
    context.lineTo(hx + 9 * s, hy - 15 * s);
    context.lineTo(hx + 2 * s, hy - 9 * s);
    context.fill();
    context.fillStyle = PALETTE.wolfEye;
    const ex = hx + fx * 4 * s;
    const ey = hy - 2 * s;
    context.beginPath();
    context.arc(ex - fy * 4 * s, ey + fx * 4 * s, 2.2 * s, 0, Math.PI * 2);
    context.arc(ex + fy * 4 * s, ey - fx * 4 * s, 2.2 * s, 0, Math.PI * 2);
    context.fill();
    if (isNight) {
      context.fillStyle = 'rgba(255,77,77,0.25)';
      context.beginPath();
      context.arc(ex - fy * 4 * s, ey + fx * 4 * s, 5 * s, 0, Math.PI * 2);
      context.arc(ex + fy * 4 * s, ey - fx * 4 * s, 5 * s, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    wolf.px = wolf.x;
    wolf.py = wolf.y;
  }

  const WOLF_COLOR = PALETTE.wolf;

  function drawPlayer(state) {
    const p = state.player;
    const pos = toView(p.x, p.y);
    const s = view.scale;
    const bob = p.moving ? Math.sin(state.flicker * 14) * 2 * s : 0;
    if (p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0) return;
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(pos.x, pos.y + 14 * s, 17 * s, 6 * s, 0, 0, Math.PI * 2);
    context.fill();
    // Tool arm: the hatchet, or the spear once crafted, swings with each strike.
    const toolAngle = p.facing + (p.swing > 0 ? (1 - p.swing) * 1.9 - 0.9 : 0.5);
    const hx = pos.x + Math.cos(toolAngle) * 20 * s;
    const hy = pos.y + bob * 0.4 + Math.sin(toolAngle) * 20 * s;
    context.strokeStyle = '#8a6a3f';
    context.lineWidth = 4 * s;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(pos.x + Math.cos(p.facing) * 10 * s, pos.y + bob * 0.4 + Math.sin(p.facing) * 10 * s);
    context.lineTo(hx, hy);
    context.stroke();
    if (p.hasSpear) {
      context.strokeStyle = '#d8d8de';
      context.lineWidth = 3 * s;
      context.beginPath();
      context.moveTo(hx, hy);
      context.lineTo(hx + Math.cos(toolAngle) * 26 * s, hy + Math.sin(toolAngle) * 26 * s);
      context.stroke();
    } else {
      context.fillStyle = '#c9c9cf';
      context.beginPath();
      context.arc(hx, hy, 6 * s, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(pos.x, pos.y + bob, 16 * s, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.hood;
    context.beginPath();
    context.arc(pos.x, pos.y + bob - 4 * s, 12 * s, Math.PI, 0);
    context.fill();
    context.fillStyle = '#f2d7ae';
    context.beginPath();
    context.arc(pos.x + Math.cos(p.facing) * 5 * s, pos.y + bob - 4 * s + Math.sin(p.facing) * 5 * s, 6.5 * s, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#2b2f38';
    context.beginPath();
    context.arc(pos.x + Math.cos(p.facing) * 7 * s - Math.sin(p.facing) * 2.5 * s, pos.y + bob - 4 * s + Math.sin(p.facing) * 7 * s + Math.cos(p.facing) * 2.5 * s, 1.6 * s, 0, Math.PI * 2);
    context.arc(pos.x + Math.cos(p.facing) * 7 * s + Math.sin(p.facing) * 2.5 * s, pos.y + bob - 4 * s + Math.sin(p.facing) * 7 * s - Math.cos(p.facing) * 2.5 * s, 1.6 * s, 0, Math.PI * 2);
    context.fill();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      const pos = toView(p.x, p.y);
      context.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(pos.x, pos.y, p.size * view.scale, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const f of state.floats) {
      const pos = toView(f.x, f.y);
      context.globalAlpha = clamp(f.life / f.maxLife, 0, 1);
      text(f.text, pos.x, pos.y, 20, f.color, 'center', 'alphabetic');
    }
    context.globalAlpha = 1;
  }

  /** How dark the night is right now: 0 in full day, up to 0.62 at deep night. */
  function nightAlpha(state) {
    if (!state.isNight) {
      const dusk = (DAY_FRACTION - state.timeOfDay) / 0.06;
      if (state.timeOfDay > DAY_FRACTION - 0.06 && state.timeOfDay < DAY_FRACTION) return 0.62 * (1 - clamp(dusk, 0, 1));
      const dawn = state.timeOfDay / 0.06;
      // Day 1 begins at dawn: there was no night before it, so it starts bright.
      if (state.timeOfDay < 0.06 && state.day > 1) return 0.62 * (1 - clamp(dawn, 0, 1));
      return 0;
    }
    const nightProgress = (state.timeOfDay - DAY_FRACTION) / (1 - DAY_FRACTION);
    if (nightProgress < 0.08) return 0.62 * (nightProgress / 0.08);
    if (nightProgress > 0.92) return 0.62 * ((1 - nightProgress) / 0.08);
    return 0.62;
  }

  function drawNight(state) {
    const alpha = nightAlpha(state);
    if (alpha <= 0.01) return;
    const ctx = nightContext;
    const s = view.scale;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, nightCanvas.width, nightCanvas.height);
    ctx.fillStyle = PALETTE.night;
    ctx.globalAlpha = alpha;
    ctx.fillRect(view.ox, view.oy, VIEW.width * s, VIEW.height * s);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    function hole(wx, wy, radius, strength) {
      const pos = toView(wx, wy);
      const sx = pos.x;
      const sy = pos.y;
      const grad = ctx.createRadialGradient(sx, sy, radius * 0.25 * s, sx, sy, radius * s);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, radius * s, 0, Math.PI * 2);
      ctx.fill();
    }
    const p = state.player;
    hole(p.x, p.y, p.hasTorch ? 230 : 150, 0.92);
    for (const fire of state.fires) hole(fire.x, fire.y, state.rain ? 250 : 320, 0.95);
    ctx.globalCompositeOperation = 'source-over';
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(nightCanvas, 0, 0);
  }

  function drawRain(state) {
    if (!state.rain) return;
    context.strokeStyle = 'rgba(157,184,214,0.45)';
    context.lineWidth = 1.6 * view.scale;
    context.lineCap = 'round';
    for (const drop of state.raindrops) {
      const pos = toView(drop.x, drop.y);
      if (pos.x < view.ox - 20 || pos.x > view.ox + VIEW.width * view.scale + 20 || pos.y < view.oy - 20 || pos.y > view.oy + VIEW.height * view.scale + 20) continue;
      context.beginPath();
      context.moveTo(pos.x, pos.y);
      context.lineTo(pos.x - 7 * view.scale, pos.y + 18 * view.scale);
      context.stroke();
    }
  }

  function drawBar(x, y, width, height, fraction, color, label, valueText) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 2, y - 2, width + 4, height + 4);
    context.fillStyle = '#2b2f38';
    context.fillRect(x, y, width, height);
    context.fillStyle = color;
    context.fillRect(x, y, width * clamp(fraction, 0, 1), height);
    text(label, x, y + height + 16, 14, PALETTE.text, 'left', 'alphabetic');
    text(valueText, x + width, y + height + 16, 14, PALETTE.text, 'right', 'alphabetic');
  }

  function drawHud(state, best) {
    const s = view.scale;
    context.textBaseline = 'alphabetic';
    // Health and hunger, top left.
    drawBar(24, 22, BAR.width, BAR.height, state.player.hp / PLAYER.maxHealth, PALETTE.health, '生命', `${Math.ceil(state.player.hp)} / ${PLAYER.maxHealth}`);
    drawBar(24, 62, BAR.width, BAR.height, state.player.hunger / PLAYER.maxHunger, PALETTE.hunger, '饱食', `${Math.ceil(state.player.hunger)} / ${PLAYER.maxHunger}`);
    // Day dial, top centre.
    const dialX = VIEW.width / 2;
    const dayText = `第 ${state.day} 天 / ${DAY.winDays} 天`;
    text(dayText, dialX, 34, 24, PALETTE.text, 'center', 'alphabetic');
    const arcY = 52;
    context.strokeStyle = 'rgba(255,255,255,0.35)';
    context.lineWidth = 3 * s;
    context.beginPath();
    context.arc(dialX, arcY + 26, 34, Math.PI, 0);
    context.stroke();
    const prog = state.timeOfDay;
    const ang = Math.PI + prog * Math.PI;
    const dotX = dialX + Math.cos(ang) * 34;
    const dotY = arcY + 26 + Math.sin(ang) * 34;
    context.fillStyle = state.isNight ? '#cdd7ff' : PALETTE.gold;
    context.beginPath();
    context.arc(dotX, dotY, 8, 0, Math.PI * 2);
    context.fill();
    text(state.isNight ? '夜晚 · 影狼出没' : state.rain ? '白天 · 下雨' : '白天', dialX, arcY + 62, 16, state.isNight ? '#ff9a9a' : PALETTE.muted, 'center', 'alphabetic');
    // Score and wolves, top right.
    text(`分数 ${state.score}`, VIEW.width - 24, 34, 24, PALETTE.text, 'right', 'alphabetic');
    const aliveWolves = state.wolves.filter((w) => w.active && !w.fleeing).length;
    if (aliveWolves > 0) text(`影狼 × ${aliveWolves}`, VIEW.width - 24, 62, 20, '#ff9a9a', 'right', 'alphabetic');
    else if (state.isNight) text('影狼 × 0', VIEW.width - 24, 62, 20, PALETTE.muted, 'right', 'alphabetic');
    else text(`最佳 ${best}`, VIEW.width - 24, 62, 20, PALETTE.muted, 'right', 'alphabetic');
    // Toast message, below the day dial so it never covers it.
    if (state.messageTimer > 0 && state.message) {
      context.globalAlpha = clamp(state.messageTimer, 0, 1);
      const w = context.measureText(state.message).width;
      context.fillStyle = 'rgba(0,0,0,0.6)';
      context.fillRect(VIEW.width / 2 - w / 2 - 14, 152, w + 28, 30);
      text(state.message, VIEW.width / 2, 174, 18, PALETTE.text, 'center', 'alphabetic');
      context.globalAlpha = 1;
    }
    // Inventory and crafting, bottom.
    const slotW = 92;
    const slotH = 52;
    const invX = 24;
    const invY = VIEW.height - slotH - 18;
    const keys = ['wood', 'stone', 'fiber', 'berry', 'meat'];
    for (let index = 0; index < keys.length; index += 1) {
      const key = keys[index];
      const x = invX + index * (slotW + 8);
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(x, invY, slotW, slotH);
      context.fillStyle = ITEM_COLORS[key];
      context.beginPath();
      context.arc(x + 16, invY + 26, 8, 0, Math.PI * 2);
      context.fill();
      text(ITEM_NAMES[key], x + 30, invY + 21, 16, PALETTE.text, 'left', 'alphabetic');
      text(String(state.inventory[key]), x + 30, invY + 43, 20, PALETTE.text, 'left', 'alphabetic');
    }
    const craftX = VIEW.width - 24 - 4 * (slotW + 8) + 8;
    const craftKeys = ['campfire', 'torch', 'spear', 'bandage'];
    for (let index = 0; index < craftKeys.length; index += 1) {
      const name = craftKeys[index];
      const recipe = RECIPES[name];
      const x = craftX + index * (slotW + 8);
      const afford = canCraft(state, name);
      const owned = (name === 'spear' && state.player.hasSpear) || (name === 'torch' && state.player.hasTorch);
      context.fillStyle = owned ? 'rgba(60,90,50,0.75)' : afford ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.35)';
      context.fillRect(x, invY, slotW, slotH);
      context.strokeStyle = afford || owned ? PALETTE.gold : 'rgba(255,255,255,0.2)';
      context.lineWidth = 1.5;
      context.strokeRect(x + 0.5, invY + 0.5, slotW - 1, slotH - 1);
      const cost = Object.keys(recipe.cost).map((key) => `${recipe.cost[key]}${ITEM_NAMES[key]}`).join(' ');
      text(`[${recipe.key}] ${recipe.name}`, x + 8, invY + 20, 15, owned ? '#b8e6a0' : afford ? PALETTE.text : PALETTE.muted, 'left', 'alphabetic');
      text(owned ? '已拥有' : cost, x + 8, invY + 41, 13, PALETTE.muted, 'left', 'alphabetic');
    }
    text('[E] 吃东西 · [空格/点击] 挥动工具 · [P] 暂停', VIEW.width / 2, VIEW.height - 84, 15, 'rgba(242,237,226,0.75)', 'center', 'alphabetic');
    // Off-screen wolf warning: an arrow at the view edge toward the nearest wolf.
    let nearest = null;
    let nearestDist = Infinity;
    for (const wolf of state.wolves) {
      if (!wolf.active || wolf.fleeing) continue;
      const d = Math.hypot(wolf.x - state.player.x, wolf.y - state.player.y);
      if (d < nearestDist) { nearestDist = d; nearest = wolf; }
    }
    if (nearest !== null && nearestDist > 560) {
      const ang = Math.atan2(nearest.y - state.player.y, nearest.x - state.player.x);
      const ax = VIEW.width / 2 + Math.cos(ang) * 300;
      const ay = VIEW.height / 2 + Math.sin(ang) * 200;
      context.save();
      context.translate(ax, ay);
      context.rotate(ang);
      context.fillStyle = '#ff4d4d';
      context.beginPath();
      context.moveTo(16, 0);
      context.lineTo(-10, -11);
      context.lineTo(-10, 11);
      context.closePath();
      context.fill();
      context.restore();
      text(`影狼 ${Math.round(nearestDist)}m`, ax, ay + 30, 15, '#ff9a9a', 'center', 'alphabetic');
    }
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(12,15,20,0.5)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, PANEL.width - 2, height - 2);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 78, 46, PALETTE.text, 'center', 'alphabetic');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center', 'alphabetic');
    }
    text(prompt, VIEW.width / 2, y + height - 38, 22, PALETTE.gold, 'center', 'alphabetic');
  }

  /** Paint one frame: the world, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    updateCamera(state);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawGround(state);
    for (const node of state.nodes) drawNode(node, state.flicker);
    for (const fire of state.fires) drawFire(fire, state.flicker);
    for (const wolf of state.wolves) if (wolf.active) drawWolf(wolf, state.isNight);
    drawPlayer(state);
    drawParticles(state);
    drawNight(state);
    drawRain(state);
    context.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    if (screen === SCREEN_TITLE) {
      const titleLines = [
        '白天采集木材、石头、浆果与纤维，合成营火、火把与木矛。',
        '夜晚影狼出没：躲进营火的光里，或者拿起木矛迎战。',
        '吃浆果和狼肉补充饱食，饿着肚子会掉血。活过 5 天，迎来黎明。',
        '',
        '移动 WASD / 方向键 · 挥动工具 空格 / 点击 · 吃东西 E',
        `合成 1 营火  2 火把  3 木矛  4 绷带 · 暂停 P`,
        '',
        best > 0 ? `最佳分数 ${best}` : '第一次来到这片荒野',
      ];
      drawPanel('EMBERFALL · 荒野余烬', titleLines, '按 空格 或 点击 开始');
      return;
    }
    drawHud(state, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('暂停', ['荒野在等你。营火还亮着，狼群还在徘徊。'], '按 P 继续');
    } else if (screen === SCREEN_OVER) {
      drawPanel('你倒在了荒野里', [
        `活到了第 ${state.day} 天 · 击退影狼 ${state.kills} 只 · 采集 ${state.gathered} 次`,
        `分数 ${state.score} · 最佳 ${Math.max(best, state.score)}`,
        '下一次，记得先点营火再入夜。',
      ], '按 空格 或 点击 再来一次');
    } else if (screen === SCREEN_WIN) {
      drawPanel('黎明——你活下来了！', [
        `熬过了 ${DAY.winDays} 个昼夜 · 击退影狼 ${state.kills} 只 · 采集 ${state.gathered} 次`,
        `分数 ${state.score} · 最佳 ${Math.max(best, state.score)}`,
        '荒野余烬之上，你就是黎明。',
      ], '按 空格 或 点击 再玩一次');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
