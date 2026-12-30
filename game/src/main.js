// Granite & Glory — championship curling against the Gold skip.
// Four ends, eight stones a side, hammer, free guard zone, sweeping.
// This module owns the match state machine, cameras and cards; physics,
// AI, arena, stones, HUD, input and audio live in their own files.

import * as THREE from 'three';
import { SHEET, STONE_R, TEAMS, MATCH, DIFFICULTY, PHYS } from './config.js';
import { makeStone, stepStones, anyMoving, simulate, countScore, distToTee, inHouse, isGuard, speedOf } from './physics.js';
import { buildArena, buildLights } from './arena.js';
import { makeStoneMesh, makeSweeper, BrushTrail, TrajectoryDots } from './stones.js';
import { chooseShot } from './ai.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { ArenaAudio } from './audio.js';

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 160);
buildLights(scene);
const arena = buildArena(scene);
const hud = new Hud(document.getElementById('hud'));
const audio = new ArenaAudio();
const trail = new BrushTrail(scene);
const dots = new TrajectoryDots(scene);
const sweepers = [makeSweeper(0), makeSweeper(1)];
sweepers.forEach(s => { s.visible = false; scene.add(s); });
const sweeperB = makeSweeper(0); sweeperB.visible = false; scene.add(sweeperB);

const card = document.getElementById('card');

const state = {
  phase: 'title',           // title | aim | charge | travel | aiThink | card
  difficulty: 'pro',
  end: 1,
  score: [0, 0],
  endScores: [],
  hammer: 1,                // Gold starts with hammer; player throws first
  turn: 0,
  thrownCount: [0, 0],
  stones: [],               // physics stones
  meshes: new Map(),
  thrown: null,
  thrownBy: 0,
  aimFine: 0,
  curl: 0.8,
  power: 0,
  chargeDir: 1,
  sweeping: 0,
  cameraMode: 0,            // 0 follow, 1 overhead house, 2 broadcast
  aiTimer: 0,
  aiShot: null,
  snapshot: null,
  contacted: false,
  pausedFrom: null,
  pose: new URLSearchParams(location.search).get('pose'),
  time: 0,
};

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  hud.resize();
}
window.addEventListener('resize', resize);
resize();

// ---------- match flow ----------

function clearStones() {
  for (const m of state.meshes.values()) scene.remove(m);
  state.meshes.clear();
  state.stones = [];
  state.thrown = null;
  trail.clear();
}

function addStoneMesh(stone) {
  const mesh = makeStoneMesh(stone.team);
  mesh.position.set(stone.x, 0, stone.z);
  scene.add(mesh);
  state.meshes.set(stone, mesh);
  return mesh;
}

function startMatch(difficulty) {
  state.difficulty = difficulty;
  state.end = 1;
  state.score = [0, 0];
  state.endScores = [];
  state.hammer = 1;
  audio.ensure();
  startEnd();
}

function startEnd() {
  clearStones();
  state.thrownCount = [0, 0];
  state.turn = 1 - state.hammer;
  card.classList.add('hidden');
  hud.say(`End ${state.end} — ${TEAMS[state.hammer].name} has hammer 🔨`, 2.8);
  nextTurn();
}

function stonesThrownThisEnd() { return state.thrownCount[0] + state.thrownCount[1]; }
function guardProtected() { return stonesThrownThisEnd() < MATCH.freeGuardStones; }

function nextTurn() {
  if (state.thrownCount[0] >= MATCH.stonesPerEnd && state.thrownCount[1] >= MATCH.stonesPerEnd) {
    finishEnd();
    return;
  }
  state.turn = state.thrownCount[0] === state.thrownCount[1]
    ? 1 - state.hammer
    : (state.thrownCount[0] < state.thrownCount[1] ? 0 : 1);
  if (state.turn === 0) {
    state.phase = 'aim';
    state.power = 0;
    state.aimFine = 0;
  } else {
    state.phase = 'aiThink';
    state.aiTimer = 1.25;
    const diff = DIFFICULTY[state.difficulty];
    const { shot, callout } = chooseShot(
      state.stones, 1, MATCH.stonesPerEnd - state.thrownCount[1],
      state.hammer, guardProtected(), diff.aiError,
    );
    state.aiShot = shot;
    hud.say(`Gold skip: “${callout}”`, 2.4);
  }
}

