import * as THREE from 'three';
import { Voxels, random } from './voxels.js';

// The island uses bigger voxels than the character: 1 cell = 2 character voxels.
const CELL = 2;
const RADIUS_X = 20;
const RADIUS_Z = 15;

const COLOR = {
  dune: '#d77f5a',
  duneMid: '#c66c51',
  sand: '#b55a48',
  rock1: '#9a4a41',
  rock2: '#7d3b3c',
  rock3: '#612f38',
};

// x, z, spread in x, spread in z, height; all in cells
const DUNES = [
  [-11, -7, 9, 5.5, 7.5],
  [12, -6, 7.5, 5, 5.5],
  [14, 7, 4, 3, 2.2],
  [-15, 6, 3.5, 3, 1.6],
];

// Flat places kept free of dunes: x, z, inner and outer radius, in cells
const CLEARINGS = [
  [0, 0, 6, 11], // where she stands
  [7.5, 7.5, 4.5, 6.5], // the chest
];

// Small white sparkles around her, as on the avatar (in character voxels)
const SPARKLES = [
  [-9, 17, 13], [8, 16, 12], [-15, 13, 12], [15, 11, 14], [-24, 20, 4], [29, 15, 6],
  [-22, 31, 6], [-30, 25, -10], [25, 10, 12], [-13, 5, 20], [6, 22, -20], [-10, 34, -19],
];

function duneLevel(x, z, distance) {
  let height = 0;
  for (const [cx, cz, sx, sz, h] of DUNES) {
    height += h * Math.exp(-(((x - cx) / sx) ** 2) - ((z - cz) / sz) ** 2);
  }
  let clearing = 1;
  for (const [cx, cz, inner, outer] of CLEARINGS) {
    clearing *= THREE.MathUtils.smoothstep(Math.hypot(x - cx, z - cz), inner, outer);
  }
  const shore = 1 - distance ** 5; // slope down to the edge instead of a cliff
  return Math.round(height * clearing * shore);
}

export function createIsland() {
  const voxels = new Voxels();
  for (let x = -RADIUS_X; x <= RADIUS_X; x++) {
    for (let z = -RADIUS_Z; z <= RADIUS_Z; z++) {
      const angle = Math.atan2(z / RADIUS_Z, x / RADIUS_X);
      const coast = 0.94 + 0.05 * Math.sin(angle * 5 + 1) + 0.03 * Math.sin(angle * 9);
      const distance = Math.hypot(x / RADIUS_X, z / RADIUS_Z) / coast;
      if (distance > 1) continue;

      const top = duneLevel(x, z, distance);
      for (let y = 0; y < top; y++) {
        voxels.set(x, y, z, y === 0 ? 'duneMid' : 'dune');
      }
      // The rock below narrows to a few uneven points
      const depth = 1 + Math.round(8 * (1 - distance ** 1.6) * (0.75 + 0.5 * random(x >> 1, z >> 1)));
      for (let i = 1; i <= depth; i++) {
        voxels.set(x, -i, z, i <= 1 ? 'sand' : i <= 3 ? 'rock1' : i <= 5 ? 'rock2' : 'rock3');
      }
    }
  }

  const ground = voxels.toMesh(COLOR, { size: CELL });
  ground.castShadow = true;
  ground.receiveShadow = true;

  const sparkles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    SPARKLES.length,
  );
  sparkles.name = 'sparkles';
  const matrix = new THREE.Matrix4();
  SPARKLES.forEach((position, i) => sparkles.setMatrixAt(i, matrix.makeTranslation(...position)));

  const island = new THREE.Group();
  island.name = 'island';
  island.add(ground, sparkles);
  return island;
}
