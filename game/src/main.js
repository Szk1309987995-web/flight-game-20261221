// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. Screens: title, play, paused, crashed, ditched, landed
// (between legs) and victory. ?seed=N fixes the sky. ?shot=title|flight|landing|
// victory (with &seed=N) stages that scene instead of running the loop, paints
// it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRASH, EVENT_DITCH, EVENT_LANDED, EVENT_RING, EVENT_VICTORY } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_CRASHED, SCREEN_DITCHED, SCREEN_LANDED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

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

/** Flight score plus the time bonus the victory screen shows. */
function totalScore() {
  const timeBonus = Math.max(0, Math.round(600 - world.state.elapsed * 2));
  return world.state.score + timeBonus;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

window.__game = { state: world.state, world, get screen() { return 'shot'; } };

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let landedAt = 0;

  window.__game = {
    state: world.state,
    world,
    get screen() {
      return screen;
    },
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.click();
    announce('Flying. Follow the gold rings to the next island.');
  }

  function finishGame() {
    if (totalScore() > best) {
      best = totalScore();
      saveBest(best);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) startGame();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_LANDED) {
      screen = SCREEN_PLAY;
      audio.click();
      announce(`Leg ${world.state.leg + 1}: take off and follow the rings.`);
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, input, true);
      return;
    }
    const events = world.step(STEP, input, false);
    audio.engine(world.state.plane.throttle, !world.state.plane.onGround);
    if (events & EVENT_RING) {
      audio.ring();
      announce(`Ring! Score ${world.state.score}.`);
    }
    if (events & EVENT_LANDED) {
      audio.land();
      if (world.state.screen === 'victory') {
        screen = SCREEN_VICTORY;
        finishGame();
        announce(`All mail delivered! Total ${totalScore()}.`);
      } else {
        screen = SCREEN_LANDED;
        landedAt = performance.now();
      }
    }
    if (events & EVENT_CRASH) {
      audio.crash();
      screen = SCREEN_CRASHED;
      finishGame();
      announce(`Crashed. ${world.state.crashReason}`);
    }
    if (events & EVENT_DITCH) {
      audio.crash();
      screen = SCREEN_DITCHED;
      finishGame();
      announce('Ditched in the lagoon.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_LANDED && now - landedAt > 3000) {
      screen = SCREEN_PLAY;
      announce(`Leg ${world.state.leg + 1}: take off and follow the rings.`);
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Island Hop. Press Enter or click to fly.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
