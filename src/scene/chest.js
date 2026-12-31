import * as THREE from 'three';
import { createGlow } from './lights.js';
import { Voxels } from './voxels.js';

const COLOR = {
  wood: '#8b5a38',
  woodDark: '#6a3f34',
  inside: '#3a2024',
  gold: '#f0b93f',
  lock: '#ffe08a',
  keyhole: '#2a141d',
  paper: '#fff0c9',
  paperEdge: '#e6c79a',
  ink: '#a0705a',
};

const AJAR = 0.24; // hover and focus
const LID_ANGLE = 1.9; // fully open, in radians
const HINGE = { y: 6, z: -4 };

function createBase() {
  const voxels = new Voxels();
  for (let x = -6; x <= 6; x++) {
    for (let y = 0; y <= 5; y++) {
      for (let z = -4; z <= 4; z++) {
        const isWall = Math.abs(x) === 6 || Math.abs(z) === 4 || y === 0;
        if (!isWall && y > 2) continue; // hollow
        const isBand = Math.abs(x) === 6 || Math.abs(x) === 3;
        voxels.set(x, y, z, !isWall ? 'inside' : isBand ? 'gold' : y % 3 === 2 ? 'woodDark' : 'wood');
      }
    }
  }
  return voxels.toMesh(COLOR);
}

/** The lid turns around its back edge, so it is modelled from there. */
function createLid() {
  const voxels = new Voxels();
  for (let x = -6; x <= 6; x++) {
    for (let y = 0; y <= 3; y++) {
      const inset = [0, 0, 1, 2][y];
      for (let z = inset; z <= 8 - inset; z++) {
        const isBand = Math.abs(x) === 6 || Math.abs(x) === 3;
        voxels.set(x, y, z, isBand ? 'gold' : y === 0 ? 'woodDark' : 'wood');
      }
    }
  }
  // The golden lock hangs from the lid, over the front of the chest
  for (let x = -1; x <= 1; x++) for (let y = -2; y <= 1; y++) voxels.set(x, y, 9, 'lock');
  voxels.set(0, -1, 9, 'keyhole');
  return voxels.toMesh(COLOR, { flatShaded: ['lock', 'keyhole'] });
}

function createScroll() {
  const voxels = new Voxels();
  for (let x = -3; x <= 3; x++) {
    for (let y = 1; y <= 9; y++) {
      const isLine = y % 2 === 0 && Math.abs(x) <= (y === 2 ? 0 : 2);
      voxels.set(x, y, 0, isLine ? 'ink' : 'paper');
    }
  }
  // Rolled ends
  for (let x = -4; x <= 4; x++) {
    for (const y of [0, 10]) {
      for (const z of [0, 1]) voxels.set(x, y, z, Math.abs(x) === 4 ? 'paperEdge' : 'paper');
    }
  }
  return voxels.toMesh(COLOR, { flatShaded: ['paper', 'ink', 'paperEdge'] });
}

/** Treasure chest that holds the CV. `update()` moves it towards its current state. */
export function createChest() {
  const group = new THREE.Group();
  group.name = 'chest';

  const base = createBase();
  const lid = createLid();
  lid.position.set(0, HINGE.y, HINGE.z);
  base.castShadow = lid.castShadow = true;

  const scroll = createScroll();
  const treasure = new THREE.Mesh(
    new THREE.BoxGeometry(11, 1, 7),
    new THREE.MeshBasicMaterial({ color: '#ffd873' }),
  );
  treasure.position.y = 3.5;

  const light = new THREE.PointLight('#ffd594', 0, 50, 2);
  light.position.set(0, 10, 9);
  const glow = createGlow(30);
  glow.position.set(0, 8, 0);

  // Easier to point at than the chest itself
  const target = new THREE.Mesh(
    new THREE.BoxGeometry(15, 12, 11),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  target.position.y = 5;
  group.add(base, lid, treasure, scroll, light, glow, target);

  let isOpen = false;
  let isHighlighted = false;
  let lidAmount = 0;
  let scrollAmount = 0;

  return {
    group,
    target,
    setOpen(value) {
      isOpen = value;
    },
    setHighlighted(value) {
      isHighlighted = value;
    },
    /** `delta` in seconds; Infinity jumps straight to the final state. */
    update(delta, time = 0) {
      const lidTarget = isOpen ? 1 : isHighlighted ? AJAR : 0;
      lidAmount += (lidTarget - lidAmount) * (1 - Math.exp(-9 * delta));
      // The scroll waits for the lid on the way up, and leaves first on the way down
      const scrollTarget = isOpen && lidAmount > 0.6 ? 1 : 0;
      scrollAmount += (scrollTarget - scrollAmount) * (1 - Math.exp(-(isOpen ? 5 : 14) * delta));

      lid.rotation.x = -LID_ANGLE * lidAmount;
      treasure.visible = lidAmount > 0.01;
      const shine = Math.min(1, lidAmount * 2.2);
      light.intensity = 90 * shine;
      glow.material.opacity = 0.65 * shine;
      glow.visible = shine > 0.01;

      scroll.visible = scrollAmount > 0.02;
      scroll.position.y = 1 + 9 * scrollAmount + 0.4 * scrollAmount * Math.sin(time * 1.7);
      scroll.scale.setScalar(0.4 + 0.6 * scrollAmount);
    },
  };
}
