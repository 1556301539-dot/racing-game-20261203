// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// Theme: Midnight Galaxy, neon-night variant — a near-black blue base, electric cyan and hot
// magenta neon, acid yellow accents. No purple-gradient washes, no generic card look.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race, and cars on the grid (the player plus seven rivals). */
export const LAPS = 3;
export const RACERS = 8;

/** Half the road's width, in pixels; the centreline is the track's spine. */
export const ROAD_HALF = 62;

export const CAR = {
  length: 38,
  width: 20,
  /** Top speed on the road, px/s (shown as km/h at x0.55). */
  maxSpeed: 470,
  /** Top speed off the road, px/s. */
  offRoadMax: 170,
  accel: 400,
  brake: 760,
  /** How fast the car turns at full lock, rad/s, scaled by speed. */
  steerRate: 3.1,
  /** Nitro: top speed multiplier while boosting, and drain per second. */
  nitroBoost: 1.45,
  nitroDrain: 55,
  nitroPadGain: 45,
};

/** Nitro pads sit on the road; driving over one refills the meter. */
export const NITRO_PADS = [0.16, 0.47, 0.78];

export const PALETTE = {
  backdrop: '#070b16',
  cityBlock: '#0c1220',
  cityWindow: '#1d2b45',
  asphalt: '#222735',
  asphaltEdge: '#39415a',
  curbRed: '#ff3b4e',
  curbWhite: '#f2f5fa',
  centreDash: '#ffd166',
  neonCyan: '#22d3ee',
  neonMagenta: '#ff2d78',
  neonYellow: '#ffd166',
  neonGreen: '#3dff8e',
  player: '#ff8c1a',
  panel: 'rgba(7, 11, 22, 0.78)',
  panelEdge: '#22d3ee',
  text: '#f2f5fa',
  muted: '#93a1bd',
  danger: '#ff3b4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-velocity.best';

/** The rivals: original names, numbers and colours. The player is ACE, number 7. */
export const RIVALS = [
  { name: 'VEX', number: 1, color: '#22d3ee', skill: 0.99 },
  { name: 'NOVA', number: 2, color: '#ff2d78', skill: 0.97 },
  { name: 'JUNO', number: 3, color: '#ffd166', skill: 0.95 },
  { name: 'KAI', number: 4, color: '#3dff8e', skill: 0.93 },
  { name: 'MIRA', number: 5, color: '#e8ecf5', skill: 0.91 },
  { name: 'ORION', number: 6, color: '#b388ff', skill: 0.89 },
  { name: 'ZED', number: 8, color: '#ff5252', skill: 0.87 },
];

export const PLAYER_NAME = 'ACE';
export const PLAYER_NUMBER = 7;
