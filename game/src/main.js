// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between five screens: title, play, paused, game over and victory.
//
// ?seed=N fixes the world. ?shot=start|day|night|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BITE, EVENT_CRAFT, EVENT_DAY, EVENT_EAT, EVENT_GATHER,
  EVENT_OVER, EVENT_WIN, EVENT_WOLF_DOWN,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  /** The mouse position in world coordinates, through the camera that follows the player. */
  function mouseWorld() {
    const rect = canvas.getBoundingClientRect();
    const mouse = input.mouse();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const ox = (rect.width - VIEW.width * scale) / 2;
    const oy = (rect.height - VIEW.height * scale) / 2;
    const player = world.state.player;
    const camX = Math.min(Math.max(player.x - VIEW.width / 2, 0), WORLD.width - VIEW.width);
    const camY = Math.min(Math.max(player.y - VIEW.height / 2, 0), WORLD.height - VIEW.height);
    return {
      x: camX + (mouse.x - rect.left - ox) / scale,
      y: camY + (mouse.y - rect.top - oy) / scale,
    };
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('开始生存。白天采集，夜晚小心影狼。');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`胜利！熬过了五天。分数 ${world.state.score}。最佳 ${best}。`);
    } else {
      audio.over();
      announce(`游戏结束。活到了第 ${world.state.day} 天。分数 ${world.state.score}。最佳 ${best}。`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('已暂停。');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('继续生存。');
    }
  }

  function react(events) {
    if (events & EVENT_GATHER) { audio.chop(); audio.pickup(); }
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_BITE) { audio.hurt(); announce('被影狼咬了！'); }
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_DAY) audio.dawn();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0 }, true);
      return;
    }
    const move = input.move();
    const aim = mouseWorld();
    const events = world.step(STEP, {
      mx: move.mx,
      my: move.my,
      aimX: aim.x,
      aimY: aim.y,
      attack: input.attackHeld(),
      eat: input.takeEat(),
      craft: input.takeCraft(),
    }, false);
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting wolves bite unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('已暂停。');
    }
  });

  announce('EMBERFALL 荒野余烬。按空格或点击开始。');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
