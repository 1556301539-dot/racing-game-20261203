// The race itself, with no drawing and no browser in it: the cars, their physics, the AI
// rivals, laps, positions, nitro, collisions and score. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react (sound, announcements) without
// the world knowing about screens or speakers. Nothing here allocates after createWorld
// returns, and every random choice comes from the seeded source, so a fixed seed replays.
import { CAR, FIELD, LAPS, NITRO_PADS, PLAYER_NAME, PLAYER_NUMBER, RIVALS } from './config.js';
import { TRACK, indexDelta, nearestSample, sampleAt } from './track.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_LAP = 4;
export const EVENT_OVERTAKE = 8;
export const EVENT_FINISH = 16;
export const EVENT_GO = 32;
export const EVENT_COUNTDOWN = 64;

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const COUNTDOWN_SECONDS = 3.6;
const MAX_SKID = 420;
const MAX_PARTICLES = 160;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function createWorld(random) {
  const cars = [];
  for (let i = 0; i < RIVALS.length + 1; i += 1) {
    const rival = RIVALS[i];
    cars.push({
      isPlayer: i === RIVALS.length,
      name: i === RIVALS.length ? PLAYER_NAME : rival.name,
      number: i === RIVALS.length ? PLAYER_NUMBER : rival.number,
      color: i === RIVALS.length ? '#ff8c1a' : rival.color,
      skill: i === RIVALS.length ? 1 : rival.skill,
      x: 0, y: 0, angle: 0, speed: 0,
      lateral: 0, progressIndex: 0, unwrapped: 0, lap: 1,
      offTrack: false, nitro: 60, boosting: false, drifting: false,
      finished: false, finishTime: 0, lapTimes: [], bestLap: 0,
      lapStart: 0, rank: i + 1, padCooldown: 0, hitCooldown: 0,
      steerTarget: 0,
    });
  }
  const skidMarks = [];
  const particles = [];
  // Last contact time per car pair, so one bump is one bump and not sixty a second.
  const lastHit = new Float64Array(64).fill(-10);
  const state = {
    cars, skidMarks, particles,
    phase: PHASE_TITLE,
    countdown: 0,
    elapsed: 0,
    raceTime: 0,
    score: 0,
    playerRank: 8,
    playerLap: 1,
    bestLap: 0,
    lastLapTime: 0,
    message: '',
    goFlash: 0,
  };

  function gridSpot(slot) {
    // Two columns behind the line, the player last (slot 7) so the race is a chase.
    // Spots follow the spine backwards, so the back rows sit on the road where it curves.
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const back = 56 + row * 60;
    const s = sampleAt(-back);
    const across = col === 0 ? -26 : 26;
    return {
      x: s.x + s.nx * across,
      y: s.y + s.ny * across,
      angle: s.angle,
    };
  }

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      // Player starts last; rivals fill the grid ahead in skill order.
      const slot = car.isPlayer ? 7 : i;
      const spot = gridSpot(slot);
      car.x = spot.x;
      car.y = spot.y;
      car.angle = spot.angle;
      car.speed = 0;
      car.lateral = car.isPlayer ? 0 : random.range(-30, 30);
      // The grid spot sits behind the line: its nearest sample is a few dozen samples
      // before sample 0, so unwrapped starts negative and the first crossing of the
      // line is lap one, not lap two.
      const near = nearestSample(spot.x, spot.y, -1);
      car.progressIndex = near.index;
      car.unwrapped = indexDelta(0, near.index);
      car.lap = 1;
      car.offTrack = false;
      car.nitro = 60;
      car.boosting = false;
      car.drifting = false;
      car.finished = false;
      car.finishTime = 0;
      car.lapTimes = [];
      car.bestLap = 0;
      car.lapStart = 0;
      car.rank = slot + 1;
      car.padCooldown = 0;
      car.hitCooldown = 0;
    }
    skidMarks.length = 0;
    particles.length = 0;
    state.phase = PHASE_TITLE;
    state.countdown = 0;
    state.elapsed = 0;
    state.raceTime = 0;
    state.score = 0;
    state.playerRank = 8;
    state.playerLap = 1;
    state.bestLap = 0;
    state.lastLapTime = 0;
    state.message = '';
    state.goFlash = 0;
  }

  function startRace() {
    reset();
    state.phase = PHASE_COUNTDOWN;
    state.countdown = COUNTDOWN_SECONDS;
  }

  function playerCar() {
    return cars[cars.length - 1];
  }

  function raceProgress(car) {
    return (car.lap - 1) * TRACK.count + car.unwrapped;
  }

  function updateRanks() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return raceProgress(b) - raceProgress(a);
    });
    for (let i = 0; i < order.length; i += 1) order[i].rank = i + 1;
    state.playerRank = playerCar().rank;
  }

  function addSkid(car) {
    const rear = { x: car.x - Math.cos(car.angle) * 14, y: car.y - Math.sin(car.angle) * 14 };
    const nx = Math.cos(car.angle + Math.PI / 2);
    const ny = Math.sin(car.angle + Math.PI / 2);
    for (const side of [-8, 8]) {
      skidMarks.push({ x: rear.x + nx * side, y: rear.y + ny * side, life: 1 });
      if (skidMarks.length > MAX_SKID) skidMarks.shift();
    }
  }

  function addDust(car) {
    if (particles.length >= MAX_PARTICLES) return;
    particles.push({
      x: car.x + random.range(-12, 12), y: car.y + random.range(-12, 12),
      vx: random.range(-24, 24), vy: random.range(-24, 24),
      life: 0.7, max: 0.7, size: random.range(4, 9), dust: true,
    });
  }

  function addSparks(car) {
    if (particles.length >= MAX_PARTICLES) return;
    particles.push({
      x: car.x + random.range(-10, 10), y: car.y + random.range(-10, 10),
      vx: random.range(-90, 90), vy: random.range(-90, 90),
      life: 0.3, max: 0.3, size: random.range(2, 4), dust: false,
    });
  }

  /** The slowest corner speed on the road just ahead: what the car must be under. */
  function targetSpeed(car, skill) {
    let target = CAR.maxSpeed;
    for (let k = 0; k < 40; k += 1) {
      const s = TRACK.samples[(car.progressIndex + k) % TRACK.count].cornerSpeed;
      if (s < target) target = s;
    }
    return target * skill;
  }

  /** Where across the road to aim: the car's own lane, or the other side when a slower car
   * sits close ahead, so the driver goes around instead of queuing behind it. */
  function dodgeLateral(car) {
    for (const other of cars) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const forward = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
      const side = -dx * Math.sin(car.angle) + dy * Math.cos(car.angle);
      if (forward > 0 && forward < 64 && Math.abs(side) < 26 && other.speed <= car.speed + 10) {
        return side > 0 ? -34 : 34;
      }
    }
    return car.lateral;
  }

  /** The AI: chase a point ahead on the spine, brake for sharp bends, dodge the car ahead. */
  function aiDrive(car, dt) {
    const ahead = sampleAt(((car.unwrapped + 26 + car.speed * 0.09) / TRACK.count) * TRACK.length);
    const lateral = dodgeLateral(car);
    const tx = ahead.x + ahead.nx * lateral;
    const ty = ahead.y + ahead.ny * lateral;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const turn = clamp(angleDiff(want, car.angle) * 2.4, -1, 1);
    let throttle = 1;
    let brake = 0;
    if (car.speed > targetSpeed(car, car.skill)) {
      throttle = 0;
      brake = 1;
    }
    return { steer: turn, throttle, brake, nitro: false };
  }

  /** The autopilot used for staged screenshots: a careful driver that finishes the race. */
  function autopilot(car, skill) {
    const ahead = sampleAt(((car.unwrapped + 30 + car.speed * 0.1) / TRACK.count) * TRACK.length);
    const lateral = dodgeLateral(car);
    const tx = ahead.x + ahead.nx * lateral;
    const ty = ahead.y + ahead.ny * lateral;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const turn = clamp(angleDiff(want, car.angle) * 2.6, -1, 1);
    const target = targetSpeed(car, skill);
    let throttle = 1;
    let brake = 0;
    if (car.speed > target) {
      throttle = 0;
      brake = 1;
    }
    const nitro = car.nitro > 55 && target >= CAR.maxSpeed * 0.98 && car.speed > 380;
    return { steer: turn, throttle, brake, nitro };
  }

  function driveCar(car, drive, dt) {
    const max = car.offTrack ? CAR.offRoadMax : CAR.maxSpeed * (car.boosting ? CAR.nitroBoost : 1);
    if (drive.throttle > 0) car.speed += CAR.accel * drive.throttle * dt * (car.skill || 1);
    if (drive.brake > 0) car.speed -= CAR.brake * drive.brake * dt;
    // Drag and the road's grip: off the road the car bogs down.
    car.speed -= car.speed * (car.offTrack ? 0.9 : 0.22) * dt;
    if (car.speed < 0) car.speed = Math.max(car.speed, -90);
    // Bleed down to the cap instead of snapping to it: leaving the road feels like
    // scrubbing speed, not hitting a wall.
    if (car.speed > max) {
      const bleed = car.offTrack ? 620 : 900;
      car.speed = Math.max(max, car.speed - bleed * dt);
    }
    const steerAuthority = clamp(Math.abs(car.speed) / 240, 0, 1) * (car.speed < 0 ? -1 : 1);
    car.angle += drive.steer * CAR.steerRate * steerAuthority * dt;
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    car.x = clamp(car.x, 10, FIELD.width - 10);
    car.y = clamp(car.y, 10, FIELD.height - 10);
    car.drifting = Math.abs(drive.steer) > 0.72 && Math.abs(car.speed) > 300 && !car.offTrack;
    if (car.drifting) addSkid(car);
    if (car.offTrack && Math.abs(car.speed) > 60) addDust(car);
    // Nitro: hold to boost while the meter lasts.
    car.boosting = drive.nitro && car.nitro > 0 && car.speed > 120;
    if (car.boosting) car.nitro = Math.max(0, car.nitro - CAR.nitroDrain * dt);
    else car.nitro = Math.min(100, car.nitro + 1.5 * dt);
  }

  function collideCars() {
    let events = 0;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d === 0 || d >= min) continue;
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        // Only an approaching bump costs speed, and only once per pair per moment:
        // cars rubbing side by side just slide apart.
        const avx = Math.cos(a.angle) * a.speed;
        const avy = Math.sin(a.angle) * a.speed;
        const bvx = Math.cos(b.angle) * b.speed;
        const bvy = Math.sin(b.angle) * b.speed;
        const approaching = (bvx - avx) * nx + (bvy - avy) * ny;
        const key = i * cars.length + j;
        if (approaching < 0 && state.elapsed - lastHit[key] > 0.3) {
          lastHit[key] = state.elapsed;
          if (a.speed > b.speed) a.speed *= 0.88;
          else b.speed *= 0.88;
          if (a.isPlayer || b.isPlayer) {
            addSparks(a.isPlayer ? a : b);
            events |= EVENT_HIT;
          }
        }
      }
    }
    return events;
  }

  function trackCar(car, dt) {
    const near = nearestSample(car.x, car.y, car.progressIndex);
    const delta = indexDelta(car.progressIndex, near.index);
    car.progressIndex = near.index;
    car.unwrapped += delta;
    car.offTrack = near.dist > TRACK.halfWidth - 8;
    // Nitro pads: refill once per pass.
    if (car.padCooldown > 0) car.padCooldown -= dt;
    for (const f of NITRO_PADS) {
      const padIndex = Math.floor(f * TRACK.count);
      if (Math.abs(indexDelta(car.progressIndex, padIndex)) < 4 && car.padCooldown <= 0) {
        car.nitro = Math.min(100, car.nitro + CAR.nitroPadGain);
        car.padCooldown = 2;
        if (car.isPlayer) return EVENT_PICKUP;
      }
    }
    return 0;
  }

  function checkLap(car) {
    // A lap completes when the unwrapped progress passes a whole lap.
    const lap = Math.floor(car.unwrapped / TRACK.count) + 1;
    if (lap <= car.lap) return 0;
    const lapTime = state.raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap = lap;
    car.lapStart = state.raceTime;
    if (car.isPlayer) {
      state.lastLapTime = lapTime;
      if (state.bestLap === 0 || lapTime < state.bestLap) state.bestLap = lapTime;
      state.playerLap = Math.min(lap, LAPS);
      state.score += 200;
    }
    if (lap > LAPS) {
      car.finished = true;
      car.finishTime = state.raceTime;
      car.justFinished = true;
      if (car.isPlayer) return EVENT_FINISH;
      return 0;
    }
    return EVENT_LAP;
  }

  /**
   * One fixed step. `drive` steers the player ({steer, throttle, brake, nitro}); with
   * `harmless` set (the title screen's backdrop) nothing scores and nobody finishes.
   */
  function step(dt, drive, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.goFlash > 0) state.goFlash -= dt;
    for (const mark of skidMarks) mark.life -= dt * 0.14;
    for (let i = skidMarks.length - 1; i >= 0; i -= 1) if (skidMarks[i].life <= 0) skidMarks.splice(i, 1);
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (const car of cars) {
      if (car.hitCooldown > 0) car.hitCooldown -= dt;
    }

    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACING;
        state.raceTime = 0;
        for (const car of cars) car.lapStart = 0;
        state.goFlash = 1;
        events |= EVENT_GO;
      }
      return events;
    }
    if (state.phase !== PHASE_RACING) return events;

    state.raceTime += dt;
    const beforeRank = playerCar().rank;
    const player = playerCar();
    driveCar(player, harmless ? { steer: 0, throttle: 0, brake: 0, nitro: false } : drive, dt);
    for (const car of cars) {
      if (car.isPlayer) continue;
      if (car.finished) {
        // A finished rival keeps circulating slowly on the autopilot, out of the way.
        driveCar(car, autopilot(car, 0.7), dt);
        continue;
      }
      driveCar(car, aiDrive(car, dt), dt);
    }
    events |= collideCars();
    for (const car of cars) {
      if (car.finished) continue;
      events |= trackCar(car, dt);
      events |= checkLap(car);
    }
    updateRanks();
    if (player.justFinished) {
      // Rank is fresh now that every car has been ordered.
      state.score += (RIVALS.length + 2 - player.rank) * 500;
      player.justFinished = false;
    }
    if (player.rank < beforeRank) {
      state.score += 50;
      events |= EVENT_OVERTAKE;
    }
    if (player.finished) {
      state.phase = PHASE_FINISHED;
      events |= EVENT_FINISH;
    }
    return events;
  }

  reset();
  return { state, reset, startRace, step, autopilot, playerCar, raceProgress: () => raceProgress(playerCar()) };
}
