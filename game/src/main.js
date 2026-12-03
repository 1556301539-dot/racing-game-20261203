// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the race. ?shot=start|play|chase|end (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COUNTDOWN, EVENT_FINISH, EVENT_GO, EVENT_HIT, EVENT_LAP, EVENT_OVERTAKE, EVENT_PICKUP, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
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
  let countdownBeep = 4;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.ensure();
    world.startRace();
    countdownBeep = 4;
    screen = SCREEN_PLAY;
    announce('Racing. Three laps, eight cars. Green pads refill nitro.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    audio.engineOff();
    audio.fanfare();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    const player = world.playerCar();
    announce(`Race over. You finished ${player.rank} of 8. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.ensure();
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_RESTART && screen === SCREEN_OVER) {
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const player = world.playerCar();
    if (world.state.phase === PHASE_COUNTDOWN) {
      const left = Math.ceil(world.state.countdown);
      if (left < countdownBeep && left > 0) {
        countdownBeep = left;
        audio.beep(false);
      }
    }
    const events = world.step(STEP, input.drive(player), false);
    if (events & EVENT_GO) {
      audio.beep(true);
      announce('Go!');
    }
    if (events & EVENT_HIT) {
      audio.thud();
      announce('Contact with a rival.');
    }
    if (events & EVENT_PICKUP) {
      audio.pickup();
      announce('Nitro refilled.');
    }
    if (events & EVENT_LAP) {
      audio.lap();
      announce(`Lap ${world.state.playerLap} of 3.`);
    }
    if (events & EVENT_OVERTAKE) {
      audio.overtake();
      announce(`Up to ${world.state.playerRank} of 8.`);
    }
    if (events & EVENT_FINISH && world.state.phase === PHASE_FINISHED) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen is a still grid; the world's clock still ticks for the neon.
      world.state.elapsed += STEP;
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = world.playerCar();
    if (screen === SCREEN_PLAY && world.state.phase === PHASE_RACING) {
      audio.engine(
        Math.abs(player.speed) / 470,
        player.boosting,
        player.drifting || player.offTrack,
      );
    } else if (screen !== SCREEN_PLAY) {
      audio.engineOff();
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting rivals race on unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      audio.engineOff();
      announce('Paused.');
    }
  });

  announce('Neon Velocity. Press Space or click to start. Three laps, eight cars.');
  // A handle for play-testing and screenshots: the live world, readable from the console.
  window.__game = world;
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
