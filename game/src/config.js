// Fixed-step and flight tuning for Sunset Island Hop.
export const STEP = 1 / 60;
export const BEST_KEY = 'sunset-island-hop-best';

/** The canvas is drawn at this logical size and scaled to the window. */
export const VIEW = { width: 1280, height: 720 };

/** Metres shown per pixel at the default zoom. */
export const SCALE = 0.8;

/** Flight model. */
export const FLIGHT = {
  maxThrottle: 1,
  throttleRate: 0.55,
  accel: 14,
  drag: 0.055,
  climbBleed: 5.2,
  pitchRate: 1.5,
  turnRate: 0.85,
  stallSpeed: 26,
  sinkRate: 14,
  maxSpeed: 95,
  flapLift: 7,
  flapDrag: 0.05,
};

/** Fuel: 100 units a tank; burn per second at idle and at full throttle. */
export const FUEL = { max: 100, idleBurn: 0.3, fullBurn: 0.9, lowWarn: 22 };

/** A leg is one island hop: take off, fly its rings, land on the next strip. */
export const LEGS = [
  {
    from: 'Coral Home',
    to: 'Palm Bay',
    rings: [
      { x: 950, y: 150, r: 26 },
      { x: 1650, y: 210, r: 26 },
      { x: 2350, y: 150, r: 26 },
    ],
  },
  {
    from: 'Palm Bay',
    to: 'Lighthouse Rock',
    rings: [
      { x: 3550, y: 180, r: 26 },
      { x: 4250, y: 240, r: 26 },
      { x: 4950, y: 170, r: 26 },
    ],
  },
  {
    from: 'Lighthouse Rock',
    to: 'Sunset Cay',
    rings: [
      { x: 6150, y: 200, r: 26 },
      { x: 6850, y: 260, r: 26 },
      { x: 7550, y: 180, r: 26 },
    ],
  },
];

/** Islands along the route. Each has a flat airstrip on top, lit at dusk. */
export const ISLANDS = [
  { name: 'Coral Home', centre: 260, halfWidth: 380, top: 46, strip: [90, 450], palms: [130, 210, 400], houses: 3 },
  { name: 'Palm Bay', centre: 2860, halfWidth: 360, top: 44, strip: [2700, 3030], palms: [2720, 2810, 2990], houses: 2 },
  { name: 'Lighthouse Rock', centre: 5460, halfWidth: 340, top: 52, strip: [5310, 5630], palms: [5340, 5600], houses: 1, lighthouse: true },
  { name: 'Sunset Cay', centre: 8060, halfWidth: 400, top: 46, strip: [7890, 8250], palms: [7920, 8030, 8210], houses: 2 },
];

/** World length in metres; the sea runs past the last island. */
export const WORLD_END = 9000;

export const SCORE = { ring: 100, landingSoft: 200, landingOk: 120, legBonus: 150 };
export const PAR_SECONDS = 300;