function throwStone(team, shot) {
  state.snapshot = state.stones.map(s => ({ s, x: s.x, z: s.z, live: s.live, guard: isGuard(s) }));
  const stone = makeStone(team, 0, SHEET.hackZ);
  stone.vx = Math.sin(shot.angle) * shot.speed;
  stone.vz = -Math.cos(shot.angle) * shot.speed;
  stone.curl = shot.curl;
  stone.moving = true;
  state.stones.push(stone);
  addStoneMesh(stone);
  state.thrown = stone;
  state.thrownBy = team;
  state.thrownCount[team]++;
  state.contacted = false;
  state.phase = 'travel';
  trail.clear();
  dots.hide();
  audio.ensure();
}

function resolveThrow() {
  const thrown = state.thrown;
  // Stones out of play: past the back line, across a side line, or a thrown
  // stone that never reached the hog line and touched nothing.
  for (const s of state.stones) {
    if (!s.live) continue;
    if (s.z < SHEET.backZ - STONE_R || Math.abs(s.x) > SHEET.width / 2 + STONE_R * 0.4 || s.z > SHEET.hackZ + 3) {
      s.live = false;
    }
  }
  if (thrown && thrown.live && !state.contacted && thrown.z > SHEET.hogZ) thrown.live = false;

  // Free guard zone: removing an opponent guard with one of the first five
  // stones is illegal — restore the guards, remove the thrown stone.
  if (state.snapshot && stonesThrownThisEnd() <= MATCH.freeGuardStones) {
    const removedGuard = state.snapshot.some(rec =>
      rec.guard && rec.s.team !== state.thrownBy && !rec.s.live);
    if (removedGuard) {
      for (const rec of state.snapshot) {
        rec.s.x = rec.x; rec.s.z = rec.z; rec.s.live = rec.live;
        rec.s.vx = 0; rec.s.vz = 0; rec.s.moving = false;
      }
      if (thrown) thrown.live = false;
      hud.say('Free guard zone! Stone restored.', 3);
      audio.whistle();
    }
  }
  for (const s of state.stones) {
    const mesh = state.meshes.get(s);
    if (mesh) mesh.visible = s.live;
  }
  state.thrown = null;
  state.sweeping = 0;
  audio.setRumble(0); audio.setSweep(0);
  sweepers.forEach(s => { s.visible = false; });
  sweeperB.visible = false;

  const score = countScore(state.stones);
  if (score.count >= 2) audio.crowdSwell(score.count >= 3);
  nextTurn();
}

function finishEnd() {
  const score = countScore(state.stones);
  const row = [0, 0];
  if (score.team >= 0) {
    row[score.team] = score.count;
    state.score[score.team] += score.count;
    state.hammer = 1 - score.team; // loser of the end takes hammer
  }
  state.endScores.push(row);
  state.phase = 'card';
  audio.crowdSwell(score.count >= 2);
  const last = state.end >= MATCH.ends;
  const headline = score.team === -1
    ? 'Blank end — hammer stays'
    : `${TEAMS[score.team].name} scores ${score.count}!`;
  showCard(`
    <div class="kicker">End ${state.end} complete</div>
    <h2>${headline}</h2>
    <div class="big-score"><span class="red">${state.score[0]}</span> — <span class="gold">${state.score[1]}</span></div>
    ${scoreTable()}
    <div class="row"><button class="primary" id="card-next">${last ? 'Final result' : `Start end ${state.end + 1}`}</button></div>
  `);
  document.getElementById('card-next').onclick = () => {
    if (last) finishMatch();
    else { state.end++; startEnd(); }
  };
}

function scoreTable() {
  let rows = '<tr><th>End</th>' + state.endScores.map((_, i) => `<th>${i + 1}</th>`).join('') + '<th>Total</th></tr>';
  TEAMS.forEach((team, t) => {
    rows += `<tr><td style="color:${team.css}"><b>${team.name}</b></td>`
      + state.endScores.map(r => `<td>${r[t]}</td>`).join('')
      + `<td><b>${state.score[t]}</b></td></tr>`;
  });
  return `<table>${rows}</table>`;
}

