// The game's rules and state, with no drawing and no browser in it: the survivor, the world
// of trees, rocks, berry bushes and grass, the day-night cycle, the wolves that hunt at night,
// gathering, crafting and eating. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react (sounds, announcements) without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import {
  DAY, FOOD, GATHER, NODES, PLAYER, RAIN_CHANCE, RECIPES, SCORE, WOLF, WORLD,
} from './config.js';
import { makeNoise } from './random.js';

export const KIND_TREE = 0;
export const KIND_ROCK = 1;
export const KIND_BUSH = 2;
export const KIND_GRASS = 3;

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_CRAFT = 4;
export const EVENT_EAT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_DAY = 32;
export const EVENT_OVER = 64;
export const EVENT_WIN = 128;
export const EVENT_BITE = 256;
export const EVENT_SWING = 512;

const DAY_LENGTH = DAY.daySeconds + DAY.nightSeconds;
const DAY_FRACTION = DAY.daySeconds / DAY_LENGTH;
const MAX_PARTICLES = 160;
const MAX_FLOATS = 24;
const MAX_WOLVES = 14;

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** True when the player can afford the recipe named `name`. */
export function canCraft(state, name) {
  const cost = RECIPES[name].cost;
  for (const key of Object.keys(cost)) if ((state.inventory[key] ?? 0) < cost[key]) return false;
  return true;
}

function payCost(state, cost) {
  for (const key of Object.keys(cost)) state.inventory[key] -= cost[key];
}

