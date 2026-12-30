// The arena: pebbled ice with painted house, boards, crowd, hanging
// scoreboard and spotlights. Everything is procedural — canvas textures
// and simple geometry — so the game ships as plain files.

import * as THREE from 'three';
import { SHEET } from './config.js';

const ICE_W = 9.5, ICE_L = 46; // drawn ice, wider than the playing sheet

function iceTexture() {
  const W = 640, H = 3072;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const px = x => (x / ICE_W + 0.5) * W;
  const pz = z => (z / ICE_L + 0.5) * H;
  const sx = W / ICE_W, sz = H / ICE_L;

  // Base ice: pale blue-white with a soft centre sheen.
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#c9dcee'); grad.addColorStop(0.5, '#eef6fd'); grad.addColorStop(1, '#c4daee');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);

  // Pebble: thousands of tiny frost speckles.
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,180,215,0.35)';
    g.beginPath(); g.arc(x, y, Math.random() * 1.6 + 0.4, 0, 7); g.fill();
  }
  // Skate scuffs along the sheet.
  g.strokeStyle = 'rgba(160,190,225,0.18)'; g.lineWidth = 2;
  for (let i = 0; i < 130; i++) {
    const x = Math.random() * W, y = Math.random() * H, l = 30 + Math.random() * 130;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 14, y + l); g.stroke();
  }

  const ring = (r, fill) => {
    g.fillStyle = fill;
    g.beginPath(); g.ellipse(px(0), pz(SHEET.teeZ), r * sx, r * sz, 0, 0, 7); g.fill();
  };
  // The house, painted under the ice: blue 12-foot, white, red 4-foot, button.
  ring(SHEET.houseR, '#1c5fb8');
  ring(SHEET.ring8, '#f4f9ff');
  ring(SHEET.ring4, '#d83a34');
  ring(SHEET.buttonR, '#f4f9ff');

  const line = (z, color, w) => {
    g.fillStyle = color;
    g.fillRect(px(-SHEET.width / 2), pz(z) - w / 2, SHEET.width * sx, w);
  };
  line(SHEET.hogZ, '#d83a34', 9);            // far hog line
  line(SHEET.teeZ, 'rgba(28,60,110,0.55)', 3); // tee line
  line(SHEET.backZ, 'rgba(28,60,110,0.55)', 3);
  line(6.8, '#d83a34', 9);                   // near hog line
  // Centre line and side lines.
  g.fillStyle = 'rgba(28,60,110,0.4)';
  g.fillRect(px(0) - 1.5, 0, 3, H);
  g.fillRect(px(-SHEET.width / 2) - 2, 0, 4, H);
  g.fillRect(px(SHEET.width / 2) - 2, 0, 4, H);
  // Hack marks.
  g.fillStyle = '#274b73';
  g.fillRect(px(-0.32), pz(SHEET.hackZ + 0.55), 0.2 * sx, 0.5 * sz);
  g.fillRect(px(0.12), pz(SHEET.hackZ + 0.55), 0.2 * sx, 0.5 * sz);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function crowdTexture() {
  const W = 1024, H = 256;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#101c30'; g.fillRect(0, 0, W, H);
  const palette = ['#93a9c4', '#7d94b4', '#667fa0', '#b08a78', '#9c443c', '#b3923f', '#49688e', '#a8b4c2'];
  for (let row = 0; row < 16; row++) {
    const y = 8 + row * 15.5;
    g.fillStyle = row % 2 ? '#101f36' : '#13263f';
    g.fillRect(0, y + 5, W, 11);
    for (let x = 4; x < W; x += 9) {
      if (Math.random() < 0.16) continue;
      g.fillStyle = palette[(Math.random() * palette.length) | 0];
      g.beginPath(); g.arc(x + Math.random() * 3, y + Math.random() * 2, 2.6, 0, 7); g.fill();
      g.fillRect(x - 2.4, y + 2.4, 5.2, 5.5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function bannerTexture(text, bg, fg) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = fg; g.font = '800 64px "Segoe UI", Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildArena(scene) {
  const group = new THREE.Group();

  const ice = new THREE.Mesh(
    new THREE.PlaneGeometry(ICE_W, ICE_L),
    new THREE.MeshStandardMaterial({ map: iceTexture(), roughness: 0.32, metalness: 0.05 }),
  );
  ice.rotation.x = -Math.PI / 2;
  ice.receiveShadow = true;
  group.add(ice);

  // Apron and boards around the sheet.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 58),
    new THREE.MeshStandardMaterial({ color: 0x1a2c47, roughness: 0.9 }),
  );
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.03;
  group.add(apron);

  const boardMat = new THREE.MeshStandardMaterial({ color: 0xf2f6fb, roughness: 0.6 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xd83a34, roughness: 0.6 });
  for (const side of [-1, 1]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.85, 46), boardMat);
    board.position.set(side * 3.6, 0.42, 0);
    group.add(board);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 46), stripeMat);
    stripe.position.set(side * 3.6, 0.78, 0);
    group.add(stripe);
  }
  for (const end of [-1, 1]) {
    const board = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.85, 0.18), boardMat);
    board.position.set(0, 0.42, end * 20.5);
    group.add(board);
  }

  // Advertising hoardings along the boards.
  const ads = [
    ['GRANITE & GLORY', '#0d2b52', '#ffffff'],
    ['SWEEP HARD', '#d83a34', '#ffffff'],
    ['BUTTON OR BUST', '#f2b51c', '#3a2a00'],
    ['HURRY! HURRY!', '#1c5fb8', '#ffffff'],
  ];
  ads.forEach(([text, bg, fg], i) => {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(9.5, 1.05),
        new THREE.MeshBasicMaterial({ map: bannerTexture(text, bg, fg) }),
      );
      m.position.set(side * 3.48, 0.45, -16.5 + i * 11);
      m.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
      group.add(m);
    }
  });

  // Crowd stands rising on both sides and behind the house.
  const crowd = crowdTexture();
  crowd.repeat.set(3, 1);
  const standMat = new THREE.MeshBasicMaterial({ map: crowd, color: 0x9fb0c4 });
  for (const side of [-1, 1]) {
    const stand = new THREE.Mesh(new THREE.PlaneGeometry(52, 8), standMat);
    stand.position.set(side * 13, 4.4, 0);
    stand.rotation.y = side < 0 ? Math.PI / 2 - 0.32 : -Math.PI / 2 + 0.32;
    group.add(stand);
  }
  const backStand = new THREE.Mesh(new THREE.PlaneGeometry(24, 7.5), standMat);
  backStand.position.set(0, 3.4, -24.5);
  backStand.rotation.x = -0.18;
  group.add(backStand);

  // Hanging scoreboard over the far end.
  const board = new THREE.Group();
  const cabinet = new THREE.Mesh(
    new THREE.BoxGeometry(7.6, 2.5, 0.35),
    new THREE.MeshStandardMaterial({ color: 0x0a1626, roughness: 0.5 }),
  );
  board.add(cabinet);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(7.3, 2.2),
    new THREE.MeshBasicMaterial({ map: bannerTexture('GRANITE & GLORY  ·  CHAMPIONSHIP CURLING', '#0d2b52', '#ffd34d') }),
  );
  face.position.z = 0.19;
  board.add(face);
  for (const sx of [-2.6, 2.6]) {
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 5),
      new THREE.MeshBasicMaterial({ color: 0x33455e }),
    );
    cable.position.set(sx, 3.7, 0);
    board.add(cable);
  }
  board.position.set(0, 6.4, -19.5);
  group.add(board);

  // Ice sparkle: a slow drift of frost motes in the spotlights.
  const N = 700;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 1] = Math.random() * 5 + 0.2;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 42;
  }
  const sparkleGeo = new THREE.BufferGeometry();
  sparkleGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparkle = new THREE.Points(sparkleGeo, new THREE.PointsMaterial({
    color: 0xcfe6ff, size: 0.045, transparent: true, opacity: 0.55, depthWrite: false,
  }));
  group.add(sparkle);

  scene.add(group);
  return { group, sparkle };
}

export function buildLights(scene) {
  scene.background = new THREE.Color(0x060b16);
  scene.fog = new THREE.Fog(0x0a1424, 34, 78);
  scene.add(new THREE.HemisphereLight(0xdcecfc, 0x24344c, 0.95));
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(7, 15, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -12; key.shadow.camera.right = 12;
  key.shadow.camera.top = 26; key.shadow.camera.bottom = -26;
  key.shadow.camera.far = 45;
  key.shadow.bias = -0.0004;
  scene.add(key);
  // Two arena spots raking down the sheet for drama.
  for (const z of [10, -13]) {
    const spot = new THREE.SpotLight(0xfff2d8, 260, 60, 0.62, 0.55, 1.6);
    spot.position.set(0, 13, z + 6);
    spot.target.position.set(0, 0, z - 4);
    scene.add(spot, spot.target);
  }
}