function finishMatch() {
  state.phase = 'card';
  const [a, b] = state.score;
  const verdict = a > b ? '🏆 CRIMSON WINS THE CHAMPIONSHIP!'
    : b > a ? 'GOLD TAKES THE TITLE' : 'A DEAD HEAT — honours shared';
  if (a > b) audio.crowdSwell(true);
  showCard(`
    <div class="kicker">Granite &amp; Glory · Final</div>
    <h2>${verdict}</h2>
    <div class="big-score"><span class="red">${a}</span> — <span class="gold">${b}</span></div>
    ${scoreTable()}
    <div class="row"><button class="primary" id="card-again">Play again</button></div>
  `);
  document.getElementById('card-again').onclick = () => showTitle();
}

function showCard(html) {
  card.innerHTML = html;
  card.classList.remove('hidden');
}

function showTitle() {
  state.phase = 'title';
  clearStones();
  seedShowcaseStones();
  showCard(`
    <div class="kicker">Championship Curling</div>
    <h1>GRANITE<br>&amp; GLORY</h1>
    <p>Four ends against the Gold skip. Draw to the button, guard your shot,
       and sweep like the title depends on it — because it does.</p>
    <div class="rules">
      <b>Aim</b> with the mouse · <b>A / D</b> set the curl<br>
      <b>Hold &amp; release</b> SPACE or mouse for weight<br>
      <b>Hold</b> while it runs to sweep · <b>C</b> camera · <b>P</b> pause
    </div>
    <div class="row" id="diff-row">
      ${Object.entries(DIFFICULTY).map(([k, d]) =>
        `<button data-diff="${k}" class="${k === state.difficulty ? 'sel' : ''}">${d.label}</button>`).join('')}
    </div>
    <div class="row"><button class="primary" id="card-start">Take the ice</button></div>
    <div class="foot">You play CRIMSON. Gold holds hammer in the first end.</div>
  `);
  card.querySelectorAll('[data-diff]').forEach(btn => {
    btn.onclick = () => {
      state.difficulty = btn.dataset.diff;
      card.querySelectorAll('[data-diff]').forEach(b => b.classList.toggle('sel', b === btn));
    };
  });
  document.getElementById('card-start').onclick = () => startMatch(state.difficulty);
}

// A dressed house behind the title card.
function seedShowcaseStones() {
  const layout = [
    [0, 0.25, -13.45], [1, -0.55, -12.75], [0, 0.95, -13.9], [1, -1.15, -13.6],
    [0, -0.2, -11.6], [1, 0.55, -14.6], [0, 0.1, -9.9], [1, -0.85, -10.6],
  ];
  for (const [team, x, z] of layout) {
    const s = makeStone(team, x, z);
    state.stones.push(s);
    addStoneMesh(s);
  }
}

// ---------- input ----------

const input = new Input({
  onPress() {
    audio.ensure();
    if (state.phase === 'aim') { state.phase = 'charge'; state.power = 0; state.chargeDir = 1; }
  },
  onRelease() {
    if (state.phase !== 'charge') return;
    const speed = 3.0 + state.power * 4.6;
    throwStone(0, { angle: input.aimAngle(state.aimFine), speed, curl: state.curl });
    const label = state.power < 0.3 ? 'Guard weight…' : state.power < 0.55 ? 'Draw weight…' : 'Hit weight!';
    hud.say(label, 1.6);
  },
  onCamera() { state.cameraMode = (state.cameraMode + 1) % 3; },
  onPause() {
    if (state.phase === 'card' || state.phase === 'title') return;
    if (state.pausedFrom) {
      state.phase = state.pausedFrom; state.pausedFrom = null;
      card.classList.add('hidden');
    } else {
      state.pausedFrom = state.phase; state.phase = 'card';
      showCard(`<div class="kicker">Paused</div><h2>Take a breath</h2>
        <p>End ${state.end} · Crimson ${state.score[0]} — ${state.score[1]} Gold</p>
        <div class="row"><button class="primary" id="card-resume">Back to the ice</button></div>`);
      document.getElementById('card-resume').onclick = () => input.handlers.onPause();
    }
  },
  onHelp() { if (state.phase === 'title') return; input.handlers.onPause(); },
});

// ---------- cameras ----------

const camPos = new THREE.Vector3(0, 7, 24);
const camTarget = new THREE.Vector3(0, 0, -6);

