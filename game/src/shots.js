// The screenshot scenes behind ?shot=start|day|night|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (gather the nearest node, craft a campfire, a spear and a torch when affordable, eat when
// hungry, fight the wolves that come close), so the frame is what a short game really looks
// like and the same seed always gives the same frame.
import { PLAYER, STEP } from './config.js';
import { canCraft, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const DAY_SECONDS = 45;
const NIGHT_SECONDS = 83;
const END_LIMIT_SECONDS = 900;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * The nearest node worth walking to. Once a campfire is lit the pilot works the ground
 * around it, so the fire (and the wolves it holds off) stays in frame.
 */
function nearestNode(state) {
  const fire = state.fires.length > 0 ? state.fires[0] : null;
  let best = null;
  let bestDist = Infinity;
  for (const node of state.nodes) {
    if (!node.active) continue;
    if (fire !== null && distance(node.x, node.y, fire.x, fire.y) > 430) continue;
    const d = distance(state.player.x, state.player.y, node.x, node.y);
    if (d < bestDist) { bestDist = d; best = node; }
  }
  if (best !== null) return best;
  for (const node of state.nodes) {
    if (!node.active) continue;
    const d = distance(state.player.x, state.player.y, node.x, node.y);
    if (d < bestDist) { bestDist = d; best = node; }
  }
  return best;
}

function nearestWolf(state) {
  let best = null;
  let bestDist = Infinity;
  for (const wolf of state.wolves) {
    if (!wolf.active || wolf.fleeing) continue;
    const d = distance(state.player.x, state.player.y, wolf.x, wolf.y);
    if (d < bestDist) { bestDist = d; best = wolf; }
  }
  return best;
}

/**
 * One step of steering. `careless` never fights, never eats and never crafts: the end
 * scene's hurried player, who is caught out once the wolves arrive. `defensive` never
 * chases a wolf: the night scene's player keeps gathering by the fire while the wolves
 * close in, so the threat is on screen instead of already dead.
 */
function autopilot(state, careless, defensive) {
  const player = state.player;
  const input = { mx: 0, my: 0, aimX: player.x, aimY: player.y - 60, attack: false, eat: false, craft: null };
  if (careless) {
    const node = nearestNode(state);
    if (node !== null) {
      const d = distance(player.x, player.y, node.x, node.y);
      if (d < PLAYER.attackRange - 6) {
        input.aimX = node.x;
        input.aimY = node.y;
        input.attack = true;
      } else {
        input.mx = (node.x - player.x) / d;
        input.my = (node.y - player.y) / d;
        input.aimX = node.x;
        input.aimY = node.y;
      }
    }
    return input;
  }
  if (player.hunger < 55 && (state.inventory.berry > 0 || state.inventory.meat > 0)) input.eat = true;
  if (player.hp < 45 && canCraft(state, 'bandage')) {
    input.craft = 'bandage';
    return input;
  }
  const wolf = nearestWolf(state);
  const wolfDist = wolf === null ? Infinity : distance(player.x, player.y, wolf.x, wolf.y);
  const range = PLAYER.attackRange + (player.hasSpear ? PLAYER.spearRangeBonus : 0);
  if (!defensive && wolf !== null && wolfDist < 170) {
    if (player.hasSpear || wolfDist < 90) {
      if (wolfDist < range - 6) {
        input.aimX = wolf.x;
        input.aimY = wolf.y;
        input.attack = true;
      } else {
        input.mx = (wolf.x - player.x) / wolfDist;
        input.my = (wolf.y - player.y) / wolfDist;
        input.aimX = wolf.x;
        input.aimY = wolf.y;
      }
      return input;
    }
    // No spear yet: fall back to the campfire's light instead of fighting bare-handed.
    if (state.fires.length > 0) {
      const fire = state.fires[0];
      const fd = distance(player.x, player.y, fire.x, fire.y);
      if (fd > 90) {
        input.mx = (fire.x - player.x) / fd;
        input.my = (fire.y - player.y) / fd;
      }
      input.aimX = wolf.x;
      input.aimY = wolf.y;
      return input;
    }
  }
  if (state.fires.length === 0 && canCraft(state, 'campfire')) {
    input.craft = 'campfire';
    return input;
  }
  if (!player.hasSpear && canCraft(state, 'spear')) {
    input.craft = 'spear';
    return input;
  }
  if (!player.hasTorch && canCraft(state, 'torch')) {
    input.craft = 'torch';
    return input;
  }
  const node = nearestNode(state);
  if (node !== null) {
    const fire = state.fires.length > 0 ? state.fires[0] : null;
    const fireDist = fire === null ? 0 : distance(player.x, player.y, fire.x, fire.y);
    const nodeFireDist = fire === null ? 0 : distance(node.x, node.y, fire.x, fire.y);
    if (fire !== null && fireDist > 380 && nodeFireDist > 300) {
      // Drifted too far from the fire with nothing worth gathering near it: walk home.
      input.mx = (fire.x - player.x) / fireDist;
      input.my = (fire.y - player.y) / fireDist;
      input.aimX = fire.x;
      input.aimY = fire.y;
      return input;
    }
    const d = distance(player.x, player.y, node.x, node.y);
    if (d < PLAYER.attackRange - 6) {
      input.aimX = node.x;
      input.aimY = node.y;
      input.attack = true;
    } else {
      input.mx = (node.x - player.x) / d;
      input.my = (node.y - player.y) / d;
      input.aimX = node.x;
      input.aimY = node.y;
    }
  }
  return input;
}

/**
 * Set `world` to the named scene (start, day, night or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { mx: 0, my: 0 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'night' ? NIGHT_SECONDS : DAY_SECONDS;
  const careless = name === 'end';
  const defensive = name === 'night';
  for (let index = 0; index < limit / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state, careless, defensive), false);
    if (events & EVENT_OVER) break;
    if (events & EVENT_WIN) break;
  }
  if (world.state.won) return { screen: SCREEN_WIN, best: world.state.score };
  if (world.state.over) return { screen: SCREEN_OVER, best: world.state.score };
  if (name === 'end') return { screen: SCREEN_OVER, best: world.state.score };
  return { screen: SCREEN_PLAY, best: world.state.score };
}
