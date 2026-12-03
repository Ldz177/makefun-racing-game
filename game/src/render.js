// The painter: a follow camera over the circuit, the cars with shadows and drift
// marks, and the HUD (lap, position, speed, lap times, minimap) plus the title,
// countdown, paused and results screens. Canvas 2D only, system fonts only.
import { CAR, COLORS, LAPS, TRACK, VIEW } from './config.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE } from './world.js';

export const TITLE_START_BUTTON = { x: 490, y: 560, w: 300, h: 64 };
export const RESULTS_RESTART_BUTTON = { x: 490, y: 640, w: 300, h: 64 };

export function formatMs(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(w / VIEW.width, h / VIEW.height);
  }
  resize();
  window.addEventListener('resize', resize);

  // ---- world painting -------------------------------------------------------
  function drawGrass(cam) {
    const { minX, minY, maxX, maxY } = cam.world;
    ctx.fillStyle = COLORS.grassA;
    ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    // Mown stripes across the whole field.
    ctx.fillStyle = COLORS.grassB;
    const stripe = 70;
    const start = Math.floor(minY / stripe) * stripe;
    for (let y = start; y < maxY; y += stripe * 2) {
      ctx.fillRect(minX, y, maxX - minX, stripe);
    }
  }

  function drawTrackPath(track, width, style) {
    ctx.beginPath();
    ctx.moveTo(track.points[0][0], track.points[0][1]);
    for (let i = 1; i < track.points.length; i += 1) ctx.lineTo(track.points[i][0], track.points[i][1]);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  function drawKerbs(track) {
    // Red/white kerb dashes hugging both edges, only where the road bends.
    ctx.lineWidth = 5;
    for (let side = -1; side <= 1; side += 2) {
      for (let i = 0; i < track.count; i += 2) {
        if (Math.abs(track.curvature[i]) < 0.0022) continue;
        const p = track.points[i];
        const t = track.tangent[i];
        const nx = -t[1] * side;
        const ny = t[0] * side;
        const x1 = p[0] + nx * (TRACK.halfWidth - 2);
        const y1 = p[1] + ny * (TRACK.halfWidth - 2);
        const p2 = track.points[(i + 1) % track.count];
        const x2 = p2[0] + nx * (TRACK.halfWidth - 2);
        const y2 = p2[1] + ny * (TRACK.halfWidth - 2);
        ctx.strokeStyle = (Math.floor(i / 6) % 2 === 0) ? COLORS.kerbRed : COLORS.kerbWhite;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
  }

  function drawStartLine(track) {
    const p = track.points[0];
    const t = track.tangent[0];
    const nx = -t[1];
    const ny = t[0];
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(t[1], t[0]));
    const w = TRACK.halfWidth * 2;
    const rows = 2;
    const cols = 10;
    const cw = w / cols;
    const ch = 7 / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.fillRect(-w / 2 + c * cw, -3.5 + r * ch, cw, ch);
      }
    }
    ctx.restore();
  }

  function drawDecor(world, cam) {
    const { track } = world;
    // Tyre stacks guard the outside of the tight corners.
    for (const tyre of track.tyres) {
      if (!cam.visible(tyre.x, tyre.y, 20)) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.ellipse(tyre.x + 2, tyre.y + 3, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.tire;
      ctx.beginPath();
      ctx.arc(tyre.x, tyre.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a3d42';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // Trees with a soft shadow and a lighter crown.
    for (const tree of track.trees) {
      if (!cam.visible(tree.x, tree.y, 24)) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.ellipse(tree.x + 3, tree.y + 4, tree.r, tree.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      // A few trees turn autumn-orange in the sunset light; the rest stay green.
      const tone = tree.tone ?? 0;
      ctx.fillStyle = tone > 0.82 ? '#7a4a22' : COLORS.treeDark;
      ctx.beginPath();
      ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tone > 0.82 ? '#b5762e' : COLORS.tree;
      ctx.beginPath();
      ctx.arc(tree.x - tree.r * 0.2, tree.y - tree.r * 0.2, tree.r * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grandstand beside the main straight, with a dotted crowd.
    const g = track.pointAt(0, 60);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = '#8a6d3b';
    ctx.fillRect(-46, -TRACK.halfWidth - 46, 92, 30);
    ctx.fillStyle = '#a8842f';
    ctx.fillRect(-46, -TRACK.halfWidth - 46, 92, 8);
    const crowd = ['#e74c3c', '#f1c40f', '#3498db', '#ecf0f1', '#2ecc71'];
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 12; c += 1) {
        ctx.fillStyle = crowd[(r * 12 + c) % crowd.length];
        ctx.beginPath();
        ctx.arc(-40 + c * 7.5, -TRACK.halfWidth - 34 + r * 9, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSkids(world) {
    ctx.strokeStyle = 'rgba(20, 20, 20, 0.4)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (const s of world.skids) {
      ctx.globalAlpha = Math.min(1, s.life) * 0.55;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    const { x, y, angle } = car;
    ctx.save();
    ctx.translate(x, y);
    // Soft shadow, offset down-right.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2.5, 3.5, CAR.length * 0.62, CAR.width * 0.62, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(angle);
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, CAR.length * 0.72, CAR.width * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body.
    ctx.fillStyle = car.driver.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 1.6);
    ctx.fill();
    // Centre stripe and nose.
    ctx.fillStyle = car.driver.accent;
    ctx.fillRect(-CAR.length / 2 + 1, -0.9, CAR.length - 2, 1.8);
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2, -CAR.width / 2 + 1);
    ctx.lineTo(CAR.length / 2 + 1.4, 0);
    ctx.lineTo(CAR.length / 2, CAR.width / 2 - 1);
    ctx.closePath();
    ctx.fill();
    // Cockpit and rear wing.
    ctx.fillStyle = '#20242a';
    roundRect(ctx, -1.4, -1.5, 3.4, 3, 1);
    ctx.fill();
    ctx.fillStyle = '#14171b';
    ctx.fillRect(-CAR.length / 2 - 0.6, -CAR.width / 2 - 0.4, 1.6, CAR.width + 0.8);
    // Headlights.
    ctx.fillStyle = '#fff8c9';
    ctx.fillRect(CAR.length / 2 - 0.4, -CAR.width / 2 + 0.6, 0.8, 0.9);
    ctx.fillRect(CAR.length / 2 - 0.4, CAR.width / 2 - 1.5, 0.8, 0.9);
    // Wheels.
    ctx.fillStyle = '#101214';
    const wy = CAR.width / 2 + 0.4;
    ctx.fillRect(-3.4, -wy - 0.9, 2.4, 1.8);
    ctx.fillRect(1.4, -wy - 0.9, 2.4, 1.8);
    ctx.fillRect(-3.4, wy - 0.9, 2.4, 1.8);
    ctx.fillRect(1.4, wy - 0.9, 2.4, 1.8);
    ctx.restore();
    // Scrape sparks.
    if (car.scrape > 0.25) {
      ctx.fillStyle = '#ffd23e';
      for (let i = 0; i < 3; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 7 * car.scrape;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawSparks(world) {
    ctx.fillStyle = '#ffcf3d';
    for (const s of world.sparks) {
      ctx.globalAlpha = Math.max(0, s.life) * 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- HUD ------------------------------------------------------------------
  function panel(x, y, w, h) {
    ctx.fillStyle = COLORS.hudPanel;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
  }

  function drawMinimap(world) {
    const { track } = world;
    const w = 216;
    const h = 150;
    const x = VIEW.width - w - 16;
    const y = 16;
    panel(x, y, w, h);
    const b = track.bounds;
    const sx = (w - 24) / (b.maxX - b.minX);
    const sy = (h - 24) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + 12 + ((w - 24) - (b.maxX - b.minX) * s) / 2;
    const oy = y + 12 + ((h - 24) - (b.maxY - b.minY) * s) / 2;
    const map = (px, py) => [ox + (px - b.minX) * s, oy + (py - b.minY) * s];
    ctx.beginPath();
    track.points.forEach((p, i) => {
      const [mx, my] = map(p[0], p[1]);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.strokeStyle = '#dfe6ec';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#3c4046';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Finish line tick.
    const [fx, fy] = map(track.start[0], track.start[1]);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(fx, fy, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Car dots, player ringed in white.
    for (const car of world.cars) {
      const [mx, my] = map(car.x, car.y);
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(mx, my, car === world.player ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
      if (car === world.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  function drawHud(world, view) {
    const player = world.player;
    // Top-left: lap, position, race clock.
    panel(16, 16, 240, 108);
    ctx.fillStyle = COLORS.hudText;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 30px system-ui, sans-serif';
    const lapShown = Math.min(player.lap, LAPS);
    ctx.fillText(`LAP ${lapShown}/${LAPS}`, 32, 54);
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(`P${world.playerPosition()}/4`, 190, 52);
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText(formatMs(world.raceMs), 32, 86);
    ctx.fillText(player.finished ? 'FINISHED' : 'SUNSET RIDGE', 32, 110);

    drawMinimap(world);

    // Bottom-left: lap times.
    panel(16, VIEW.height - 118, 250, 102);
    ctx.fillStyle = COLORS.hudDim;
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillText('LAP', 32, VIEW.height - 88);
    ctx.fillText('LAST', 32, VIEW.height - 60);
    ctx.fillText('BEST', 32, VIEW.height - 32);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '700 18px system-ui, sans-serif';
    const last = player.lapTimes[player.lapTimes.length - 1];
    ctx.fillText(formatMs(world.phase === PHASE_RACE ? world.lapClockMs(player) : 0), 110, VIEW.height - 88);
    ctx.fillText(formatMs(last), 110, VIEW.height - 60);
    ctx.fillStyle = COLORS.accent;
    ctx.fillText(formatMs(player.bestMs), 110, VIEW.height - 32);

    // Bottom-right: speedometer.
    const kmh = Math.round(Math.abs(player.speed) * 3.6);
    panel(VIEW.width - 216, VIEW.height - 118, 200, 102);
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.hudText;
    ctx.font = '700 46px system-ui, sans-serif';
    ctx.fillText(String(kmh), VIEW.width - 52, VIEW.height - 52);
    ctx.font = '500 16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText('km/h', VIEW.width - 32, VIEW.height - 30);
    // Speed bar.
    const barW = 168;
    const frac = Math.min(1, Math.abs(player.speed) / 58);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, VIEW.width - 200, VIEW.height - 26, barW, 8, 4);
    ctx.fill();
    ctx.fillStyle = frac > 0.85 ? '#ff5a3c' : COLORS.accent;
    if (frac > 0.01) {
      roundRect(ctx, VIEW.width - 200, VIEW.height - 26, barW * frac, 8, 4);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    if (player.offTrack && world.phase === PHASE_RACE) {
      ctx.fillStyle = '#ffb020';
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.fillText('OFF TRACK — SLOW DOWN', VIEW.width / 2 - 120, VIEW.height - 30);
    }

    // Centre messages.
    if (world.phase === PHASE_COUNTDOWN) {
      const n = Math.ceil(world.countdown);
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '800 120px system-ui, sans-serif';
      ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW.width / 2, VIEW.height / 2 - 40);
    }
    if (world.messageMs > 0 && world.message) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 44px system-ui, sans-serif';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12;
      ctx.fillText(world.message, VIEW.width / 2, 190);
      ctx.shadowBlur = 0;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD drive · P pause · R restart · M sound', VIEW.width / 2, VIEW.height - 8);
    if (view.muted) {
      ctx.textAlign = 'right';
      ctx.fillStyle = COLORS.hudDim;
      ctx.fillText('MUTED', VIEW.width - 16, 196);
    }
    ctx.textAlign = 'left';
  }

  // ---- screens ---------------------------------------------------------------
  function drawTitle(world, view) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb020';
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillText('S U N S E T   R I D G E', VIEW.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText('GRAND PRIX', VIEW.width / 2, 280);
    ctx.fillStyle = '#dfe6ec';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText('3 laps · 4 cars · beat the field around the ridge', VIEW.width / 2, 330);
    ctx.font = '500 19px system-ui, sans-serif';
    ctx.fillText('Drive with Arrow keys or WASD — brake early, drift the hairpin, mind the grass.', VIEW.width / 2, 366);
    ctx.fillText('P pauses · R restarts · M mutes · click the button or press Enter to race.', VIEW.width / 2, 396);
    if (view.bestMs > 0) {
      ctx.fillStyle = COLORS.accent;
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.fillText(`Best race: ${formatMs(view.bestMs)}`, VIEW.width / 2, 440);
    }
    const b = TITLE_START_BUTTON;
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText('START RACE', VIEW.width / 2, b.y + 42);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = '#dfe6ec';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText('P to resume · R to restart', VIEW.width / 2, VIEW.height / 2 + 36);
    ctx.textAlign = 'left';
  }

  function drawFinished(world, view) {
    ctx.fillStyle = 'rgba(8, 12, 18, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const player = world.player;
    const pos = world.playerPosition();
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd23e' : '#ffffff';
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `P${pos} — RACE OVER`, VIEW.width / 2, 150);
    ctx.fillStyle = '#dfe6ec';
    ctx.font = '500 22px system-ui, sans-serif';
    ctx.fillText(`Total ${formatMs(player.finishMs)}   ·   Best lap ${formatMs(player.bestMs)}`, VIEW.width / 2, 192);
    // Results table.
    const rows = world.positions();
    const tableY = 240;
    const tableX = VIEW.width / 2 - 250;
    panel(tableX, tableY - 44, 500, 56 + rows.length * 44);
    ctx.font = '700 20px system-ui, sans-serif';
    rows.forEach((car, i) => {
      const y = tableY + i * 44;
      ctx.textAlign = 'left';
      ctx.fillStyle = car === player ? '#ffb020' : '#ffffff';
      ctx.fillText(`P${i + 1}`, tableX + 24, y);
      ctx.fillStyle = car.driver.color;
      ctx.beginPath();
      ctx.arc(tableX + 92, y - 7, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = car === player ? '#ffb020' : '#ffffff';
      ctx.fillText(car.driver.name, tableX + 112, y);
      ctx.textAlign = 'right';
      ctx.fillText(
        car.finished ? formatMs(car.finishMs) : `LAP ${Math.min(car.lap, LAPS)}`,
        tableX + 476, y,
      );
    });
    ctx.textAlign = 'left';
    const b = RESULTS_RESTART_BUTTON;
    ctx.fillStyle = '#ff7a1a';
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.fillText('RACE AGAIN', VIEW.width / 2, b.y + 42);
    ctx.textAlign = 'left';
  }

  // ---- main draw ---------------------------------------------------------------
  function draw(world, view) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const player = world.player;
    const track = world.track;
    // Camera: follow the player on race screens, show the whole circuit on the title.
    let camScale;
    let camX;
    let camY;
    if (view.screen === PHASE_TITLE) {
      const b = track.bounds;
      camScale = Math.min(VIEW.width / (b.maxX - b.minX + 120), VIEW.height / (b.maxY - b.minY + 200));
      camX = (b.minX + b.maxX) / 2;
      camY = (b.minY + b.maxY) / 2 - 20;
    } else {
      // Closer than before so the cars read clearly, and the camera leans ahead
      // of the player along its velocity, so the road ahead is visible sooner.
      camScale = 2.0;
      let lx = Math.cos(player.angle) * player.speed * 0.35;
      let ly = Math.sin(player.angle) * player.speed * 0.35;
      const ll = Math.hypot(lx, ly);
      if (ll > 22) { lx *= 22 / ll; ly *= 22 / ll; }
      camX = player.x + lx;
      camY = player.y + ly;
    }
    const ox = VIEW.width / 2 - camX * camScale;
    const oy = VIEW.height / 2 - camY * camScale;
    const cam = {
      world: {
        minX: -ox / camScale - 40,
        minY: -oy / camScale - 40,
        maxX: (VIEW.width - ox) / camScale + 40,
        maxY: (VIEW.height - oy) / camScale + 40,
      },
      visible(x, y, r) {
        return x > this.world.minX - r && x < this.world.maxX + r && y > this.world.minY - r && y < this.world.maxY + r;
      },
    };
    // World space, in view pixels scaled to the canvas.
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(camScale, camScale);
    drawGrass(cam);
    drawTrackPath(track, TRACK.halfWidth * 2 + 14, COLORS.runoff);
    drawTrackPath(track, TRACK.halfWidth * 2, COLORS.asphalt);
    drawTrackPath(track, TRACK.halfWidth * 2 - 3, COLORS.asphalt);
    drawKerbs(track);
    // Edge lines.
    ctx.lineWidth = 1.6;
    for (let side = -1; side <= 1; side += 2) {
      ctx.beginPath();
      track.points.forEach((p, i) => {
        const t = track.tangent[i];
        const x = p[0] + -t[1] * side * (TRACK.halfWidth - 4);
        const y = p[1] + t[0] * side * (TRACK.halfWidth - 4);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(232,232,232,0.75)';
      ctx.stroke();
    }
    drawStartLine(track);
    drawDecor(world, cam);
    drawSkids(world);
    // Cars, furthest first so the player draws on top in a pack.
    const ordered = [...world.cars].sort((a, b) => (a === player ? 1 : 0) - (b === player ? 1 : 0));
    for (const car of ordered) drawCar(car, car === player);
    drawSparks(world);
    ctx.restore();

    // Warm sunset vignette over the world (under the HUD, so the panels stay crisp).
    const vg = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, Math.min(VIEW.width, VIEW.height) * 0.42, VIEW.width / 2, VIEW.height / 2, Math.max(VIEW.width, VIEW.height) * 0.75);
    vg.addColorStop(0, 'rgba(255, 170, 60, 0)');
    vg.addColorStop(1, 'rgba(255, 140, 40, 0.16)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Screen space HUD.
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    if (view.screen === PHASE_TITLE) drawTitle(world, view);
    else if (view.screen === 'paused') drawPaused();
    else if (view.screen === PHASE_FINISHED) drawFinished(world, view);
    else drawHud(world, view);
  }

  return { draw, resize };
}
