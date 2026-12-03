// One car: arcade physics (throttle, brake, steering that bites with speed, drift when
// the wheel is turned hard) plus the AI that steers rivals around the racing line.
import { CAR, TRACK } from './config.js';

export function createCar(driver, x, y, angle) {
  return {
    driver,
    x,
    y,
    angle,
    speed: 0,
    steer: 0,
    // Race progress, in metres along the track from the start line, accumulated lap
    // after lap; the lap count and the finishing order both read from this.
    progress: 0,
    sample: 0,
    offTrack: false,
    drifting: false,
    scrape: 0,
    lapStart: 0,
    lap: 1,
    finished: false,
    finishMs: 0,
    lapTimes: [],
    bestMs: 0,
    // AI state.
    aiOffset: 0,
    aiTargetSpeed: 0,
  };
}

/** Advance one car a fixed step. `control` is { throttle 0..1, brake 0..1, steer -1..1 }. */
export function stepCar(car, control, track, dt) {
  const wasOff = car.offTrack;
  const px = car.x;
  const py = car.y;
  const near = track.nearest(car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.dist > TRACK.halfWidth;
  if (car.offTrack && !wasOff) car.scrape = Math.max(car.scrape, 0.4);

  const forward = car.speed >= 0 ? 1 : -1;
  const speedAbs = Math.abs(car.speed);
  const gripFactor = car.offTrack ? 0.45 : 1;

  // Steering: full lock only at low speed, easing off as the car goes faster.
  const steerAuthority = 1 / (1 + speedAbs * 0.045);
  const targetSteer = control.steer * steerAuthority;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 9);
  const turn = car.steer * CAR.steerRate * gripFactor * Math.min(1, speedAbs / 8);
  car.angle += turn * dt * forward;

  // Longitudinal: throttle, brake, drag, and a hard cap on the grass.
  if (control.throttle > 0) car.speed += CAR.accel * control.throttle * dt;
  if (control.brake > 0) {
    car.speed -= (car.speed > 0.5 ? CAR.brake : CAR.reverseAccel) * control.brake * dt;
  }
  car.speed -= car.speed * CAR.drag * 0.12 * dt;
  if (car.offTrack) {
    car.speed -= car.speed * CAR.offTrackDrag * dt;
    if (car.speed > CAR.offTrackMax) car.speed = CAR.offTrackMax;
  }
  if (car.speed > CAR.maxSpeed) car.speed = CAR.maxSpeed;
  if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
  if (Math.abs(car.speed) < 0.05 && control.throttle === 0 && control.brake === 0) car.speed = 0;

  // Drift: turning hard at speed slides the car sideways and leaves marks.
  const lateral = Math.abs(car.steer) * speedAbs;
  car.drifting = lateral > 26 && speedAbs > 18 && !car.offTrack;

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  let vx = nx * car.speed;
  let vy = ny * car.speed;
  if (car.drifting) {
    // Keep a little of the old sideways velocity so the tail steps out.
    vx += -ny * car.steer * speedAbs * 0.12;
    vy += nx * car.steer * speedAbs * 0.12;
  }
  car.x += vx * dt;
  car.y += vy * dt;

  // Soft wall: past the shoulder the car is pushed back onto the asphalt and loses speed.
  const after = track.nearest(car.x, car.y, car.sample);
  const limit = TRACK.halfWidth + 10;
  if (after.dist > limit) {
    const t = track.tangent[after.index];
    const px = track.points[after.index][0];
    const py = track.points[after.index][1];
    const ox = car.x - px;
    const oy = car.y - py;
    const along = ox * t[0] + oy * t[1];
    const side = ox * -t[1] + oy * t[0];
    const clamped = Math.sign(side) * limit;
    car.x = px + t[0] * along + -t[1] * clamped;
    car.y = py + t[1] * along + t[0] * clamped;
    car.speed *= 1 - CAR.wallBounce;
    car.scrape = 1;
  }
  // Progress counts only the metres actually travelled along the track: the
  // displacement this step projected onto the centreline tangent at the car's
  // new position. Cutting a corner chord across the infield moves sideways to
  // the track, so it banks almost no progress; reversing counts back. (The old
  // code counted nearest-sample jumps, which let a shortcut teleport laps ahead.)
  const t = track.tangent[after.index];
  car.progress += (car.x - px) * t[0] + (car.y - py) * t[1];
  car.sample = after.index;
  if (car.scrape > 0) car.scrape = Math.max(0, car.scrape - dt * 2.5);
  return near;
}

/**
 * What a rival does this step: aim at a point ahead on the racing line (its own
 * lateral offset), brake for the corner after it, and ease off when it is about to
 * run into the car in front. Returns a control like the player's.
 */
export function aiControl(car, track, cars, dt) {
  const lookAhead = 26 + Math.abs(car.speed) * 0.9;
  const ahead = track.pointAt(car.sample, lookAhead);
  // Slow for the sharpest bend in the next stretch, sooner when already fast.
  // The constant is the lateral acceleration the line can carry: the racing
  // line through a bend is far wider than the centreline's local kink, so the
  // raw centreline curvature would brake far too early.
  let worst = 0;
  for (let d = 10; d <= 110; d += 10) {
    worst = Math.max(worst, Math.abs(track.pointAt(car.sample, d).curve));
  }
  const cornerSpeed = worst > 0.0001 ? Math.min(CAR.maxSpeed, Math.sqrt(30 / worst)) : CAR.maxSpeed;
  const target = Math.min(cornerSpeed, CAR.maxSpeed * (0.98 + car.aiOffset * 0.015));
  car.aiTargetSpeed = target;

  const tx = ahead.x + -Math.sin(ahead.angle) * car.aiOffset;
  const ty = ahead.y + Math.cos(ahead.angle) * car.aiOffset;
  const dx = tx - car.x;
  const dy = ty - car.y;
  const want = Math.atan2(dy, dx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Do not rear-end the car ahead: lift off when closing in on it.
  let throttle = car.speed < target ? 1 : 0;
  let brake = car.speed > target + 2 ? 1 : 0;
  for (const other of cars) {
    if (other === car || other.finished) continue;
    const ox = other.x - car.x;
    const oy = other.y - car.y;
    const dist = Math.hypot(ox, oy);
    const aheadDot = ox * Math.cos(car.angle) + oy * Math.sin(car.angle);
    if (dist < 16 && aheadDot > 0 && car.speed > other.speed) {
      throttle = 0;
      brake = 0.4;
    }
  }
  return { throttle, brake, steer };
}
