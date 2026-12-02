// Tunables for Sunset Ridge Grand Prix: fixed step, race format, car physics and palette.
// One file holds every magic number so the rest of the game reads as rules, not literals.
export const STEP = 1 / 60;
export const LAPS = 3;
export const VIEW = { width: 1280, height: 800 };

// Track: a closed loop sampled into this many points; the asphalt is halfWidth wide each side.
export const TRACK = {
  halfWidth: 26,
  samples: 1200,
  // Control points of the Sunset Ridge circuit (metres, y grows downwards).
  // Main straight along the bottom, a hairpin at the left, S-curves across the top.
  points: [
    [500, 560], [700, 560], [850, 520], [905, 400], [835, 295],
    [700, 240], [560, 262], [450, 178], [300, 168], [180, 232],
    [128, 352], [180, 482], [300, 542],
  ],
};

// Car physics: speeds in m/s, angles in radians, steering in rad/s at full lock.
export const CAR = {
  length: 9.4,
  width: 4.8,
  accel: 27,
  brake: 48,
  reverseAccel: 15,
  maxSpeed: 58, // ~209 km/h on the speedometer
  reverseMax: 12,
  steerRate: 2.5,
  grip: 3.1,
  drag: 0.35,
  offTrackDrag: 1.9,
  offTrackMax: 24,
  wallBounce: 0.35,
};

// The four cars on the grid: the player first, then the three rivals.
export const DRIVERS = [
  { name: 'YOU', color: '#ff7a1a', accent: '#ffffff', ai: false },
  { name: 'AZURE', color: '#2b6cff', accent: '#bcd6ff', ai: true },
  { name: 'GOLDIE', color: '#ffc21a', accent: '#7a5b00', ai: true },
  { name: 'VIOLET', color: '#8a4fd0', accent: '#e2ccff', ai: true },
];

// Palette: late-afternoon light, mown grass, red/white kerbs.
export const COLORS = {
  grassA: '#4a9a44',
  grassB: '#418a3c',
  runoff: '#c9b183',
  asphalt: '#3c4046',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d23c2e',
  kerbWhite: '#f2f2f2',
  startLine: '#111111',
  tree: '#2e7d32',
  treeDark: '#256b2a',
  tire: '#1c1e22',
  hudPanel: 'rgba(12, 16, 22, 0.72)',
  hudText: '#ffffff',
  hudDim: '#c8d2dc',
  accent: '#ffb020',
};

export const BEST_KEY = 'sunset-ridge-grand-prix-best-ms';
