import * as THREE from 'three';
import { LAYER } from './studio.js';
import { random } from './voxels.js';

// The sky stays behind her when the island turns.
const CELL = 2;
const CENTER = [18, 27, -48];
const SUN_RADIUS = 8.4;

// The sun is almost the colour of the page, so stepped rings of sunset sky set it off.
// By night the same rings become a faint glow that detaches her dark hair from the page.
const RINGS = [
  { radius: 11.4, day: '#f7b98d', night: '#4d3555' },
  { radius: 14, day: '#facaa3', night: '#3f2a48' },
  { radius: 16.6, day: '#fdddc2', night: '#30203a' },
];
const SUN = '#ffebc2';
const MOON = '#f3ecff';
const MOON_SHADE = '#d6cbe8';
const CRATERS = [[4, -5, 1.5], [6.5, 1, 1.2], [2.5, -7.5, 0.8]];

function cellColors(x, y) {
  const distance = Math.hypot(x, y);
  if (distance <= SUN_RADIUS + 0.3) {
    // The moon is the same disc minus another disc: a crescent.
    const lit = Math.hypot(x + 4.5, y - 3) > SUN_RADIUS - 0.5;
    const crater = CRATERS.some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= r);
    return { isMoon: lit, day: SUN, night: lit ? (crater ? MOON_SHADE : MOON) : '#5a4064' };
  }
  return RINGS.find((ring) => distance <= ring.radius + 0.3);
}

function createStars() {
  const count = 90;
  const stars = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: '#fff3dc', transparent: true, depthWrite: false }),
    count,
  );
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const x = (random(i, 1) - 0.5) * 340;
    const y = -30 + random(i, 2) * 112;
    const size = 0.5 + 0.9 * random(i, 3) ** 2;
    matrix.makeScale(size, size, 1).setPosition(x, y, -62);
    stars.setMatrixAt(i, matrix);
  }
  stars.renderOrder = -1;
  return stars;
}

export function createSky() {
  const cells = [];
  const edge = Math.ceil(RINGS.at(-1).radius);
  for (let x = -edge; x <= edge; x++) {
    for (let y = -edge; y <= edge; y++) {
      const colors = cellColors(x, y);
      if (colors) {
        cells.push({ x, y, isMoon: colors.isMoon, day: new THREE.Color(colors.day), night: new THREE.Color(colors.night) });
      }
    }
  }

  const disc = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(CELL, CELL),
    new THREE.MeshBasicMaterial(),
    cells.length,
  );
  const matrix = new THREE.Matrix4();
  cells.forEach(({ x, y }, i) => disc.setMatrixAt(i, matrix.makeTranslation(x * CELL, y * CELL, 0)));
  disc.position.set(...CENTER);

  // The lit part of the moon once more, only seen by the bloom
  const lit = cells.filter((cell) => cell.isMoon);
  const halo = new THREE.InstancedMesh(
    disc.geometry, new THREE.MeshBasicMaterial({ color: '#b9a8e0' }), lit.length,
  );
  lit.forEach(({ x, y }, i) => halo.setMatrixAt(i, matrix.makeTranslation(x * CELL, y * CELL, 0)));
  halo.position.copy(disc.position);
  halo.layers.set(LAYER.glow);

  const stars = createStars();
  const group = new THREE.Group();
  group.name = 'sky';
  group.add(stars, disc, halo);

  const color = new THREE.Color();
  return {
    group,
    /** 0 = sunset, 1 = night */
    setNight(night) {
      cells.forEach((cell, i) => disc.setColorAt(i, color.lerpColors(cell.day, cell.night, night)));
      disc.instanceColor.needsUpdate = true;
      stars.material.opacity = night;
      stars.visible = night > 0;
      halo.visible = night > 0;
      halo.material.color.set('#b9a8e0').multiplyScalar(night);
    },
  };
}