function updateCamera(dt) {
  let want, look;
  const thrown = state.thrown;
  if (state.cameraMode === 1) {
    want = new THREE.Vector3(0, 17.5, SHEET.teeZ + 7.5);
    look = new THREE.Vector3(0, 0, SHEET.teeZ - 1.5);
  } else if (state.cameraMode === 2) {
    want = new THREE.Vector3(11.5, 6.5, -4);
    look = new THREE.Vector3(0, 0, -8);
  } else if (state.phase === 'travel' && thrown) {
    const back = Math.min(9, 5.5 + speedOf(thrown));
    want = new THREE.Vector3(thrown.x * 0.75, 3.1, thrown.z + back);
    look = new THREE.Vector3(thrown.x, 0.2, thrown.z - 6);
  } else if (state.phase === 'title') {
    const t = state.time * 0.07;
    want = new THREE.Vector3(Math.sin(t) * 6.5, 4.6, SHEET.teeZ + 11.5);
    look = new THREE.Vector3(0, 0.2, SHEET.teeZ);
  } else {
    want = new THREE.Vector3(input.mouseX * 2 - 1, 3.4, SHEET.hackZ + 6.4);
    look = new THREE.Vector3((input.mouseX - 0.5) * 3, 0, -4);
  }
  const k = state.pose ? 1 : 1 - Math.exp(-dt * 3.2);
  camPos.lerp(want, k);
  camTarget.lerp(look, k);
  camera.position.copy(camPos);
  camera.lookAt(camTarget);
}

// ---------- poses for screenshots ----------

function setupPose(pose) {
  state.pose = pose;
  clearStones();
  card.classList.add('hidden');
  state.end = 3; state.score = [4, 3]; state.hammer = 0;
  state.thrownCount = [5, 5];
  const put = (team, x, z) => {
    const s = makeStone(team, x, z);
    state.stones.push(s); addStoneMesh(s); return s;
  };
  if (pose === 'cover') {
    // Elevated down the sheet: house big in frame, both teams clustered,
    // a Crimson stone gliding in with sweepers and a brush trail behind it.
    put(0, 0.28, -13.5); put(1, -0.62, -12.8); put(0, 1.05, -13.95);
    put(1, -1.25, -13.7); put(1, 0.6, -14.75); put(0, -0.35, -11.85);
    put(1, 0.75, -10.35); put(0, 1.35, -11.2);
    const hero = put(0, -0.55, -10.15);
    state.thrown = hero; state.thrownBy = 0; state.phase = 'travel';
    state.sweeping = 0.95;
    for (let i = 0; i < 30; i++) {
      const t = i / 29;
      trail.add(-0.55 - Math.sin(t * 2.4) * 0.4, -10.15 + t * 8.6, 0.95);
    }
    placeSweepers(hero, 0.95, 1.2);
    camPos.set(4.9, 7.6, -1.6);
    camTarget.set(-0.35, 0, -12.6);
    hud.say('Draw to the button!', 99);
  } else if (pose === 'aim') {
    put(1, 0.3, -13.4); put(0, -0.7, -12.9); put(1, -0.1, -10.2); put(0, 0.8, -14.3);
    state.phase = 'charge'; state.power = 0.44; state.curl = 0.8; state.turn = 0;
    state.thrownCount = [3, 3];
    const sim = simulate(state.stones, { team: 0, angle: -0.012, speed: 3.0 + 0.44 * 4.6, curl: 0.8 });
    dots.show(sim.path, 0.85);
    const preview = put(0, 0, SHEET.hackZ);
    preview.live = true;
    camPos.set(1.15, 2.9, SHEET.hackZ + 4.6);
    camTarget.set(-0.2, 0, -6);
    hud.say('Gold sits shot — draw around the guard', 99);
  } else if (pose === 'house') {
    put(0, 0.22, -13.35); put(1, -0.5, -12.85); put(0, 0.85, -13.8);
    put(1, -1.3, -13.5); put(0, -0.15, -11.7); put(1, 0.45, -14.8);
    put(1, 1.45, -12.6); put(0, -0.9, -14.5);
    state.phase = 'settle'; state.turn = 0;
    state.cameraMode = 1;
    camPos.set(0, 15.5, SHEET.teeZ + 6.8);
    camTarget.set(0, 0, SHEET.teeZ - 1.5);
    hud.say('Crimson counts two — for now', 99);
  } else if (pose === 'result') {
    put(0, 0.18, -13.3); put(1, -0.75, -12.7); put(0, 0.7, -13.75);
    put(1, -1.4, -13.9); put(0, -0.3, -12.2);
    state.phase = 'card';
    state.endScores = [[2, 0], [0, 1], [2, 0]];
    camPos.set(4.2, 5.2, -4.5);
    camTarget.set(0, 0, SHEET.teeZ);
    showCard(`
      <div class="kicker">End 3 complete</div>
      <h2>CRIMSON scores 2!</h2>
      <div class="big-score"><span class="red">4</span> — <span class="gold">3</span></div>
      ${scoreTable()}
      <div class="row"><button class="primary">Start end 4</button></div>
    `);
  }
  syncMeshes(0);
  updateCamera(1);
  renderer.render(scene, camera);
  hud.draw(state);
  window.__poseReady = true;
}

