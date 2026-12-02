// The race: countdown, laps, timing, positions, car-to-car bumps and the finish.
// The world owns no drawing; the renderer reads this state and paints it.
import { CAR, DRIVERS, LAPS, STEP, TRACK } from './config.js';
import { createCar, stepCar, aiControl } from './car.js';
import { createTrack } from './track.js';
import { createRandom } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export const EVENT_FINISH = 1;

export function createWorld(seed) {
  const random = createRandom(seed);
  const track = createTrack(random);
  const cars = [];
  const grid = [
    { row: 0, side: -1 }, { row: 0, side: 1 },
    { row: 1, side: -1 }, { row: 1, side: 1 },
  ];
  DRIVERS.forEach((driver, i) => {
    const slot = grid[i];
    const back = 14 + slot.row * 13;
    const lateral = slot.side * 9;
    const base = track.pointAt(0, -back);
    const x = base.x + -Math.sin(base.angle) * lateral;
    const y = base.y + Math.cos(base.angle) * lateral;
    const car = createCar(driver, x, y, base.angle);
    car.sample = (((Math.round(-back / track.ds) % track.count) + track.count) % track.count);
    car.progress = -back;
    // Rivals hold a line across the track and run at slightly different paces.
    car.aiOffset = driver.ai ? (i - 1.5) * 7 : 0;
    car.aiPace = driver.ai ? 0.97 + random.next() * 0.05 : 1;
    cars.push(car);
  });
  return {
    seed,
    track,
    cars,
    random,
    phase: PHASE_TITLE,
    countdown: 0,
    countdownBeep: 4,
    raceMs: 0,
    player: cars[0],
    skids: [],
    sparks: [],
    message: '',
    messageMs: 0,
    bestMs: 0,
    events: 0,

    reset() {
      const fresh = createWorld(this.seed);
      Object.assign(this, fresh);
    },

    startRace() {
      // Back to the grid: positions, progress and timing all start over.
      const grid = [
        { row: 0, side: -1 }, { row: 0, side: 1 },
        { row: 1, side: -1 }, { row: 1, side: 1 },
      ];
      this.cars.forEach((car, i) => {
        const slot = grid[i];
        const back = 14 + slot.row * 13;
        const lateral = slot.side * 9;
        const base = this.track.pointAt(0, -back);
        car.x = base.x + -Math.sin(base.angle) * lateral;
        car.y = base.y + Math.cos(base.angle) * lateral;
        car.angle = base.angle;
        car.sample = (((Math.round(-back / this.track.ds) % this.track.count) + this.track.count) % this.track.count);
        car.progress = -back;
        car.speed = 0;
        car.steer = 0;
        car.offTrack = false;
        car.drifting = false;
        car.scrape = 0;
        car.lapTimes = [];
        car.bestMs = 0;
        car.lap = 1;
        car.finished = false;
        car.finishMs = 0;
        car.lapStart = 0;
      });
      this.phase = PHASE_COUNTDOWN;
      this.countdown = 3.6;
      this.countdownBeep = 4;
      this.raceMs = 0;
      this.skids = [];
      this.sparks = [];
      this.events = 0;
      this.showMessage('GET READY', 1200);
    },

    showMessage(text, ms) {
      this.message = text;
      this.messageMs = ms;
    },

    /** Positions by progress (finished cars first, by their finish time). */
    positions() {
      return [...this.cars].sort((a, b) => {
        if (a.finished && b.finished) return a.finishMs - b.finishMs;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
      });
    },

    playerPosition() {
      return this.positions().indexOf(this.player) + 1;
    },

    step(dt, input, audio) {
      if (this.messageMs > 0) this.messageMs -= dt * 1000;
      if (this.phase === PHASE_TITLE) {
        // The title screen idles the cars on the grid behind the menu.
        return 0;
      }
      if (this.phase === PHASE_COUNTDOWN) {
        this.countdown -= dt;
        const whole = Math.ceil(this.countdown);
        if (whole !== this.countdownBeep && whole > 0) {
          this.countdownBeep = whole;
          if (audio) audio.beep(440, 0.12);
        }
        if (this.countdown <= 0) {
          this.phase = PHASE_RACE;
          this.raceMs = 0;
          if (audio) audio.beep(880, 0.3);
          this.showMessage('GO!', 900);
        }
        return 0;
      }
      if (this.phase === PHASE_FINISHED) return 0;

      this.raceMs += dt * 1000;
      const player = this.player;
      const control = {
        throttle: input.up ? 1 : 0,
        brake: input.down ? 1 : 0,
        steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
      };
      stepCar(player, control, this.track, dt);
      for (const car of this.cars) {
        if (car === player) continue;
        const ctl = aiControl(car, this.track, this.cars, dt);
        if (car.speed > car.aiTargetSpeed * (car.aiPace ?? 1)) ctl.throttle = 0;
        stepCar(car, ctl, this.track, dt);
      }
      this.bumpCars();
      this.updateLaps();
      this.updateSkids(dt);

      if (audio) {
        audio.engine(player.speed, player.offTrack);
        if (player.drifting) audio.skid(0.5);
        else audio.skid(0);
        if (player.scrape > 0.6) audio.scrape();
      }
      return this.events;
    },

    /** Push overlapping cars apart and trade a little speed, so rivals can be leaned on. */
    bumpCars() {
      const min = CAR.length * 0.72;
      for (let i = 0; i < this.cars.length; i += 1) {
        for (let j = i + 1; j < this.cars.length; j += 1) {
          const a = this.cars[i];
          const b = this.cars[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.01 && dist < min) {
            const push = (min - dist) / 2;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
            const avg = (a.speed + b.speed) / 2;
            a.speed = avg * 0.96;
            b.speed = avg * 0.96;
            if (a === this.player || b === this.player) {
              this.player.scrape = Math.max(this.player.scrape, 0.5);
              const sx = (a.x + b.x) / 2;
              const sy = (a.y + b.y) / 2;
              this.sparks.push({ x: sx, y: sy, life: 0.4 });
            }
          }
        }
      }
    },

    updateLaps() {
      for (const car of this.cars) {
        if (car.finished) continue;
        const lap = Math.floor(car.progress / this.track.length) + 1;
        if (lap > car.lap) {
          const now = this.raceMs;
          const lapMs = now - car.lapStart;
          car.lapTimes.push(lapMs);
          if (!car.bestMs || lapMs < car.bestMs) car.bestMs = lapMs;
          car.lapStart = now;
          car.lap = lap;
          if (car === this.player) {
            if (lap === LAPS) this.showMessage('FINAL LAP', 1600);
            else this.showMessage(`LAP ${lap}`, 1200);
          }
          if (lap > LAPS) {
            car.finished = true;
            car.finishMs = now;
            if (car === this.player) {
              this.phase = PHASE_FINISHED;
              this.events |= EVENT_FINISH;
              this.showMessage('', 0);
            }
          }
        }
      }
    },

    updateSkids(dt) {
      for (const car of this.cars) {
        if (car.drifting && Math.abs(car.speed) > 10) {
          const back = 3.4;
          const nx = Math.cos(car.angle);
          const ny = Math.sin(car.angle);
          const px = -ny;
          const py = nx;
          this.skids.push({
            x1: car.x - nx * back + px * 1.7, y1: car.y - ny * back + py * 1.7,
            x2: car.x - nx * back - px * 1.7, y2: car.y - ny * back - py * 1.7,
            life: 1,
          });
        }
      }
      if (this.skids.length > 420) this.skids.splice(0, this.skids.length - 420);
      for (const s of this.skids) s.life -= dt * 0.12;
      this.skids = this.skids.filter((s) => s.life > 0);
      for (const s of this.sparks) s.life -= dt;
      this.sparks = this.sparks.filter((s) => s.life > 0);
    },

    /** How long the current lap has run, for the HUD. */
    lapClockMs(car) {
      return this.raceMs - car.lapStart;
    },
  };
}
