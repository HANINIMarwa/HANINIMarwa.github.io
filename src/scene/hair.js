import * as THREE from 'three';
import { Grid, buildSmoothSurface } from './surface.js';
import { random } from './voxels.js';

const CELL = 0.5; // half a character voxel
const POWER = 2.3; // roundness of the head seen from above
// The head closes in a dome between these two avatar rows
const TOP = 2.2;
const CROWN = 12;
const STREAK = 2.3; // width of a strand in front

// From the outside in: number of strands, distance from the centre, first and last tip row
const LAYERS = [
  { strands: 26, shell: 1.045, tips: [25, 34] },
  { strands: 23, shell: 0.985, tips: [33, 41] },
  { strands: 19, shell: 0.92, tips: [39, 47] },
];

// Dark to light browns; the last two are the caramel highlights
const BROWNS = ['#2c171a', '#3a2124', '#472a2b', '#573634', '#74472f', '#96613a'].map(
  (hex) => new THREE.Color(hex),
);
const mixed = new THREE.Color();

/** `tone` from 0 (darkest) to 5 (caramel) */
function brown(tone) {
  const t = THREE.MathUtils.clamp(tone, 0, BROWNS.length - 1.001);
  return mixed.lerpColors(BROWNS[Math.floor(t)], BROWNS[Math.floor(t) + 1], Math.round((t % 1) * 12) / 12).getHex();
}

/**
 * Hair built on a finer grid than the body. In front, strands follow the caramel streaks of
 * the avatar. Behind, three layers of strands with different lengths overlap each other.
 */
export function addHair(group, material, { rows, firstRow, groundRow, front, back }) {
  const { lerp, clamp, smoothstep } = THREE.MathUtils;
  const soften = (list) => list.map((value, i) => ((list[i - 1] ?? value) + 2 * value + (list[i + 1] ?? value)) / 4);
  const sample = (list, row) => {
    const at = clamp(row - firstRow, 0, list.length - 1);
    const i = Math.floor(at);
    return lerp(list[i], list[Math.min(i + 1, list.length - 1)], at - i);
  };
  const widths = rows.map((row) => 18 - row.search(/\S/));
  while (widths.length < back.length) widths.push(10);
  const outline = { width: soften(widths), front: soften(front), back: soften(soften(back)) };
  const extent = (side, row) => {
    const dome = row < CROWN ? (1 - ((CROWN - row) / (CROWN - TOP)) ** 1.7) ** (1 / 1.7) : 1;
    return sample(outline[side], Math.max(row, CROWN)) * dome;
  };

  const pixel = (x, row) => rows[row - firstRow]?.[x + 18] ?? ' ';
  /** Share of the four nearest avatar pixels that pass the test */
  const cover = (x, row, test) => {
    const x0 = Math.floor(x);
    const r0 = Math.floor(row);
    const a = x - x0;
    const b = row - r0;
    const at = (i, j) => (test(pixel(x0 + i, r0 + j)) ? 1 : 0);
    return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b;
  };
  const isFace = (p) => 'SEWpm'.includes(p);
  const isEmpty = (p) => p === ' ';

  // Middle of the caramel streaks on each row; strands in front run alongside
  const streaks = rows.map((row) => {
    const at = [...row].flatMap((p, i) => (p === 'c' ? [Math.abs(i - 18)] : []));
    return at.length ? at.reduce((sum, x) => sum + x) / at.length : null;
  });
  const first = streaks.findIndex((x) => x !== null);
  for (let i = first - 1; i >= 0; i--) streaks[i] = streaks[i + 1] - 0.75;
  for (let i = first + 1; i < streaks.length; i++) streaks[i] ??= streaks[i - 1] - 0.1;
  const path = soften(soften(soften(streaks)));

  function inFront(x, row, z) {
    if (row > 39.6 || cover(x, row, isFace) > 0.5 || (row > CROWN && cover(x, row, isEmpty) > 0.5)) return null;
    const width = extent('width', row) + 0.5;
    if (Math.abs(x) > width) return null;
    const depth = extent('front', row) + 0.5;
    const across = (Math.abs(x) - sample(path, row)) / STREAK;
    const strand = Math.round(across);
    const u = Math.abs(across - strand) * 2; // 0 in the middle of a strand, 1 between two
    const id = strand * 2 + (x < 0 ? 1 : 0);
    if (row > 37 + 3 * random(id, 21) - 1.5 * u) return null; // uneven tips
    const lift = 0.75 * (1 + Math.cos(Math.PI * u)) - 0.75 + 1.2 * (random(id, 22) - 0.5);
    const parting = Math.abs(x) < 0.5 && row < 17 ? -0.25 : 0;
    const limit = (1 - Math.min(1, Math.abs(x / width) ** POWER)) ** (1 / POWER) * depth + lift + parting;
    if (z > limit) return null;

    let tone = 1.75 + 1.1 * (random(id, 23) - 0.5) - 1.1 * u ** 3 + 0.25 * Math.sin(row * 0.5 + id);
    if (strand === 0 && row > 8) tone = lerp(tone, 4.9 - 1.3 * u * u, smoothstep(row, 8, 13));
    return brown(tone);
  }

  function behind(x, row, z) {
    if (row >= 33 && z > -5 && cover(x, row, isEmpty) > 0.5) return null; // neck and shoulders
    const width = extent('width', row) + 0.5;
    const depth = extent('back', row) + 0.5;
    const radius = (Math.abs(x / width) ** POWER + Math.abs(z / depth) ** POWER) ** (1 / POWER);
    if (radius > 1.05) return null;
    const turn = Math.atan2(x, -z) / (2 * Math.PI);
    for (const [layer, { strands, shell, tips }] of LAYERS.entries()) {
      const wave = (0.13 * Math.sin(row * 0.22 + layer * 1.7)) / (2 * Math.PI);
      const across = (turn + wave) * strands + layer * 0.5;
      const strand = Math.round(across);
      const id = ((strand % strands) + strands) % strands + layer * 40;
      const tip = lerp(tips[0], tips[1], random(id, 31));
      if (row > tip) continue;
      const taper = clamp((tip - row) / 5, 0, 1); // strands get thinner towards the tip
      const u = (Math.abs(across - strand) * 2) / (0.35 + 0.65 * Math.sqrt(taper));
      const crown = smoothstep(row, 4, 12); // smooth on top, deeper strands lower down
      const limit = shell - crown * (0.095 * u * u + 0.05 * random(id, 32));
      if (u > 1 || radius > limit) continue;

      const tipLight = random(id, 33) < 0.4 ? 2.4 * (1 - clamp((tip - row) / 9, 0, 1)) : 0;
      return brown(1.85 - 0.35 * layer + 1.3 * (random(id, 34) - 0.5) - 1.2 * u ** 3 + tipLight + 0.2 * Math.sin(row * 0.45 + id));
    }
    return radius < 0.84 && row < 39 ? brown(0.4) : null;
  }

  const grid = new Grid([-20, groundRow - 48, -19], [20, groundRow - firstRow + 3, 16], CELL);
  grid.fill((x, y, z) => {
    const row = groundRow + 0.5 - y;
    if (row < TOP) return null;
    const color = z > 0 ? inFront(x, row, z) : behind(x, row, z);
    return color === null ? null : [1, color];
  });
  group.add(new THREE.Mesh(buildSmoothSurface(grid, { passes: 14, shade: 0.9 }), material));
  return group;
}
