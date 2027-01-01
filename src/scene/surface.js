import * as THREE from 'three';

/** A block of small cells. Each one is empty, or belongs to a part and has a colour. */
export class Grid {
  /** `min` and `max` are the corners in scene units, `size` is the side of a cell. */
  constructor(min, max, size) {
    this.min = min;
    this.size = size;
    // Two empty cells all around, so that neighbours can always be read
    this.n = max.map((value, i) => Math.round((value - min[i]) / size) + 4);
    this.parts = new Uint8Array(this.n[0] * this.n[1] * this.n[2]);
    this.colors = new Uint32Array(this.parts.length);
  }

  index(i, j, k) {
    return i + this.n[0] * (j + this.n[1] * k);
  }

  /** Calls `paint(x, y, z)` with the centre of each cell; it returns [part, color] or null. */
  fill(paint) {
    const { n, min, size } = this;
    for (let k = 2; k < n[2] - 2; k++)
      for (let j = 2; j < n[1] - 2; j++)
        for (let i = 2; i < n[0] - 2; i++) {
          const cell = paint(
            min[0] + (i - 1.5) * size, min[1] + (j - 1.5) * size, min[2] + (k - 1.5) * size,
          );
          if (!cell) continue;
          this.parts[this.index(i, j, k)] = cell[0];
          this.colors[this.index(i, j, k)] = cell[1];
        }
  }
}

const AXES = [[1, 2], [2, 0], [0, 1]]; // for each normal axis, the two axes of the face

/**
 * Skin of a grid, one geometry per part. Outer edges are rounded so that they catch the
 * light. Flat areas have no edge at all, so no grid shows on them.
 * `bevel` is a share of the cell size (0 to 0.5), `shade` darkens the hollows.
 */
export function buildSurfaces(grid, { bevel = 0.35, shade = 0.5 } = {}) {
  const { n, parts, colors, size, min } = grid;
  const strideOf = [1, n[0], n[0] * n[1]];
  const corners = new Map();

  /** Round position and normal of a point where several cells meet. */
  function roundOff(cells, offsets) {
    let filled = 0;
    const sum = [0, 0, 0];
    const seen = new Set();
    cells.forEach((cell, a) => {
      if (!parts[cell]) return;
      filled++;
      cells.forEach((other, b) => {
        if (parts[other]) return;
        const d = [0, 1, 2].map((axis) => offsets[b][axis] - offsets[a][axis]);
        if (Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) !== 1) return;
        const key = d[0] + 3 * d[1] + 9 * d[2];
        if (seen.has(key)) return;
        seen.add(key);
        d.forEach((value, axis) => (sum[axis] += value));
      });
    });
    const length = Math.hypot(...sum) || 1;
    const side = Math.sign(filled - cells.length / 2); // -1 on a ridge, 1 in a hollow
    return {
      flat: seen.size === 1,
      normal: sum.map((value) => value / length),
      move: sum.map((value) => side * bevel * (value - value / length)),
    };
  }

  function corner(i, j, k) {
    const id = grid.index(i, j, k);
    let point = corners.get(id);
    if (point) return point;
    const cells = [];
    const offsets = [];
    for (let c = 0; c < 2; c++) for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      cells.push(id - (1 - a) - (1 - b) * strideOf[1] - (1 - c) * strideOf[2]);
      offsets.push([a, b, c]);
    }
    point = roundOff(cells, offsets);
    let filled = 0;
    for (let c = -2; c < 2; c++) for (let b = -2; b < 2; b++) for (let a = -2; a < 2; a++) {
      if (parts[id + a + b * strideOf[1] + c * strideOf[2]]) filled++;
    }
    point.light = 1 - shade * Math.max(0, filled / 64 - 0.5) * 2;
    corners.set(id, point);
    return point;
  }

  function edge(p, axis) {
    const [u, v] = AXES[axis];
    const id = grid.index(...p);
    const offsets = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => {
      const offset = [0, 0, 0];
      offset[u] = a;
      offset[v] = b;
      return offset;
    });
    return roundOff(offsets.map((o) => id - (1 - o[u]) * strideOf[u] - (1 - o[v]) * strideOf[v]), offsets);
  }

  const buffers = new Map();
  const color = new THREE.Color();
  const linear = new Map();
  const steps = [0, bevel, 1 - bevel, 1];

  function addFace(part, hex, cell, axis, sign) {
    if (!buffers.has(part)) buffers.set(part, { position: [], normal: [], color: [], uv: [], index: [] });
    const out = buffers.get(part);
    if (!linear.has(hex)) linear.set(hex, color.set(hex).toArray());
    const rgb = linear.get(hex);
    const [u, v] = AXES[axis];
    const base = [...cell];
    if (sign > 0) base[axis]++;
    const at = (a, b) => {
      const p = [...base];
      p[u] += a;
      p[v] += b;
      return p;
    };
    const four = [corner(...at(0, 0)), corner(...at(1, 0)), corner(...at(0, 1)), corner(...at(1, 1))];
    const isFlat = four.every((point) => point.flat);
    const range = isFlat ? [0, 3] : [0, 1, 2, 3];
    const edges = isFlat ? null : [edge(at(0, 0), u), edge(at(0, 1), u), edge(at(0, 0), v), edge(at(1, 0), v)];
    const faceNormal = [0, 0, 0];
    faceNormal[axis] = sign;
    const first = out.position.length / 3;

    for (const b of range) for (const a of range) {
      const s = steps[a];
      const t = steps[b];
      const onU = a === 0 || a === 3;
      const onV = b === 0 || b === 3;
      let round = null;
      if (onU && onV) round = four[(a ? 1 : 0) + (b ? 2 : 0)];
      else if (onV) round = edges[b ? 1 : 0];
      else if (onU) round = edges[a ? 3 : 2];

      const p = [...base];
      p[u] += s;
      p[v] += t;
      out.uv.push(p[u] * size, p[v] * size);
      let normal = faceNormal;
      if (round) {
        for (let i = 0; i < 3; i++) p[i] += round.move[i];
        if (round.normal[axis] * sign > 0.1) normal = round.normal;
      }
      for (let i = 0; i < 3; i++) out.position.push(min[i] + (p[i] - 2) * size);
      out.normal.push(...normal);
      const light =
        (four[0].light * (1 - s) + four[1].light * s) * (1 - t) +
        (four[2].light * (1 - s) + four[3].light * s) * t;
      out.color.push(rgb[0] * light, rgb[1] * light, rgb[2] * light);
    }

    const width = range.length;
    for (let b = 0; b < width - 1; b++) for (let a = 0; a < width - 1; a++) {
      const q = first + b * width + a;
      if (sign > 0) out.index.push(q, q + 1, q + width, q + 1, q + width + 1, q + width);
      else out.index.push(q, q + width, q + 1, q + 1, q + width, q + width + 1);
    }
  }

  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const id = grid.index(i, j, k);
    if (!parts[id]) continue;
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      if (!parts[id + sign * strideOf[axis]]) addFace(parts[id], colors[id], [i, j, k], axis, sign);
    }
  }

  const geometries = new Map();
  for (const [part, out] of buffers) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(out.color, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
    geometry.setIndex(out.index);
    geometries.set(part, geometry);
  }
  return geometries;
}