function placeSweepers(stone, sweeping, phase) {
  const team = stone.team;
  const pair = [sweepers[team], sweeperB];
  pair.forEach((fig, i) => {
    fig.visible = true;
    const side = i === 0 ? -1 : 1;
    fig.position.set(stone.x + side * 0.62, Math.abs(Math.sin(phase * 7 + i * 2)) * 0.05, stone.z - 0.55);
    fig.rotation.y = Math.PI + side * 0.18;
    const broom = fig.userData.broom;
    const scrub = sweeping > 0.15 ? Math.sin(phase * 16 + i * 3) * 0.22 : 0;
    broom.rotation.y = scrub;
    broom.position.x = scrub * 0.4;
  });
}

function syncMeshes(dt) {
  for (const s of state.stones) {
    const mesh = state.meshes.get(s);
    if (!mesh) continue;
    mesh.position.set(s.x, 0, s.z);
    mesh.rotation.y = s.spin;
    mesh.visible = s.live;
  }
}

// ---------- main loop ----------

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (state.pose) return;
  state.time += dt;
  arena.sparkle.rotation.y = state.time * 0.004;

  if (state.phase === 'aim' || state.phase === 'charge') {
    state.curl = Math.max(-1, Math.min(1, state.curl + input.curlKeys(dt)));
    if (state.phase === 'charge') {
      state.power += state.chargeDir * dt * 0.62;
      if (state.power >= 1) { state.power = 1; state.chargeDir = -1; }
      if (state.power <= 0) { state.power = 0; state.chargeDir = 1; }
    }
    const speed = 3.0 + (state.phase === 'charge' ? state.power : 0.42) * 4.6;
    const sim = simulate(state.stones, {
      team: 0, angle: input.aimAngle(state.aimFine), speed, curl: state.curl,
    });
    dots.show(sim.path, DIFFICULTY[state.difficulty].preview);
  } else if (state.phase === 'aiThink') {
    state.aiTimer -= dt;
    dots.hide();
    if (state.aiTimer <= 0) throwStone(1, state.aiShot);
  } else if (state.phase === 'travel') {
    const thrown = state.thrown;
    // Sweeping: the player works the brooms; the AI sweeps when its stone
    // is dying short of the house.
    if (state.thrownBy === 0) {
      state.sweeping = input.sweepLevel(dt);
    } else {
      const dying = thrown && thrown.z > SHEET.hogZ && speedOf(thrown) < 2.1;
      state.sweeping = dying ? 0.85 : 0.25;
    }
    const events = stepStones(state.stones, dt * PHYS.timeScale, thrown, state.sweeping);
    for (const ev of events) {
      state.contacted = true;
      audio.clack(0.35 + ev.strength * 0.65);
      if (ev.strength > 0.45) hud.say('TAKEOUT!', 1.8);
    }
    if (thrown && thrown.live) {
      audio.setRumble(speedOf(thrown) * 0.055);
      audio.setSweep(state.sweeping);
      if (state.sweeping > 0.15) trail.add(thrown.x, thrown.z + 0.4, state.sweeping);
      placeSweepers(thrown, state.sweeping, state.time);
    }
    if (!anyMoving(state.stones)) {
      // A beat to admire the result before the next throw.
      state.phase = 'settle';
      state.aiTimer = 0.85;
    }
  } else if (state.phase === 'settle') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) resolveThrow();
  }

  syncMeshes(dt);
  updateCamera(dt);
  renderer.render(scene, camera);
  hud.draw(state);
}

if (state.pose) setupPose(state.pose);
else showTitle();
requestAnimationFrame(frame);

// Test hooks for the headless smoke test.
window.__game = { state, startMatch, throwStone, simulate };
