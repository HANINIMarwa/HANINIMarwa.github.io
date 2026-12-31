import * as THREE from 'three';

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
    return { day: SUN, night: lit ? (crater ? MOON_SHADE : MOON) : '#5a4064' };
  }
  return RINGS.find((ring) => distance <= ring.radius + 0.3);
}

export function createSky() {
  const cells = [];
  const edge = Math.ceil(RINGS.at(-1).radius);
  for (let x = -edge; x <= edge; x++) {
    for (let y = -edge; y <= edge; y++) {
      const colors = cellColors(x, y);
      if (colors) {
        cells.push({ x, y, day: new THREE.Color(colors.day), night: new THREE.Color(colors.night) });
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

  const group = new THREE.Group();
  group.name = 'sky';
  group.add(disc);

  const color = new THREE.Color();
  return {
    group,
    /** 0 = sunset, 1 = night */
    setNight(night) {
      cells.forEach((cell, i) => disc.setColorAt(i, color.lerpColors(cell.day, cell.night, night)));
      disc.instanceColor.needsUpdate = true;
    },
  };
}