/**
 * Skin of a grid where the cells melt into each other, for the hair: the steps between
 * cells disappear, while anything wider than about two cells keeps its relief.
 */
export function buildSmoothSurface(grid, { passes = 4, shade = 0.5 } = {}) {
  const { n, parts, colors, size, min } = grid;
  const strideOf = [1, n[0], n[0] * n[1]];
  const ids = new Map();
  const points = [];
  const tints = [];
  const index = [];
  const color = new THREE.Color();
  const linear = new Map();

  const vertex = (i, j, k, rgb) => {
    const id = grid.index(i, j, k);
    let at = ids.get(id);
    if (at === undefined) {
      at = points.length / 3;
      ids.set(id, at);
      points.push(i, j, k);
      tints.push(0, 0, 0, 0);
    }
    for (let c = 0; c < 3; c++) tints[at * 4 + c] += rgb[c];
    tints[at * 4 + 3]++;
    return at;
  };

  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const id = grid.index(i, j, k);
    if (!parts[id]) continue;
    for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
      if (parts[id + sign * strideOf[axis]]) continue;
      if (!linear.has(colors[id])) linear.set(colors[id], color.set(colors[id]).toArray());
      const rgb = linear.get(colors[id]);
      const [u, v] = AXES[axis];
      const base = [i, j, k];
      if (sign > 0) base[axis]++;
      const quad = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => {
        const p = [...base];
        p[u] += a;
        p[v] += b;
        return vertex(...p, rgb);
      });
      if (sign < 0) quad.reverse();
      index.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    }
  }

  const count = points.length / 3;
  const light = new Float32Array(count);
  for (const [id, at] of ids) {
    let filled = 0;
    for (let c = -2; c < 2; c++) for (let b = -2; b < 2; b++) for (let a = -2; a < 2; a++) {
      if (parts[id + a + b * strideOf[1] + c * strideOf[2]]) filled++;
    }
    light[at] = 1 - shade * Math.max(0, filled / 64 - 0.5) * 2;
  }

  const rgb = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) {
    const at = Math.floor(i / 3);
    rgb[i] = (tints[at * 4 + (i % 3)] / tints[at * 4 + 3]) * light[at];
  }

  /** Moves every value towards the average of its neighbours (away from it if negative). */
  function relax(values, amount) {
    const sum = new Float32Array(count * 3);
    const links = new Uint16Array(count);
    for (let q = 0; q < index.length; q += 6) {
      const quad = [index[q], index[q + 1], index[q + 2], index[q + 5]];
      for (let a = 0; a < 4; a++) {
        const from = quad[a];
        const to = quad[(a + 1) % 4];
        for (let c = 0; c < 3; c++) {
          sum[from * 3 + c] += values[to * 3 + c];
          sum[to * 3 + c] += values[from * 3 + c];
        }
        links[from]++;
        links[to]++;
      }
    }
    return values.map((value, i) => value + amount * (sum[i] / links[Math.floor(i / 3)] - value));
  }

  // Forward, then a little back, so that the volume stays the same
  let position = Float32Array.from(points);
  for (let pass = 0; pass < passes; pass++) position = relax(relax(position, 0.6), -0.35);
  let soft = rgb;
  for (let pass = 0; pass < 7; pass++) soft = relax(soft, 0.6);

  const geometry = new THREE.BufferGeometry();
  for (let i = 0; i < count * 3; i++) position[i] = min[i % 3] + (position[i] - 2) * size;
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(soft, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
