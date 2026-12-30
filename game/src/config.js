// Shared constants: sheet geometry (metres, ice plane is XZ, stones travel
// from the hack at +Z toward the house at -Z), teams, and match shape.

export const SHEET = {
  width: 4.75,          // playing width of the sheet
  length: 44,           // full ice length drawn
  hackZ: 15.2,          // where stones are released
  teeZ: -13.2,          // house centre
  hogZ: -6.8,           // far hog line (6.4 m in front of the tee)
  backZ: -16.6,         // back line behind the house
  houseR: 2.02,         // 12-foot ring outer radius, a touch generous for play
  ring8: 1.35,
  ring4: 0.68,
  buttonR: 0.17,
};

export const STONE_R = 0.19;      // stone radius, slightly oversize so it reads
export const STONE_H = 0.14;

export const TEAMS = [
  { id: 0, name: 'CRIMSON', short: 'CRI', color: 0xd83a34, css: '#ff6b61', dark: '#9c1f1a' },
  { id: 1, name: 'GOLD',    short: 'GLD', color: 0xf2b51c, css: '#ffd34d', dark: '#9a6d05' },
];

export const MATCH = {
  ends: 4,
  stonesPerEnd: 8,      // per team
  freeGuardStones: 5,   // first five stones of an end: guards are protected
};

export const DIFFICULTY = {
  club:     { label: 'Club Night', aiError: 0.34, preview: 1.0 },
  pro:      { label: 'Provincial', aiError: 0.20, preview: 0.8 },
  champion: { label: 'Champion',   aiError: 0.11, preview: 0.62 },
};

// Throw physics tuning. Speeds are m/s at release; friction is a constant
// deceleration, curl is a lateral acceleration that grows as the stone slows.
export const PHYS = {
  friction: 0.335,        // ice deceleration, unswept
  sweepFriction: 0.235,   // while sweeping hard
  curlAccel: 0.03,        // peak lateral acceleration from rotation
  restitution: 0.92,      // stone-on-stone bounciness
  minSpeed: 0.035,        // below this a stone is at rest
  drawSpeed: 4.36,        // release speed that stops on the tee, unswept
  maxSpeed: 7.6,          // full takeout weight
  timeScale: 1.45,        // arcade clock: stones travel a little faster than life
};
