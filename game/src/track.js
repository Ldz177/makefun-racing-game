// Sunset Ridge circuit: a closed Catmull-Rom loop through the control points, sampled
// into evenly spaced points with a tangent, a cumulative distance and a curvature at each.
// The world answers "where am I on the track?" for physics, laps, AI and the minimap.
import { TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleLoop(points, count) {
  const n = points.length;
  const raw = [];
  const per = count / n;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const steps = Math.round(per);
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  // Resample to exactly even spacing so distance along the track is uniform.
  const total = raw.length;
  const cum = [0];
  for (let i = 1; i <= total; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % total];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[total];
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const target = (i / count) * length;
    let lo = 0;
    let hi = total;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < target) lo = mid + 1;
      else hi = mid;
    }
    const j = Math.max(1, lo);
    const a = raw[j - 1];
    const b = raw[j % total];
    const seg = cum[j] - cum[j - 1] || 1;
    const f = (target - cum[j - 1]) / seg;
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return { points: out, length };
}

export function createTrack(random) {
  const { points, length } = sampleLoop(TRACK.points, TRACK.samples);
  const count = points.length;
  const ds = length / count;
  const tangent = [];
  const curvature = [];
  for (let i = 0; i < count; i += 1) {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangent.push([dx / len, dy / len]);
  }
  for (let i = 0; i < count; i += 1) {
    const a = Math.atan2(tangent[(i + 1) % count][1], tangent[(i + 1) % count][0]);
    const b = Math.atan2(tangent[(i - 1 + count) % count][1], tangent[(i - 1 + count) % count][0]);
    let d = a - b;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curvature.push(d / (2 * ds));
  }

  // Decorations, placed once from the seed: trees outside the asphalt, tyre stacks
  // guarding the outside of the tight corners, a grandstand by the main straight.
  const trees = [];
  const tyres = [];
  for (let i = 0; i < count; i += 12) {
    const p = points[i];
    const t = tangent[i];
    const nx = -t[1];
    const ny = t[0];
    const side = random.next() < 0.5 ? -1 : 1;
    const dist = TRACK.halfWidth + 26 + random.next() * 90;
    const x = p[0] + nx * side * dist + random.range(-14, 14);
    const y = p[1] + ny * side * dist + random.range(-14, 14);
    if (x > 20 && x < 1020 && y > 20 && y < 680) trees.push({ x, y, r: 9 + random.next() * 7, tone: random.next() });
    if (Math.abs(curvature[i]) > 0.0045 && random.next() < 0.5) {
      const s = curvature[i] > 0 ? 1 : -1;
      tyres.push({ x: p[0] + nx * s * (TRACK.halfWidth + 6), y: p[1] + ny * s * (TRACK.halfWidth + 6) });
    }
  }

  const start = points[0];
  const startAngle = Math.atan2(tangent[0][1], tangent[0][0]);

  return {
    points,
    tangent,
    curvature,
    length,
    count,
    ds,
    trees,
    tyres,
    start,
    startAngle,
    bounds: { minX: 60, minY: 110, maxX: 960, maxY: 620 },

    /** Point on the centreline `ahead` metres past sample `index`. */
    pointAt(index, ahead = 0) {
      const j = (((Math.round(index + ahead / ds) % count) + count) % count);
      return { x: points[j][0], y: points[j][1], angle: Math.atan2(tangent[j][1], tangent[j][0]), curve: curvature[j] };
    },

    /**
     * Nearest sample to (x, y), searching a window around `hint` (the caller's last
     * index) and falling back to a full scan when the window finds nothing close.
     * Returns the index plus the signed sideways offset from the centreline.
     */
    nearest(x, y, hint = 0) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(hint)) {
        return { index: 0, dist: 0, side: 0, along: 0 };
      }
      let best = -1;
      let bestD = Infinity;
      const window = 60;
      for (let k = -window; k <= window; k += 1) {
        const i = (((hint + k) % count) + count) % count;
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (bestD > 120 * 120) {
        for (let i = 0; i < count; i += 1) {
          const dx = points[i][0] - x;
          const dy = points[i][1] - y;
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
      }
      const t = tangent[best];
      const side = (x - points[best][0]) * -t[1] + (y - points[best][1]) * t[0];
      return { index: best, dist: Math.sqrt(bestD), side, along: best * ds };
    },
  };
}
