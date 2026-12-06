// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and mission over; the
// mission ends when all five planets are surveyed and the ship docks home.
//
// ?seed=N fixes the sector. ?shot=explore|scan|station|complete (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import { EVENT_COMPLETE, EVENT_COLLISION, EVENT_DERELICT, EVENT_DOCK, EVENT_FUEL_LOW, EVENT_PICKUP, EVENT_POD, EVENT_SURVEY, PHASE_COMPLETE, createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { FINISH_RESTART_BUTTON, TITLE_START_BUTTON, createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { ensureAudio, playBump, playComplete, playDiscovery, playDock, playFuelWarning, playScanTick, setEngine, toggleMute } from './audio.js';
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
const renderer = createRenderer(canvas, world);

// Debug handle for screenshot tooling: the live world, so a shot script can read the
// fuel, resources, mission and log of the frame it just took.
window.__starfall = {
  get state() {
    return world.state;
  },
  get screen() {
    return currentScreen;
  },
};

let currentScreen = SCREEN_TITLE;

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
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
  currentScreen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, currentScreen, scene.best);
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

  function syncScreen() {
    currentScreen = screen;
  }

  // Screen readers (and anyone watching the page's text) hear the screen changes and each survey.
  function announce(message) {
    status.textContent = message;
  }

  function startMission() {
    ensureAudio();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    syncScreen();
    announce('Starfall Survey. Survey 5 planets, then return to Haven Station.');
  }

  function finishMission() {
    screen = SCREEN_OVER;
    const mission = world.state.mission;
    if (mission.score > 0 && (best === 0 || mission.score > best)) {
      best = mission.score;
      saveBest(best);
    }
    syncScreen();
    announce(`Mission complete. Score ${mission.score}.`);
  }

  function inButton(click, button) {
    if (!click) return false;
    const scaleX = FIELD.width / click.width;
    const scaleY = FIELD.height / click.height;
    const x = click.x * scaleX;
    const y = click.y * scaleY;
    return x >= button.x && x <= button.x + button.width && y >= button.y && y <= button.y + button.height;
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (actions & ACTION_MUTE) toggleMute();
    if (screen === SCREEN_TITLE) {
      if ((actions & ACTION_CONFIRM) || inButton(click, TITLE_START_BUTTON)) startMission();
      return;
    }
    if (screen === SCREEN_OVER) {
      if ((actions & (ACTION_CONFIRM | ACTION_RESTART)) || inButton(click, FINISH_RESTART_BUTTON)) startMission();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      syncScreen();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      syncScreen();
      announce('Surveying.');
    }
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const drive = input.drive();
    const events = world.step(STEP, drive);
    const ship = world.state.ship;
    if (ship.scanTarget && ship.scanProgress > 0) playScanTick(STEP);
    if (events & EVENT_SURVEY) {
      playDiscovery();
      announce(`Surveyed. ${world.state.mission.surveyed} of 5 planets.`);
    }
    if (events & EVENT_DERELICT) {
      playDiscovery();
      announce('Derelict salvaged.');
    }
    if (events & EVENT_PICKUP) playDiscovery();
    if (events & EVENT_POD) {
      playDiscovery();
      announce('Escape pod rescued. Survivor aboard.');
    }
    if (events & EVENT_DOCK) playDock();
    if (events & EVENT_COLLISION) playBump();
    if (events & EVENT_FUEL_LOW) playFuelWarning();
    if (events & EVENT_COMPLETE) {
      playComplete();
      finishMission();
    }
    setEngine(ship.thrusting, ship.speed / 520);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running mission rather than letting it run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      syncScreen();
      announce('Paused.');
    }
  });

  announce('Starfall Survey. Press Space or click Launch Mission.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
