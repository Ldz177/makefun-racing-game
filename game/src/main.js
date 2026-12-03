// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between title, countdown, race, paused and finished screens.
//
// ?seed=N fixes the track decorations and rival pace. ?shot=start|race|battle|finish
// (with &seed=N) stages that scene instead of running the loop, paints it twice and
// sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, EVENT_FINISH, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, RESULTS_RESTART_BUTTON, TITLE_START_BUTTON } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
// Test handle: lets automated play-tests read race state (phase, laps, positions).
window.__world = world;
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
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const best = readBest();
  let painted = 0;
  function paint() {
    renderer.draw(world, { screen: scene.screen, bestMs: best, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = PHASE_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startRace();
    screen = PHASE_COUNTDOWN;
    announce('Race starting. 3, 2, 1, go.');
  }

  function finishRace() {
    screen = PHASE_FINISHED;
    audio.fanfare();
    if (world.player.finishMs > 0 && (best === 0 || world.player.finishMs < best)) {
      best = world.player.finishMs;
      saveBest(best);
    }
    const pos = world.playerPosition();
    announce(`Finished in position ${pos}. Total time ${world.player.finishMs} milliseconds.`);
  }

  function scaleClick(click) {
    const rect = canvas.getBoundingClientRect();
    const s = Math.min(rect.width / 1280, rect.height / 800);
    return { x: (click.x - (rect.width - 1280 * s) / 2) / s, y: (click.y - (rect.height - 800 * s) / 2) / s };
  }

  function inButton(click, button) {
    const p = scaleClick(click);
    return p.x >= button.x && p.x <= button.x + button.w && p.y >= button.y && p.y <= button.y + button.h;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== PHASE_TITLE) {
      startRace();
      return;
    }
    if (screen === PHASE_TITLE && (actions & ACTION_CONFIRM)) startRace();
    else if (screen === PHASE_FINISHED && (actions & ACTION_CONFIRM)) startRace();
    else if (actions & ACTION_PAUSE && screen === PHASE_RACE) {
      screen = 'paused';
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === 'paused') {
      screen = PHASE_RACE;
      announce('Racing.');
    } else if (actions & ACTION_CONFIRM && screen === 'paused') {
      screen = PHASE_RACE;
      announce('Racing.');
    }
    for (const click of input.takeClicks()) {
      audio.unlock();
      if (screen === PHASE_TITLE && inButton(click, TITLE_START_BUTTON)) startRace();
      else if (screen === PHASE_FINISHED && inButton(click, RESULTS_RESTART_BUTTON)) startRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === PHASE_COUNTDOWN || screen === PHASE_RACE) {
      while (accumulator >= STEP && (screen === PHASE_COUNTDOWN || screen === PHASE_RACE)) {
        const events = world.step(STEP, input, audio);
        if (screen === PHASE_COUNTDOWN && world.phase === PHASE_RACE) screen = PHASE_RACE;
        if (events & EVENT_FINISH) {
          finishRace();
          world.events = 0;
        }
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, { screen, bestMs: best, muted });
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === PHASE_RACE) {
      screen = 'paused';
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Grand Prix. Press Enter or click to start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
