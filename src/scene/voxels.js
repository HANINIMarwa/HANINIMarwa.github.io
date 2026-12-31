import * as THREE from 'three';

/** Repeatable pseudo-random number in [0, 1), so the scene is the same on every visit. */
export function random(a, b = 0) {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/** A set of coloured voxels on an integer grid, drawn as one InstancedMesh. */
export class Voxels {
  constructor() {
    this.map = new Map();
  }

  set(x, y, z, color) {
    this.map.set(`${x},${y},${z}`, { x, y, z, color });
  }

  has(x, y, z) {
    return this.map.has(`${x},${y},${z}`);
  }

  isHidden({ x, y, z }) {
    return (
      this.has(x + 1, y, z) && this.has(x - 1, y, z) &&
      this.has(x, y + 1, z) && this.has(x, y - 1, z) &&
      this.has(x, y, z + 1) && this.has(x, y, z - 1)
    );
  }

  /** How buried a voxel is: 0 on a flat surface or an edge, 1 deep in a hollow. */
  hollow({ x, y, z }) {
    let filled = 0;
    for (let dx = -2; dx <= 2; dx++)
      for (let dy = -2; dy <= 2; dy++)
        for (let dz = -2; dz <= 2; dz++) if (this.has(x + dx, y + dy, z + dz)) filled++;
    return Math.max(0, filled - 78) / 47; // a flat surface has 75 of its 125 neighbours filled
  }

  /**
   * Draws only the voxels that can be seen, a little darker in the hollows.
   * `palette` maps colour names to hex values.
   */
  toMesh(palette, { size = 1, flatShaded = [], softShaded = [] } = {}) {
    const visible = [...this.map.values()].filter((voxel) => !this.isHidden(voxel));
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(size, size, size),
      new THREE.MeshLambertMaterial(),
      visible.length,
    );
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    visible.forEach((voxel, i) => {
      const depth = flatShaded.includes(voxel.color) ? 0 : softShaded.includes(voxel.color) ? 0.15 : 0.55;
      matrix.makeTranslation(voxel.x * size, (voxel.y + 0.5) * size, voxel.z * size);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(palette[voxel.color]).multiplyScalar(1 - depth * this.hollow(voxel)));
    });
    return mesh;
  }
}