export function createWorld(random) {
  const noise = makeNoise(random);
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2, radius: PLAYER.radius,
    hp: PLAYER.maxHealth, hunger: PLAYER.maxHunger, facing: -Math.PI / 2,
    attackTimer: 0, invulnerable: 0, hasSpear: false, hasTorch: false,
    swing: 0, swingAngle: 0, moving: false,
  };
  const inventory = { wood: 0, stone: 0, fiber: 0, berry: 0, meat: 0 };
  const nodes = [];
  const wolves = [];
  const fires = [];
  const particles = [];
  const floats = [];
  const raindrops = [];
  const decor = { patches: [], clearings: [], flowers: [], pond: { x: 0, y: 0, rx: 0, ry: 0 } };
  const state = {
    player, inventory, nodes, wolves, fires, particles, floats, raindrops, decor, noise,
    day: 1, timeOfDay: 0, isNight: false, rain: false, elapsed: 0,
    score: 0, kills: 0, gathered: 0, daysSurvived: 0,
    message: '', messageTimer: 0, over: false, won: false, nightSpawned: 0,
    spawnTimer: 0, flicker: 0,
  };

  function scatter(count, minR, maxR, keepClear) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = 90 + random() * (WORLD.width - 180);
      const y = 90 + random() * (WORLD.height - 180);
      if (keepClear && distance(x, y, WORLD.width / 2, WORLD.height / 2) < keepClear) continue;
      let ok = true;
      for (const other of placed) if (distance(x, y, other.x, other.y) < minR) { ok = false; break; }
      if (ok) placed.push({ x, y });
    }
    return placed;
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.hp = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.facing = -Math.PI / 2;
    player.attackTimer = 0;
    player.invulnerable = 0;
    player.hasSpear = false;
    player.hasTorch = false;
    player.swing = 0;
    player.moving = false;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.fiber = 0;
    inventory.berry = 0;
    inventory.meat = 0;
    nodes.length = 0;
    for (const spot of scatter(NODES.trees, 70, 0, 220)) {
      nodes.push({ kind: KIND_TREE, x: spot.x, y: spot.y, radius: 24, hits: GATHER.treeHits, maxHits: GATHER.treeHits, active: true, phase: random() * Math.PI * 2, pine: random() < 0.6 });
    }
    for (const spot of scatter(NODES.rocks, 70, 0, 200)) {
      nodes.push({ kind: KIND_ROCK, x: spot.x, y: spot.y, radius: 24, hits: GATHER.rockHits, maxHits: GATHER.rockHits, active: true, phase: random() * Math.PI * 2, pine: false });
    }
    for (const spot of scatter(NODES.bushes, 60, 0, 160)) {
      nodes.push({ kind: KIND_BUSH, x: spot.x, y: spot.y, radius: 20, hits: GATHER.bushHits, maxHits: GATHER.bushHits, active: true, phase: random() * Math.PI * 2, pine: false });
    }
    for (const spot of scatter(NODES.grass, 50, 0, 120)) {
      nodes.push({ kind: KIND_GRASS, x: spot.x, y: spot.y, radius: 14, hits: GATHER.grassHits, maxHits: GATHER.grassHits, active: true, phase: random() * Math.PI * 2, pine: false });
    }
    wolves.length = 0;
    fires.length = 0;
    particles.length = 0;
    floats.length = 0;
    raindrops.length = 0;
    decor.patches.length = 0;
    decor.clearings.length = 0;
    decor.flowers.length = 0;
    for (let index = 0; index < 90; index += 1) {
      decor.patches.push({ x: random() * WORLD.width, y: random() * WORLD.height, r: 60 + random() * 150, shade: random() });
    }
    for (let index = 0; index < 7; index += 1) {
      decor.clearings.push({ x: 200 + random() * (WORLD.width - 400), y: 200 + random() * (WORLD.height - 400), r: 90 + random() * 120 });
    }
    for (const spot of scatter(NODES.flowers, 40, 0, 100)) {
      decor.flowers.push({ x: spot.x, y: spot.y, color: random() < 0.5 ? '#e8b64c' : '#d97ba8' });
    }
    decor.pond = { x: WORLD.width * 0.22, y: WORLD.height * 0.24, rx: 190, ry: 120 };
    state.day = 1;
    state.timeOfDay = 0;
    state.isNight = false;
    state.rain = false;
    state.elapsed = 0;
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.daysSurvived = 0;
    state.message = '';
    state.messageTimer = 0;
    state.over = false;
    state.won = false;
    state.nightSpawned = 0;
    state.spawnTimer = 0;
    state.flicker = 0;
  }

  function say(text) {
    state.message = text;
    state.messageTimer = 3;
  }

  function burst(x, y, color, count, speed) {
    for (let index = 0; index < count; index += 1) {
      if (particles.length >= MAX_PARTICLES) return;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, life: 0.5 + random() * 0.4, maxLife: 0.9, color, size: 2 + random() * 3 });
    }
  }

  function floatText(x, y, text, color) {
    if (floats.length >= MAX_FLOATS) floats.shift();
    floats.push({ x, y, text, life: 1.1, maxLife: 1.1, color });
  }

  function nearestFire(x, y, maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (const fire of fires) {
      const d = distance(x, y, fire.x, fire.y);
      if (d < bestDist) { bestDist = d; best = fire; }
    }
    return best;
  }

  function spawnWolf() {
    if (wolves.length >= MAX_WOLVES) return;
    const angle = random() * Math.PI * 2;
    const dist = 640 + random() * 160;
    const x = clamp(player.x + Math.cos(angle) * dist, 40, WORLD.width - 40);
    const y = clamp(player.y + Math.sin(angle) * dist, 40, WORLD.height - 40);
    wolves.push({ x, y, hp: WOLF.health, active: true, biteTimer: 0, wander: random() * Math.PI * 2, fleeing: false, alpha: 1 });
  }

  function startNight() {
    state.nightSpawned = 0;
    const pack = Math.min(MAX_WOLVES, WOLF.basePack + state.day - 1);
    for (let index = 0; index < pack; index += 1) spawnWolf();
    state.nightSpawned = pack;
    state.spawnTimer = 10;
    say(state.day === 1 ? '夜幕降临——影狼出没！点起营火，拿起木矛！' : `第 ${state.day} 夜：影狼来了！`);
  }

  function startDay() {
    state.day += 1;
    state.daysSurvived += 1;
    state.score += SCORE.day;
    state.rain = random() < RAIN_CHANCE;
    for (const wolf of wolves) wolf.fleeing = true;
    if (state.day > DAY.winDays) {
      state.won = true;
      return EVENT_WIN;
    }
    say(state.rain ? `第 ${state.day} 天：熬过了黑夜，下雨了。` : `第 ${state.day} 天：熬过了黑夜。`);
    return EVENT_DAY;
  }

  function swingWeapon(aimX, aimY) {
    const range = PLAYER.attackRange + (player.hasSpear ? PLAYER.spearRangeBonus : 0);
    const damage = player.hasSpear ? PLAYER.spearDamage : PLAYER.hatchetDamage;
    const aim = Math.atan2(aimY - player.y, aimX - player.x);
    player.facing = aim;
    player.swing = 1;
    player.swingAngle = aim;
    player.attackTimer = PLAYER.attackCooldown;
    let hitSomething = false;
    let events = EVENT_SWING;
    // Wolves first: the threat answers before the harvest.
    let bestWolf = null;
    let bestWolfDist = Infinity;
    for (const wolf of wolves) {
      if (!wolf.active || wolf.fleeing) continue;
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d > range + wolf.radius) continue;
      const ang = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      let diff = Math.abs(ang - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < PLAYER.attackArc && d < bestWolfDist) { bestWolf = wolf; bestWolfDist = d; }
    }
    if (bestWolf !== null) {
      hitSomething = true;
      bestWolf.hp -= damage;
      const knock = 90;
      const ang = Math.atan2(bestWolf.y - player.y, bestWolf.x - player.x);
      bestWolf.x = clamp(bestWolf.x + Math.cos(ang) * knock, 20, WORLD.width - 20);
      bestWolf.y = clamp(bestWolf.y + Math.sin(ang) * knock, 20, WORLD.height - 20);
      burst(bestWolf.x, bestWolf.y, '#ff6b5e', 8, 160);
      if (bestWolf.hp <= 0) {
        bestWolf.active = false;
        state.kills += 1;
        state.score += SCORE.wolfKill;
        inventory.meat += 1;
        floatText(bestWolf.x, bestWolf.y - 20, '+1 狼肉', '#e8a34c');
        say('击退了一只影狼！+1 狼肉');
        events |= EVENT_WOLF_DOWN;
      }
    }
    if (!hitSomething) {
      let bestNode = null;
      let bestNodeDist = Infinity;
      for (const node of nodes) {
        if (!node.active) continue;
        const d = distance(player.x, player.y, node.x, node.y);
        if (d > range + node.radius) continue;
        const ang = Math.atan2(node.y - player.y, node.x - player.x);
        let diff = Math.abs(ang - aim);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff < PLAYER.attackArc && d < bestNodeDist) { bestNode = node; bestNodeDist = d; }
      }
      if (bestNode !== null) {
        hitSomething = true;
        bestNode.hits -= 1;
        const yields = { wood: 0, stone: 0, fiber: 0, berry: 0 };
        let label = '';
        let color = '#f2ede2';
        if (bestNode.kind === KIND_TREE) { yields.wood = GATHER.woodPerHit; label = `+${GATHER.woodPerHit} 木材`; color = '#c98f4e'; burst(bestNode.x, bestNode.y, '#8a6a3f', 7, 130); }
        else if (bestNode.kind === KIND_ROCK) { yields.stone = GATHER.stonePerHit; label = `+${GATHER.stonePerHit} 石头`; color = '#c9c9cf'; burst(bestNode.x, bestNode.y, '#8d8d94', 7, 130); }
        else if (bestNode.kind === KIND_BUSH) { yields.berry = GATHER.berriesPerHit; label = `+${GATHER.berriesPerHit} 浆果`; color = '#e86a7a'; burst(bestNode.x, bestNode.y, '#d43d4e', 8, 110); }
        else { yields.fiber = GATHER.fiberPerHit; label = `+${GATHER.fiberPerHit} 纤维`; color = '#b8c46a'; burst(bestNode.x, bestNode.y, '#b8c46a', 7, 110); }
        for (const key of Object.keys(yields)) inventory[key] += yields[key];
        state.gathered += 1;
        state.score += SCORE.gather;
        floatText(bestNode.x, bestNode.y - bestNode.radius - 6, label, color);
        if (bestNode.hits <= 0) {
          bestNode.active = false;
          burst(bestNode.x, bestNode.y, color, 12, 180);
        }
        events |= EVENT_GATHER;
      }
    }
    return events;
  }

  function craft(name) {
    if (name === 'bandage' && player.hp >= PLAYER.maxHealth) { say('生命已满，不需要绷带。'); return 0; }
    if (name === 'spear' && player.hasSpear) { say('已经有一把木矛了。'); return 0; }
    if (name === 'torch' && player.hasTorch) { say('已经点着火把了。'); return 0; }
    if (!canCraft(state, name)) {
      const cost = RECIPES[name].cost;
      const need = Object.keys(cost).map((key) => `${cost[key]}${key === 'wood' ? '木材' : key === 'stone' ? '石头' : '纤维'}`).join(' + ');
      say(`${RECIPES[name].name}需要 ${need}，材料不够。`);
      return 0;
    }
    payCost(state, RECIPES[name].cost);
    if (name === 'campfire') {
      const fx = clamp(player.x + Math.cos(player.facing) * 52, 40, WORLD.width - 40);
      const fy = clamp(player.y + Math.sin(player.facing) * 52, 40, WORLD.height - 40);
      fires.push({ x: fx, y: fy, radius: 150 });
      say('营火点起来了！狼不敢靠近，站旁边慢慢回血。');
    } else if (name === 'torch') {
      player.hasTorch = true;
      say('火把点着了，黑夜不再那么黑。');
    } else if (name === 'spear') {
      player.hasSpear = true;
      say('木矛做好了！攻击大幅提升。');
    } else {
      player.hp = Math.min(PLAYER.maxHealth, player.hp + 30);
      say('绷带包扎好了，+30 生命。');
    }
    burst(player.x, player.y, '#ffd23e', 10, 120);
    return EVENT_CRAFT;
  }

  function eat() {
    if (inventory.meat > 0) {
      inventory.meat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.meatHunger);
      say(`吃了狼肉，饱食 +${FOOD.meatHunger}。`);
      return EVENT_EAT;
    }
    if (inventory.berry > 0) {
      inventory.berry -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + FOOD.berryHunger);
      say(`吃了浆果，饱食 +${FOOD.berryHunger}。`);
      return EVENT_EAT;
    }
    say('没有吃的：采些浆果，或打狼得肉。');
    return 0;
  }

  /**
   * One fixed step. `input` is { mx, my, aimX, aimY, attack, eat, craft }.
   * With `harmless` set (the title screen's backdrop) the world idles: nothing spawns,
   * nothing hungers, nothing bites.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.flicker += dt;
    if (state.messageTimer > 0) state.messageTimer -= dt;
    for (let index = particles.length - 1; index >= 0; index -= 1) {
      const p = particles[index];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      if (p.life <= 0) particles.splice(index, 1);
    }
    for (let index = floats.length - 1; index >= 0; index -= 1) {
      const f = floats[index];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) floats.splice(index, 1);
    }
    if (state.over || state.won) return events;
    if (harmless) {
      state.elapsed += dt;
      return events;
    }

    state.elapsed += dt;
    const wasNight = state.isNight;
    state.timeOfDay += dt / DAY_LENGTH;
    if (state.timeOfDay >= 1) {
      state.timeOfDay -= 1;
      events |= startDay();
      if (state.won) return events | EVENT_WIN;
    }
    state.isNight = state.timeOfDay >= DAY_FRACTION;
    if (state.isNight && !wasNight) startNight();

    // Hunger: faster at night, worse in the rain; starving hurts.
    const drain = (state.isNight ? PLAYER.hungerDrainNight : PLAYER.hungerDrainDay) * (state.rain ? 1.2 : 1);
    player.hunger = Math.max(0, player.hunger - drain * dt);
    if (player.hunger <= 0) {
      player.hp -= PLAYER.starveDamage * dt;
      if (player.hp <= 0) {
        player.hp = 0;
        state.over = true;
        return events | EVENT_OVER;
      }
    }
    // Resting by a campfire slowly heals.
    if (nearestFire(player.x, player.y, 150) !== null && player.hp < PLAYER.maxHealth) {
      player.hp = Math.min(PLAYER.maxHealth, player.hp + PLAYER.fireHeal * dt);
    }

    // Move, then push out of trees and rocks.
    const mx = input.mx || 0;
    const my = input.my || 0;
    const len = Math.hypot(mx, my);
    player.moving = len > 0.01;
    if (player.moving) {
      const nx = player.x + (mx / (len || 1)) * PLAYER.speed * dt;
      const ny = player.y + (my / (len || 1)) * PLAYER.speed * dt;
      player.x = clamp(nx, 24, WORLD.width - 24);
      player.y = clamp(ny, 24, WORLD.height - 24);
      player.facing = Math.atan2(my, mx);
      for (const node of nodes) {
        if (!node.active || (node.kind !== KIND_TREE && node.kind !== KIND_ROCK)) continue;
        const d = distance(player.x, player.y, node.x, node.y);
        const min = player.radius + node.radius - 8;
        if (d < min && d > 0.01) {
          const push = (min - d) / d;
          player.x += (player.x - node.x) * push;
          player.y += (player.y - node.y) * push;
        }
      }
      player.x = clamp(player.x, 24, WORLD.width - 24);
      player.y = clamp(player.y, 24, WORLD.height - 24);
    }
    if (input.aimX !== undefined && input.aimY !== undefined && (input.aimX !== player.x || input.aimY !== player.y)) {
      player.facing = Math.atan2(input.aimY - player.y, input.aimX - player.x);
    }
    if (player.attackTimer > 0) player.attackTimer -= dt;
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt / 0.28);

    if (input.attack && player.attackTimer <= 0) events |= swingWeapon(input.aimX ?? player.x + Math.cos(player.facing) * 60, input.aimY ?? player.y + Math.sin(player.facing) * 60);
    if (input.craft) events |= craft(input.craft);
    if (input.eat) events |= eat();

    // Rain: keep a few streaks falling inside the view around the player.
    if (state.rain) {
      while (raindrops.length < 60) {
        raindrops.push({ x: player.x - 640 + random() * 1280, y: player.y - 360 + random() * 720, speed: 520 + random() * 220 });
      }
      for (const drop of raindrops) {
        drop.y += drop.speed * dt;
        drop.x -= drop.speed * 0.25 * dt;
        if (drop.y > player.y + 380) { drop.y = player.y - 380; drop.x = player.x - 640 + random() * 1280; }
      }
    } else if (raindrops.length > 0) raindrops.length = 0;

    // Wolves: trickle in through the night, chase, keep off the fire, bite.
    if (state.isNight && state.nightSpawned < WOLF.basePack + state.day + 2) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnWolf();
        state.nightSpawned += 1;
        state.spawnTimer = 12;
      }
    }
    for (let index = wolves.length - 1; index >= 0; index -= 1) {
      const wolf = wolves[index];
      if (!wolf.active) { wolves.splice(index, 1); continue; }
      if (wolf.biteTimer > 0) wolf.biteTimer -= dt;
      const d = distance(wolf.x, wolf.y, player.x, player.y);
      const fire = nearestFire(wolf.x, wolf.y, WOLF.fireKeepAway);
      if (wolf.fleeing) {
        const away = Math.atan2(wolf.y - player.y, wolf.x - player.x);
        wolf.x += Math.cos(away) * WOLF.speed * 1.15 * dt;
        wolf.y += Math.sin(away) * WOLF.speed * 1.15 * dt;
        wolf.alpha = Math.max(0, wolf.alpha - dt * 0.8);
        if (wolf.alpha <= 0 || d > 900) { wolves.splice(index, 1); continue; }
      } else if (fire !== null && d > 120) {
        // Circle the fire's edge, looking for a way in.
        const fa = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
        const target = WOLF.fireKeepAway - 20;
        const radial = distance(wolf.x, wolf.y, fire.x, fire.y) - target;
        wolf.x += (Math.cos(fa) * radial * 0.6 + Math.cos(fa + Math.PI / 2) * 0.5) * WOLF.speed * 0.5 * dt;
        wolf.y += (Math.sin(fa) * radial * 0.6 + Math.sin(fa + Math.PI / 2) * 0.5) * WOLF.speed * 0.5 * dt;
      } else if (d > WOLF.biteRange) {
        const ang = Math.atan2(player.y - wolf.y, player.x - wolf.x);
        wolf.x += Math.cos(ang) * WOLF.speed * dt;
        wolf.y += Math.sin(ang) * WOLF.speed * dt;
      } else if (wolf.biteTimer <= 0 && player.invulnerable <= 0) {
        wolf.biteTimer = WOLF.biteCooldown;
        player.hp -= WOLF.damage;
        player.invulnerable = PLAYER.invulnerable;
        burst(player.x, player.y, '#ff6b5e', 8, 150);
        say(player.hp <= 30 ? '被影狼咬伤了！快吃点东西或靠近营火！' : '被影狼咬了一口！');
        events |= EVENT_BITE;
        if (player.hp <= 0) {
          player.hp = 0;
          state.over = true;
          return events | EVENT_OVER;
        }
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
