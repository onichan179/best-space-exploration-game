// Every tuning number, colour and the star map of STARFALL SURVEY in one place. The
// playfield is a fixed 1280x720 logical screen; the world itself is a 3600x2600 sector of
// space the camera scrolls across. STARFALL SURVEY is a 2D space exploration game: fly a
// survey ship between five planets, a home station, three anomalies and an asteroid belt,
// scan what you find, mind your fuel, and come home with the data.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The sector of space the survey covers, in world pixels. */
export const WORLD = { width: 3600, height: 2600 };

/** How many planets the mission asks you to survey before coming home. */
export const SURVEY_TARGET = 5;

/** The ship: a survey skiff with visible drift — thrust accelerates, nothing stops it
 *  but a retro burn or the faintest drag of space dust. */
export const SHIP = {
  radius: 16,
  /** Thrust acceleration, px/s^2. */
  accel: 300,
  /** Retro-burn deceleration, px/s^2. */
  brake: 340,
  /** Steering rate, rad/s. */
  turnRate: 3.4,
  /** Top speed, px/s: the ship can outrun trouble, but not forever on one tank. */
  maxSpeed: 520,
  /** How fast sideways drift dies, per second: low, so a turn leaves a visible slide. */
  drag: 0.12,
};

/** Fuel: a full tank, what a second of thrust costs, and the warning line. */
export const FUEL = {
  max: 100,
  thrustCost: 2.5,
  scanCost: 0.4,
  lowWarning: 25,
  refuelRate: 30,
};

/** Scanning: how close you must be (planet radius + this), how long a full scan takes,
 *  and how slow you must be going to hold the beam steady. */
export const SCAN = {
  range: 150,
  time: 4,
  maxSpeed: 150,
  anomalyTime: 2.5,
  derelictTime: 3.5,
};

/** Docking: how close and how slow to latch onto HAVEN STATION. */
export const DOCK = { range: 110, maxSpeed: 70 };

/** The five survey planets, in mission order. Positions are fixed by the seed's jitter in
 *  world.js; names, colours and yields are the fiction: a scorched rock, an ocean world, a
 *  volcanic ember, an ice moon and a ringed giant. */
export const PLANETS = [
  { name: 'VESKAR', kind: 'rock', color: '#c97b4a', dark: '#7a4526', radius: 74, helium: 14, data: 24, x: 1100, y: 860, jitter: 60, flavor: 'Ancient lava tubes — helium trapped in the basalt.' },
  { name: 'THALOR', kind: 'ocean', color: '#3f8fd2', dark: '#1e4f80', radius: 92, helium: 18, data: 30, x: 2350, y: 550, jitter: 80, flavor: 'A world ocean — plankton blooms glow at night.' },
  { name: 'CINDER', kind: 'volcano', color: '#d84a3a', dark: '#7c2318', radius: 66, helium: 22, data: 28, x: 2950, y: 1650, jitter: 70, flavor: 'Erupting vents — the crust is still cooling.' },
  { name: 'NIVARA', kind: 'ice', color: '#bfe3ea', dark: '#6f9aa8', radius: 58, helium: 12, data: 22, x: 1250, y: 1950, jitter: 70, flavor: 'Frozen methane seas — something moves under the ice.' },
  { name: 'ZEPHYR', kind: 'gas', color: '#d8b25e', dark: '#8a6a2c', radius: 130, helium: 30, data: 36, x: 2900, y: 900, jitter: 60, flavor: 'Storm bands wider than worlds — helium in the clouds.' },
];

/** The three anomalies: strange signals worth a detour — quick to scan, rich in data. */
export const ANOMALIES = [
  { name: 'ECHO-1', x: 1850, y: 1250, data: 16 },
  { name: 'ECHO-2', x: 700, y: 1500, data: 16 },
  { name: 'ECHO-3', x: 2650, y: 2300, data: 16 },
];

/** The sector's sun: a bright star that lights the lanes between the planets. */
export const SUN = { x: 1800, y: 420, radius: 58 };

/** Two derelict wrecks adrift between the lanes: scan them to salvage cargo —
 *  slower than an anomaly, but they pay Helium-3 as well as Data. */
export const DERELICTS = [
  { name: 'KESTREL', x: 1700, y: 820, data: 14, helium: 8 },
  { name: 'MERIDIAN', x: 2400, y: 2050, data: 14, helium: 8 },
];

/** Loose Helium-3 canisters, dropped along the survey lanes: fly through one to
 *  scoop it up. Each canister pays 6 Helium-3. */
export const PICKUPS = [
  { x: 900, y: 700 },
  { x: 1500, y: 700 },
  { x: 2050, y: 1050 },
  { x: 2600, y: 1200 },
  { x: 1900, y: 1750 },
  { x: 1050, y: 1550 },
];

/** Bonus goals: extra score for finishing a whole set — the mission's second layer. */
export const BONUSES = {
  echo: { need: 3, points: 50, label: 'ECHO SWEEP' },
  wreck: { need: 2, points: 40, label: 'SALVAGE CREW' },
  canister: { need: 6, points: 30, label: 'CANISTER RUN' },
};

/** A stranded escape pod, adrift on the VESKAR–THALOR lane: fly close to rescue the
 *  survivor aboard. Worth 20 Data — and it shows on the sector map. */
export const POD = { x: 1600, y: 720, data: 20, radius: 60 };

/** Comets crossing the sector, bright heads with long tails. */
export const COMETS = { count: 4 };

/** Small drifting debris scattered through the whole sector: harmless grit that
 *  makes the empty lanes feel lived-in. */
export const DEBRIS = { count: 100 };

/** HAVEN STATION, home: where the ship starts, refuels, and must return to finish. */
export const STATION = { name: 'HAVEN STATION', x: 620, y: 560, radius: 46 };

/** The asteroid belt: a drifting field of rocks in the sector's south-east, clear of the
 *  main lanes between the station and the planets — only the CINDER to NIVARA leg cuts
 *  through its empty middle, where no rock ever drifts. */
export const BELT = { cx: 2100, cy: 1900, rx: 500, ry: 300, count: 46 };

export const PALETTE = {
  backdrop: '#05070f',
  panel: 'rgba(8, 14, 30, 0.85)',
  panelBorder: '#3fa9c9',
  text: '#e8f4f8',
  muted: '#9db8c4',
  gold: '#ffc857',
  cyan: '#3fa9c9',
  green: '#7ddc8a',
  red: '#ff5a4e',
  orange: '#ff9a3d',
  ship: '#ffd166',
  shipDark: '#b8860b',
  flame: '#ff9a3d',
  scanBeam: '#7de3ff',
  station: '#c9d6dd',
  logTitle: '#7de3ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best mission score is kept between visits (this browser only). */
export const BEST_KEY = 'starfall-survey.best';
