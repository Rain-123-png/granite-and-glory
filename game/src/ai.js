// The opposing skip. It reads the house, names a shot the way a real skip
// would — draw, guard, freeze, takeout, peel — then searches a fan of
// candidate throws through the physics simulator and picks the one that
// leaves the best position, blurred by the difficulty's execution error.

import { SHEET, PHYS, STONE_R } from './config.js';
import { simulate, countScore, distToTee, inHouse, isGuard } from './physics.js';

// How good is this resting position for `team`? Counts points, shot stone,
// guards protecting it, and punishes stones left where they can be removed.
export function evaluate(stones, team, stonesLeft, hammer) {
  const score = countScore(stones);
  let value = 0;
  if (score.team === team) value += score.count * 100;
  else if (score.team === 1 - team) value -= score.count * 100;
  const mine = stones.filter(s => s.live && s.team === team);
  const theirs = stones.filter(s => s.live && s.team !== team);
  const myBest = Math.min(...mine.map(distToTee), 99);
  const theirBest = Math.min(...theirs.map(distToTee), 99);
  value += (theirBest - myBest) * 14;
  for (const s of mine) {
    if (inHouse(s)) value += 9 - distToTee(s) * 2.5;
    if (isGuard(s)) value += score.team === team ? 7 : 3.5;
  }
  for (const s of theirs) {
    if (isGuard(s)) value -= 4;
  }
  // Late in the end with hammer, a blank is worth keeping alive.
  if (hammer === team && stonesLeft <= 2 && score.team === -1) value += 12;
  return value;
}

function candidates(stones, team, stonesLeft, hammer, guardProtected) {
  const list = [];
  const push = (name, tx, tz, speedScale, curl) => {
    // Aim so the curling stone arrives at (tx, tz): offset against the curl.
    const dist = SHEET.hackZ - tz;
    const drift = curl * 0.85;
    const angle = Math.atan2(tx - drift, dist);
    const speed = Math.sqrt(2 * PHYS.friction * dist) * speedScale;
    list.push({ name, angle, speed: Math.min(speed, PHYS.maxSpeed), curl, team });
  };
  const score = countScore(stones);
  const theirs = stones.filter(s => s.live && s.team !== team && inHouse(s))
    .sort((a, b) => distToTee(a) - distToTee(b));
  const mine = stones.filter(s => s.live && s.team === team && inHouse(s))
    .sort((a, b) => distToTee(a) - distToTee(b));
  const theirGuards = stones.filter(s => s.live && s.team !== team && isGuard(s));

  // Draws to the button and to either side of it.
  push('Draw to the button!', 0, SHEET.teeZ, 1.0, 0.8);
  push('Draw to the button!', 0, SHEET.teeZ, 1.0, -0.8);
  push('Draw around the guard', -0.75, SHEET.teeZ - 0.3, 1.01, 0.9);
  push('Draw around the guard', 0.75, SHEET.teeZ - 0.3, 1.01, -0.9);
  push('Come around and bite', -1.25, SHEET.teeZ + 0.5, 1.0, 1);
  push('Come around and bite', 1.25, SHEET.teeZ + 0.5, 1.0, -1);
  // Guards, when we hold shot or early in the end.
  if (score.team === team || stonesLeft >= 6) {
    push('Centre guard', 0, SHEET.teeZ + 3.4, 0.985, 0.55);
    push('Corner guard', -1.35, SHEET.teeZ + 2.9, 0.99, 0.7);
    push('Corner guard', 1.35, SHEET.teeZ + 2.9, 0.99, -0.7);
  }
  // Freeze onto their shot stone.
  if (theirs.length) {
    const t = theirs[0];
    push('Freeze to it!', t.x, t.z + STONE_R * 2.05, 1.005, t.x > 0 ? -0.8 : 0.8);
  }
  // Takeouts on their best stones, and peels on guards (when legal).
  for (const t of theirs.slice(0, 2)) {
    const name = distToTee(t) < 0.8 ? 'Takeout the shot stone!' : 'Hit and roll';
    push(name, t.x, t.z, 1.32, t.x > 0 ? -0.35 : 0.35);
    push(name, t.x, t.z, 1.5, 0);
  }
  if (!guardProtected) {
    for (const gd of theirGuards.slice(0, 2)) {
      push('Peel the guard', gd.x, gd.z, 1.38, gd.x > 0 ? -0.3 : 0.3);
    }
  }
  // Raise our own stone in, if one sits short.
  const short = stones.filter(s => s.live && s.team === team && isGuard(s));
  for (const s of short.slice(0, 1)) {
    push('Raise it in!', s.x, s.z, 1.16, s.x > 0 ? -0.4 : 0.4);
  }
  // Weight variants of the plain draw, for when the house is empty.
  if (!mine.length && !theirs.length) {
    push('Draw to the four-foot', 0.3, SHEET.teeZ - 0.4, 1.02, -0.7);
    push('Draw to the four-foot', -0.3, SHEET.teeZ - 0.4, 1.02, 0.7);
  }
  return list;
}

// Choose a shot. `error` scales execution noise; returns the shot to throw
// plus the callout the skip shouts.
export function chooseShot(stones, team, stonesLeft, hammer, guardProtected, error, rng = Math.random) {
  const options = candidates(stones, team, stonesLeft, hammer, guardProtected);
  let best = null, bestValue = -Infinity;
  for (const shot of options) {
    // Judge the shot by a few noisy executions, like a human would land it.
    let total = 0;
    const trials = 3;
    for (let i = 0; i < trials; i++) {
      const noisy = {
        ...shot,
        angle: shot.angle + (rng() - 0.5) * 0.006,
        speed: shot.speed * (1 + (rng() - 0.5) * 0.012),
      };
      const { field } = simulate(stones, noisy);
      total += evaluate(field, team, stonesLeft - 1, hammer);
    }
    const value = total / trials + rng() * 2;
    if (value > bestValue) { bestValue = value; best = shot; }
  }
  // Final execution error, the human part.
  const thrown = {
    ...best,
    angle: best.angle + (rng() - 0.5) * 0.011 * error * 3,
    speed: best.speed * (1 + (rng() - 0.5) * 0.028 * error * 2.2),
    curl: Math.max(-1, Math.min(1, best.curl + (rng() - 0.5) * 0.14 * error)),
  };
  return { shot: thrown, callout: best.name };
}
