// Stone meshes, the two sweepers who chase the thrown stone, and the
// brush trail they polish into the ice behind it.

import * as THREE from 'three';
import { STONE_R, STONE_H, TEAMS } from './config.js';

const granite = new THREE.MeshStandardMaterial({ color: 0x8d99a8, roughness: 0.38, metalness: 0.08 });
const graniteDark = new THREE.MeshStandardMaterial({ color: 0x5d6875, roughness: 0.5 });

export function makeStoneMesh(team) {
  const g = new THREE.Group();
  // Lathe profile: flat running band, rounded shoulders, dished top.
  const pts = [];
  pts.push(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(STONE_R * 0.72, 0));
  pts.push(new THREE.Vector2(STONE_R * 0.97, STONE_H * 0.16));
  pts.push(new THREE.Vector2(STONE_R, STONE_H * 0.42));
  pts.push(new THREE.Vector2(STONE_R * 0.94, STONE_H * 0.74));
  pts.push(new THREE.Vector2(STONE_R * 0.7, STONE_H * 0.94));
  pts.push(new THREE.Vector2(STONE_R * 0.34, STONE_H));
  pts.push(new THREE.Vector2(0.001, STONE_H));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), granite);
  body.castShadow = true;
  g.add(body);
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(STONE_R * 0.995, STONE_R * 0.995, STONE_H * 0.2, 40, 1, true),
    graniteDark,
  );
  band.position.y = STONE_H * 0.42;
  g.add(band);
  // Coloured handle: a gooseneck over a team-coloured disc.
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(STONE_R * 0.52, STONE_R * 0.58, 0.035, 32),
    new THREE.MeshStandardMaterial({ color: TEAMS[team].color, roughness: 0.35 }),
  );
  disc.position.y = STONE_H + 0.012;
  disc.castShadow = true;
  g.add(disc);
  const handleMat = new THREE.MeshStandardMaterial({ color: TEAMS[team].color, roughness: 0.3 });
  const neck = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.021, 10, 20, Math.PI), handleMat);
  neck.position.y = STONE_H + 0.03;
  neck.castShadow = true;
  g.add(neck);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.17, 12), handleMat);
  grip.rotation.z = Math.PI / 2;
  grip.position.y = STONE_H + 0.105;
  grip.castShadow = true;
  g.add(grip);
  return g;
}

// A stylised curler: jacket, head, legs in a lunge, and a broom whose head
// scrubs the ice. `sweepPhase` drives the scrubbing animation.
export function makeSweeper(team) {
  const g = new THREE.Group();
  const jacket = new THREE.MeshStandardMaterial({ color: TEAMS[team].color, roughness: 0.7 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c2735, roughness: 0.8 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xe8b48f, roughness: 0.65 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 6, 14), jacket);
  torso.position.y = 1.02; torso.rotation.x = 0.5; torso.castShadow = true;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16), skin);
  head.position.set(0, 1.42, -0.22); head.castShadow = true;
  g.add(head);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.132, 20, 10, 0, Math.PI * 2, 0, 1.25), dark);
  cap.position.copy(head.position); cap.position.y += 0.015;
  g.add(cap);
  // Lunge legs.
  for (const [x, z, tilt] of [[-0.13, -0.3, -0.7], [0.13, 0.34, 0.85]]) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.52, 5, 10), dark);
    leg.position.set(x, 0.42, z); leg.rotation.x = tilt; leg.castShadow = true;
    g.add(leg);
  }
  // Arms reaching down to the broom.
  for (const x of [-0.2, 0.2]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.44, 5, 10), jacket);
    arm.position.set(x, 0.98, -0.34); arm.rotation.x = 0.95; arm.castShadow = true;
    g.add(arm);
  }
  // Broom: shaft + bright head on the ice in front.
  const broom = new THREE.Group();
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 1.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x2b6cb0, roughness: 0.4 }),
  );
  shaft.rotation.x = 0.72; shaft.position.set(0, 0.62, -0.42);
  broom.add(shaft);
  const headPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.05, 0.11),
    new THREE.MeshStandardMaterial({ color: 0xffd34d, roughness: 0.55 }),
  );
  headPad.position.set(0, 0.035, -0.86);
  headPad.castShadow = true;
  broom.add(headPad);
  g.add(broom);
  g.userData.broom = broom;
  return g;
}

// The polished path sweeping leaves behind the stone: a fading ribbon.
export class BrushTrail {
  constructor(scene, maxPoints = 220) {
    this.max = maxPoints;
    this.points = [];
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(maxPoints * 2 * 3);
    this.alphas = new Float32Array(maxPoints * 2);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    const idx = [];
    for (let i = 0; i < maxPoints - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute float aAlpha; varying float vA;
        void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying float vA;
        void main(){ gl_FragColor = vec4(0.35, 0.65, 1.0, vA * 0.85); }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  clear() { this.points = []; this.rebuild(); }

  add(x, z, strength) {
    const last = this.points[this.points.length - 1];
    if (last && Math.hypot(x - last.x, z - last.z) < 0.16) return;
    this.points.push({ x, z, strength });
    if (this.points.length > this.max) this.points.shift();
    this.rebuild();
  }

  rebuild() {
    const n = this.points.length;
    for (let i = 0; i < this.max; i++) {
      const p = this.points[Math.min(i, Math.max(0, n - 1))] || { x: 0, z: 0, strength: 0 };
      const q = this.points[Math.min(i + 1, Math.max(0, n - 1))] || p;
      let dx = q.x - p.x, dz = q.z - p.z;
      const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      const w = 0.44;
      const fade = n ? (i / Math.max(1, n - 1)) : 0;
      const a = i < n ? p.strength * (0.25 + 0.75 * fade) : 0;
      this.positions.set([p.x - dz * w, 0.012, p.z + dx * w], i * 6);
      this.positions.set([p.x + dz * w, 0.012, p.z - dx * w], i * 6 + 3);
      this.alphas[i * 2] = a; this.alphas[i * 2 + 1] = a;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.aAlpha.needsUpdate = true;
  }
}

// Aim preview: dotted trajectory that fades with distance.
export class TrajectoryDots {
  constructor(scene, max = 90) {
    this.max = max;
    const geo = new THREE.BufferGeometry();
    this.positions = new Float32Array(max * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xff4a2d, size: 0.24, transparent: true, opacity: 0.95, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }

  show(path, fraction = 1) {
    const count = Math.max(2, Math.floor(path.length * fraction));
    for (let i = 0; i < this.max; i++) {
      const p = path[Math.min(i, count - 1)] || { x: 0, z: 0 };
      this.positions.set([p.x, 0.05, p.z], i * 3);
    }
    this.points.geometry.setDrawRange(0, Math.min(count, this.max));
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.visible = true;
  }

  hide() { this.points.visible = false; }
}
