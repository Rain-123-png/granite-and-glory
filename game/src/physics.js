// Stone physics: sliding friction, rotation curl, elastic stone collisions.
// A stone is { x, z, vx, vz, curl (-1..1), team, live, moving }.
// The same integrator drives the live throw, the aim preview and the AI,
// so what the preview promises is what the ice delivers.

import { SHEET, STONE_R, PHYS } from './config.js';

export function makeStone(team, x, z) {
  return { team, x, z, vx: 0, vz: 0, curl: 0, spin: 0, live: true, moving: false, swept: 0 };
}

export function speedOf(s) { return Math.hypot(s.vx, s.vz); }

// Advance every live stone by dt seconds. `sweeping` is 0..1 for the thrown
// stone only. Returns a list of collision events { a, b, strength }.
export function stepStones(stones, dt, thrown, sweeping) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (!s.live || !s.moving) continue;
      const v = speedOf(s);
      if (v <= PHYS.minSpeed) { s.vx = 0; s.vz = 0; s.moving = false; continue; }
      const isThrown = s === thrown;
      const mu = isThrown && sweeping > 0
        ? PHYS.friction + (PHYS.sweepFriction - PHYS.friction) * sweeping
        : PHYS.friction;
      // Friction opposes travel.
      const dec = Math.min(v, mu * h);
      s.vx -= (s.vx / v) * dec;
      s.vz -= (s.vz / v) * dec;
      // Curl: lateral acceleration, weak at release, biting as the stone
      // slows. Sweeping straightens the line as well as stretching the run.
      const bite = Math.max(0, 1.15 - v / PHYS.drawSpeed);
      const straighten = isThrown ? 1 - 0.55 * sweeping : 1;
      const lat = s.curl * PHYS.curlAccel * bite * straighten;
      const px = -s.vz / v, pz = s.vx / v; // left-hand perpendicular of travel
      s.vx += px * lat * h;
      s.vz += pz * lat * h;
      s.x += s.vx * h;
      s.z += s.vz * h;
      s.spin += s.curl * h * 1.4;
      // The boards stop a stone that leaves the sheet.
      if (s.z < SHEET.backZ - 1.6 || s.z > SHEET.hackZ + 4.5 || Math.abs(s.x) > 3.42) {
        s.vx = 0; s.vz = 0; s.moving = false;
      }
      if (isThrown) s.swept = sweeping;
    }
    // Collisions: equal masses, exchange the normal component of velocity.
    for (let a = 0; a < stones.length; a++) {
      const A = stones[a];
      if (!A.live) continue;
      for (let b = a + 1; b < stones.length; b++) {
        const B = stones[b];
        if (!B.live) continue;
        if (!A.moving && !B.moving) continue;
        const dx = B.x - A.x, dz = B.z - A.z;
        const d2 = dx * dx + dz * dz, min = STONE_R * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
        const push = (min - d) / 2;
        A.x -= nx * push; A.z -= nz * push;
        B.x += nx * push; B.z += nz * push;
        const rel = (B.vx - A.vx) * nx + (B.vz - A.vz) * nz;
        if (rel < 0) {
          const j = -(1 + PHYS.restitution) * rel / 2;
          A.vx -= j * nx; A.vz -= j * nz;
          B.vx += j * nx; B.vz += j * nz;
          A.moving = speedOf(A) > PHYS.minSpeed;
          B.moving = speedOf(B) > PHYS.minSpeed;
          // A struck stone picks up a whisper of the thrower's rotation.
          if (A.moving && !B.moving) B.curl = A.curl * 0.4;
          if (B.moving && !A.moving) A.curl = B.curl * 0.4;
          events.push({ a: A, b: B, strength: Math.min(1, -rel / 3.2) });
        }
      }
    }
  }
  return events;
}

export function anyMoving(stones) { return stones.some(s => s.live && s.moving); }

// Simulate a throw on a cloned field; returns the path points and where
// every stone ends up. Used for the aim preview and by the AI's planner.
export function simulate(stones, shot, sweepProfile = 0) {
  const field = stones.filter(s => s.live).map(s => ({ ...s, moving: false, vx: 0, vz: 0 }));
  const thrown = makeStone(shot.team, 0, SHEET.hackZ);
  thrown.vx = Math.sin(shot.angle) * shot.speed;
  thrown.vz = -Math.cos(shot.angle) * shot.speed;
  thrown.curl = shot.curl;
  thrown.moving = true;
  field.push(thrown);
  const path = [{ x: thrown.x, z: thrown.z }];
  let t = 0, hit = null;
  while (anyMoving(field) && t < 40) {
    const ev = stepStones(field, 1 / 60, thrown, sweepProfile);
    if (!hit && ev.length) hit = ev[0];
    t += 1 / 60;
    if (path.length === 0 || Math.hypot(thrown.x - path[path.length - 1].x, thrown.z - path[path.length - 1].z) > 0.35) {
      path.push({ x: thrown.x, z: thrown.z });
    }
    if (thrown.z < SHEET.backZ - 2 || Math.abs(thrown.x) > SHEET.width) break;
  }
  return { path, field, thrown, hit, time: t };
}

// Is a resting stone in the house (touching the 12-foot ring counts)?
export function inHouse(s) {
  return Math.hypot(s.x, s.z - SHEET.teeZ) <= SHEET.houseR + STONE_R;
}
export function distToTee(s) { return Math.hypot(s.x, s.z - SHEET.teeZ); }

// Stones that would score right now, best first: { team, count, stones }.
export function countScore(stones) {
  const inPlay = stones.filter(s => s.live && inHouse(s))
    .sort((a, b) => distToTee(a) - distToTee(b));
  if (!inPlay.length) return { team: -1, count: 0, stones: [] };
  const team = inPlay[0].team;
  const scoring = [];
  for (const s of inPlay) {
    if (s.team !== team) break;
    scoring.push(s);
  }
  return { team, count: scoring.length, stones: scoring };
}

// Free guard zone: between hog line and tee, outside the house.
export function isGuard(s) {
  return s.live && s.z < SHEET.hogZ && s.z > SHEET.teeZ && !inHouse(s)
    && Math.abs(s.x) < SHEET.width / 2;
}
