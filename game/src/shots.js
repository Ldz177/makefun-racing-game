// Screenshot scenes behind ?shot=start|race|battle|finish. Each one plays the real
// rules forward from a fresh world for a fixed time, steered by the same autopilot
// the rivals use (the player included), so every frame is what a real race looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { aiControl, stepCar } from './car.js';
import { PHASE_FINISHED, PHASE_RACE } from './world.js';

const SAMPLE = STEP;

/** Drive the player with the AI for `seconds`, rivals too, counting laps as usual. */
function autopilot(world, seconds, audio) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    world.raceMs += SAMPLE * 1000;
    // Centre banners (LAP 2, FINAL LAP) fade on the same clock as in a real race;
    // without this they would sit on the staged frame forever.
    if (world.messageMs > 0) world.messageMs -= SAMPLE * 1000;
    const player = world.player;
    const ctl = aiControl(player, world.track, world.cars, SAMPLE);
    stepCar(player, ctl, world.track, SAMPLE);
    for (const car of world.cars) {
      if (car === player) continue;
      const ctl = aiControl(car, world.track, world.cars, SAMPLE);
      // Same pace cap as a real race: rivals lift off past their target speed.
      if (car.speed > car.aiTargetSpeed * (car.aiPace ?? 1)) ctl.throttle = 0;
      stepCar(car, ctl, world.track, SAMPLE);
    }
    world.bumpCars();
    world.updateLaps();
    world.updateSkids(SAMPLE);
    if (world.phase === PHASE_FINISHED) break;
  }
}

/**
 * Stage `world` to the named scene and return the screen to draw over it.
 * start: the title over the cars on the grid. race: lap 2 on the main straight,
 * close to the finish line. battle: lap 2, the pack bunched through the hairpin.
 * finish: the results screen after the player takes the flag.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'race') {
    world.phase = PHASE_RACE;
    world.raceMs = 0;
    autopilot(world, 60);
    return { screen: PHASE_RACE };
  }
  if (name === 'battle') {
    world.phase = PHASE_RACE;
    world.raceMs = 0;
    // Bunch the rivals onto the player's tail before the hairpin: move each one to
    // a point on the centreline just behind the player, then let them race on.
    autopilot(world, 62);
    world.cars.forEach((car, i) => {
      if (car === world.player) return;
      const back = 16 + i * 7;
      const spot = world.track.pointAt(world.player.sample, -back);
      car.x = spot.x + -Math.sin(spot.angle) * (i % 2 === 0 ? -6 : 6);
      car.y = spot.y + Math.cos(spot.angle) * (i % 2 === 0 ? -6 : 6);
      car.angle = spot.angle;
      const near = world.track.nearest(car.x, car.y, world.player.sample);
      car.sample = near.index;
      car.progress = world.player.progress - back;
      car.speed = Math.max(20, world.player.speed - 2);
    });
    autopilot(world, 3);
    return { screen: PHASE_RACE };
  }
  if (name === 'finish') {
    world.phase = PHASE_RACE;
    world.raceMs = 0;
    autopilot(world, 400);
    if (world.phase !== PHASE_FINISHED) {
      // A slow autopilot lap still counts: force the flag so the scene is the results.
      world.player.progress = world.track.length * 3 + 1;
      world.updateLaps();
    }
    return { screen: PHASE_FINISHED };
  }
  return { screen: 'title' };
}
