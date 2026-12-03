// The screenshot scenes behind ?shot=start|play|chase|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the autopilot, so the
// frame is what a real race looks like and the same seed always gives the same frame.
import { PHASE_FINISHED, PHASE_RACING } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { STEP } from './config.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 16;
const CHASE_SECONDS = 20;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** Drive the player with the world's autopilot until the race ends or the cap is hit. */
function runAutopilot(world, seconds, skill) {
  const player = world.playerCar();
  const limit = Math.floor(seconds / STEP);
  for (let index = 0; index < limit; index += 1) {
    world.step(STEP, world.autopilot(player, skill), false);
    if (world.state.phase === PHASE_FINISHED) break;
  }
}

/**
 * Set `world` to the named scene (start, play, chase or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'chase' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { steer: 0, throttle: 0, brake: 0, nitro: false }, true);
    return { screen: SCREEN_TITLE, best: 2450 };
  }
  world.startRace();
  // Skip the countdown lights: the shot is the race itself.
  world.state.phase = PHASE_RACING;
  world.state.raceTime = 0;
  for (const car of world.state.cars) car.lapStart = 0;
  if (name === 'end') {
    // A good but not perfect driver: finishes mid-pack, like a real player.
    runAutopilot(world, END_LIMIT_SECONDS, 0.95);
    return { screen: world.state.phase === PHASE_FINISHED ? SCREEN_OVER : SCREEN_PLAY, best: 2450 };
  }
  if (name === 'chase') {
    runAutopilot(world, CHASE_SECONDS, 0.97);
    return { screen: SCREEN_PLAY, best: 2450 };
  }
  runAutopilot(world, PLAY_SECONDS, 0.97);
  return { screen: SCREEN_PLAY, best: 2450 };
}
