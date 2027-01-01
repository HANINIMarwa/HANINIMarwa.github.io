import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { addHair } from './hair.js';
import { createMaterials } from './materials.js';
import { LAYER } from './studio.js';
import { Grid, buildSurfaces } from './surface.js';
import { Voxels, random } from './voxels.js';

// 1 voxel = 1 pixel of avatar.png (a 56 x 56 grid).
// x: left/right (0 = centre), y: up (0 = ground), z: depth (+ = towards the viewer).
// `row` is always a row of the avatar, counted from the top.
const GROUND_ROW = 53;

const COLOR = {
  hair: '#43282b',
  hairDark: '#382025',
  hairLight: '#4f3031',
  hairWarm: '#6a3f34',
  caramel: '#8b5a38',
  skin: '#f0a67f',
  eye: '#2a141d',
  white: '#ffffff',
  cheek: '#ea6a58',
  mouth: '#9a2f38',
  gold: '#f0b93f',
  jacket: '#25252e',
  jacketDark: '#17161d',
  button: '#fff0c9',
  jean: '#40519a',
  jeanDark: '#2c376c',
  shoe: '#ffffff',
  sole: '#d8d0d6',
};

// Front view of the head, traced from the avatar: rows 3 to 39, columns 10 to 46.
// H hair, d/c streaks, S skin, E eye, W eye highlight, p cheek, m mouth, g behind the earring.
const HEAD_FIRST_ROW = 3;
const HEAD_FRONT = [
  '               HHHHHHH               ',
  '            HHHHHHHHHHHHH            ',
  '           HHHHHHHHHHHHHHH           ',
  '         HHHHHHHHHHHHHHHHHHH         ',
  '        HHHHHHHHHHHHHHHHHHHHH        ',
  '       HHHHHHHHHHHHHHHHHHHHHHH       ',
  '      HHHHHHHHdHHHHHHHdHHHHHHHH      ',
  '      HHHHHHHdHHHHHHHHHdHHHHHHH      ',
  '     HHHHHHcdHHHHHHHHHHHdHHHHHHH     ',
  '    HHHHHHccdHHHHHHHHHHHdHcHHHHHH    ',
  '    HHHHHHcdHHHHHHHHHHHHHdccHHHHH    ',
  '    HHHHHcdcHHHHHHHHHHHHHHdcHHHHH    ',
  '   HHHHHcccHHHHHHHHHHHHHHHcccHHHHH   ',
  '   HHHHHccHHHHHHHHHHHHHHHHHcccHHHH   ',
  '   HHHHcccHHHHHHHHHHHHHHHHHHccHHHH   ',
  '   HHHHccHHHHHSSSSSSSSSSSHHHcccHHH   ',
  '   HHHHccHHHHSSSSSSSSSSSSSHHHccHHH   ',
  '   HHHccHHHHSSSSSSSSSSSSSSSHHHccHH   ',
  '  HHHHccHSSSSSSSSSSSSSSSSSSSSHccHHH  ',
  ' HHHHccSSSSSSSSSSSSSSSSSSSSSSSHccHHH ',
  'HHHHHccSSSSSSWESSSSSSSWESSSSSSHccHHHH',
  'HHHHccHSSSSSSEESSSSSSSEESSSSSSHHccHHH',
  'HHHHccHSSSSSSEESSSSSSSEESSSSSSHHccHHH',
  'HHHHccHHSSSSSEESSSSSSSEESSSSSHHHccHHH',
  'HHHHHccHSSSSSSSSSSSSSSSSSSSSSHHccHHHH',
  ' HHHHccHHSpppSSSSSSSSSSSpppSHHHccHHH ',
  '  HHHccgHSSSSSSSSmmmSSSSSSSSHgHccHH  ',
  ' HHHHccgHHSSSSSSSSSSSSSSSSSHHgHccHHH ',
  ' HHHHHccHHSSSSSSSSSSSSSSSSSHHHccHHHH ',
  ' HHHHHccHHHHHSSSSSSSSSSSHHHHHHccHHHH ',
  ' HHHHHHHHHHHH           HHHHHHHHHHHH ',
  ' HHHHHHHHHHHH           HHHHHHHHHHHH ',
  '  HHHHHHHHHHH           HHHHHHHHHHH  ',
  '   HHHHHHHHHH           HHHHHHHHHH   ',
  '    HHHHHHHHH           HHHHHHHHH    ',
  '     HHHHHHHH           HHHHHHHH     ',
  '        HHHHH           HHHHH        ',
];
const PIXEL = {
  H: 'hair', d: 'hairWarm', c: 'caramel', S: 'skin', E: 'eye',
  W: 'white', p: 'cheek', m: 'mouth', g: 'hair',
};

// Depth of the hair for each row from 3 to 45: this is the side view.
const HAIR_FRONT = [
  3, 6, 7, 9, 10, 11, 12, 12, 12, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13, 13,
  13, 13, 13, 13, 13, 13, 13, 12, 12, 11, 10, 9, 8, 7, 5,
];
const HAIR_BACK = [
  4, 7, 9, 10, 11, 12, 13, 13, 14, 14, 15, 15, 15, 15, 15, 15, 15, 15, 16, 16, 16, 16,
  16, 16, 16, 15, 15, 15, 16, 16, 16, 16, 15, 15, 14, 14, 13, 13, 12, 12, 11, 11, 10,
];
const HAIR_LAST_ROW = HEAD_FIRST_ROW + HAIR_BACK.length - 1;
const STRANDS = 23;

/** Inclusive box, given in avatar rows. */
function box(voxels, x0, x1, row0, row1, z0, z1, color) {
  for (let x = x0; x <= x1; x++)
    for (let row = row0; row <= row1; row++)
      for (let z = z0; z <= z1; z++) voxels.set(x, GROUND_ROW - row, z, color);
}

/** The same box on both sides of the body. */
function pair(voxels, x0, x1, ...rest) {
  box(voxels, x0, x1, ...rest);
  box(voxels, -x1, -x0, ...rest);
}

function faceDepth(x, row) {
  const side = Math.abs(x);
  const roundness = side > 9 ? 2 : side > 7 ? 1 : 0;
  const chin = row >= 32 ? 2 : row >= 30 ? 1 : 0;
  return 11 - roundness - chin;
}

/**
 * Finds the strand at this point. Strands run from the crown to the tips, are
 * numbered from the middle of the back: 0, then 1, 2... and -1, -2... on each side.
 */
function strandAt(x, z, row) {
  const wave = 0.09 * Math.sin(row * 0.34);
  const position = ((Math.atan2(x, -z) + wave) / (2 * Math.PI)) * STRANDS;
  const index = Math.round(position);
  return {
    index,
    isGroove: row > 6 && Math.abs(position - index) > 0.32,
  };
}

/** Dark roots, then a few lengths that lighten towards caramel tips. */
function strandColor({ index, isGroove }, row) {
  const fromMiddle = Math.abs(index);
  const warmFrom = { 2: 30, 5: 26, 8: 28 }[fromMiddle];
  if (warmFrom && row >= warmFrom) {
    if (isGroove) return 'hairWarm';
    return row >= warmFrom + 5 ? 'caramel' : 'hairWarm';
  }
  if (isGroove) return 'hairDark';
  return fromMiddle % 3 === 1 ? 'hairLight' : 'hair';
}

function addHead(voxels) {
  for (let row = HEAD_FIRST_ROW; row <= HAIR_LAST_ROW; row++) {
    const i = row - HEAD_FIRST_ROW;
    const pixels = HEAD_FRONT[i] ?? '';
    // Half width of the avatar's outline; below it, the hair falls behind the back.
    const width = pixels ? 18 - pixels.search(/\S/) : 10;
    const front = HAIR_FRONT[i] ?? 0;
    const back = HAIR_BACK[i];

    for (let x = -width; x <= width; x++) {
      const pixel = pixels[x + 18] ?? ' ';
      const isFace = 'SEWpm'.includes(pixel);

      for (let z = -back; z <= front + 1; z++) {
        const depth = z > 0 ? front : back;
        const radius =
          (Math.abs(x / (width + 0.4)) ** 2.3 + Math.abs(z / (depth + 0.4)) ** 2.3) ** (1 / 2.3);

        if (z > 0) {
          if (isFace) {
            const surface = faceDepth(x, row);
            if (z <= surface) voxels.set(x, GROUND_ROW - row, z, z === surface ? PIXEL[pixel] : 'skin');
          } else if (pixel !== ' ') {
            // Streaks stand one voxel out of the hair.
            const raised = pixel === 'c' ? 1 : 0;
            const limit =
              (1 - Math.min(1, Math.abs(x / (width + 0.4)) ** 2.3)) ** (1 / 2.3) * (front + 0.4);
            if (z <= limit + raised) {
              const seenFromFront = z > limit - 3;
              const strand = strandAt(x, z, row);
              if (!seenFromFront && strand.isGroove && radius > 0.925) continue;
              const color = seenFromFront ? PIXEL[pixel] : strandColor(strand, row);
              voxels.set(x, GROUND_ROW - row, z, color);
            }
          }
          continue;
        }

        // Back and sides
        if (row >= 33 && z > -5 && pixel === ' ') continue; // leave room for the neck and back
        const strand = strandAt(x, z, row);
        const tip = 41 + Math.floor(5 * random(strand.index, 9));
        if (radius <= (strand.isGroove ? 0.925 : 1) && row <= tip) {
          voxels.set(x, GROUND_ROW - row, z, strandColor(strand, row));
        }
      }
    }
  }
  pair(voxels, 11, 11, 29, 30, 10, 12, 'gold'); // earrings
}

function addBody(voxels) {
  // Jacket: torso, shoulders, high collar, dark hem
  box(voxels, -7, 7, 35, 45, -4, 4, 'jacket');
  box(voxels, -8, 8, 36, 38, -3, 3, 'jacket');
  box(voxels, -4, 4, 33, 36, -4, 5, 'jacket');
  box(voxels, -7, 7, 46, 46, -4, 4, 'jacketDark');
  box(voxels, 0, 0, 35, 35, 6, 6, 'button');

  // Arms: down from the shoulders, then forward to the cube
  pair(voxels, 8, 10, 37, 45, -3, 3, 'jacket');
  pair(voxels, 11, 11, 39, 45, -2, 3, 'jacket');
  pair(voxels, 8, 10, 40, 45, 4, 8, 'jacket');
  pair(voxels, 8, 10, 40, 44, 9, 11, 'jacket');
  pair(voxels, 8, 11, 45, 45, -3, 8, 'jacketDark');
  // Hands: x = 5 is right against the side of the cube (which ends at 4.5)
  pair(voxels, 5, 7, 41, 43, 8, 12, 'skin');

  // Jeans and shoes
  box(voxels, -6, 6, 47, 48, -3, 3, 'jean');
  pair(voxels, 1, 6, 49, 51, -3, 3, 'jean');
  pair(voxels, 1, 1, 49, 51, -3, 3, 'jeanDark');
  pair(voxels, 2, 7, 51, 52, -3, 6, 'shoe');
  pair(voxels, 2, 7, 53, 53, -3, 6, 'sole');
}

const PARTS = { jacket: 1, jacketDark: 1, button: 2, jean: 3, jeanDark: 3, shoe: 4, sole: 4 };
const PART_MATERIAL = { 1: 'jacket', 2: 'button', 3: 'jean', 4: 'shoe' };

/** Jacket, jeans and shoes, with the same voxels as before but rounded edges. */
function createClothes(materials) {
  const voxels = new Voxels();
  addBody(voxels);
  const hex = (name) => new THREE.Color(COLOR[name]).getHex();
  const grid = new Grid([-12, 0, -5], [12, 22, 13], 1);
  grid.fill((x, y, z) => {
    const voxel = voxels.map.get(`${Math.round(x)},${Math.round(y - 0.5)},${Math.round(z)}`);
    return voxel && PARTS[voxel.color] ? [PARTS[voxel.color], hex(voxel.color)] : null;
  });
  const group = new THREE.Group();
  for (const [part, geometry] of buildSurfaces(grid, { bevel: 0.38, shade: 0.35 })) {
    geometry.translate(0.5, 0, 0.5); // voxels are centred on whole numbers
    group.add(new THREE.Mesh(geometry, materials[PART_MATERIAL[part]]));
  }
  return group;
}

// The face is one smooth, slightly curved surface
const FACE = { y: 29.2, half: [13.6, 8.6, 11.6], power: 3.6 };

function faceZ(x, y) {
  const { half, power } = FACE;
  const rest = 1 - Math.abs(x / half[0]) ** power - Math.abs((y - FACE.y) / half[1]) ** power;
  return half[2] * Math.max(0, rest) ** (1 / power);
}

/** One colour for a whole geometry, for the materials that read it there. */
function tint(geometry, hex) {
  const { r, g, b } = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array(count).fill([r, g, b]).flat(), 3));
  return geometry;
}

function roundedBox(width, height, depth, radius, hex) {
  const geometry = new RoundedBoxGeometry(width, height, depth, 4, radius);
  return hex ? tint(geometry, hex) : geometry;
}

function createFace(materials) {
  const { half, power } = FACE;
  const geometry = new THREE.SphereGeometry(1, 72, 56);
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const d = [position.getX(i), position.getY(i), position.getZ(i)];
    const scale = d.reduce((sum, v) => sum + Math.abs(v) ** power, 0) ** (-1 / power);
    const p = d.map((v) => v * scale);
    position.setXYZ(i, p[0] * half[0], p[1] * half[1], p[2] * half[2]);
    const n = new THREE.Vector3(
      ...p.map((v, axis) => (Math.sign(v) * Math.abs(v) ** (power - 1)) / half[axis]),
    ).normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  const face = new THREE.Group();
  const head = new THREE.Mesh(tint(geometry, COLOR.skin), materials.skin);
  head.position.y = FACE.y;
  face.add(head);

  /** Sets a small piece into the face, `out` in front of it. */
  const inlay = (shape, material, x, y, out) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, faceZ(x, y) + out);
    const slope = (faceZ(x + 0.5, y) - faceZ(x - 0.5, y));
    mesh.rotation.y = -Math.atan(slope);
    face.add(mesh);
  };
  const eye = roundedBox(2, 4, 1, 0.42);
  const spark = roundedBox(0.95, 0.95, 0.3, 0.14, COLOR.white);
  const cheek = roundedBox(3, 1.1, 0.6, 0.28, COLOR.cheek);
  for (const side of [-1, 1]) {
    inlay(eye, materials.eye, side * 4.5, 29, -0.1);
    inlay(cheek, materials.skin, side * 7, 25.5, -0.18);
    inlay(roundedBox(1.1, 2.1, 2.6, 0.45), materials.gold, side * 11, 24, 2.6); // earrings
  }
  inlay(spark, materials.button, -5, 30.45, 0.32);
  inlay(spark, materials.button, 4, 30.45, 0.32);
  inlay(roundedBox(3, 1, 0.8, 0.38, COLOR.mouth), materials.skin, 0, 24.5, -0.1);
  return face;
}

function createHands(materials) {
  const hands = new THREE.Group();
  const geometry = roundedBox(3, 3, 5, 0.75, COLOR.skin);
  for (const x of [-6, 6]) {
    const hand = new THREE.Mesh(geometry, materials.skin);
    hand.position.set(x, GROUND_ROW - 42 + 0.5, 10);
    hands.add(hand);
  }
  return hands;
}

/** The golden cube is its own object, so it can float and burst. */
function createCube(materials) {
  const size = 9;
  const half = (size - 1) / 2;
  const positions = [];
  for (let x = -half; x <= half; x++)
    for (let y = -half; y <= half; y++)
      for (let z = -half; z <= half; z++)
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === half) positions.push([x, y, z]);

  const gold = materials.gold.clone();
  gold.emissive.set('#ffa62a');
  // At rest it is one block of polished metal; the pieces only show when it bursts
  const solid = new THREE.Mesh(roundedBox(size, size, size, 0.55), gold);
  solid.name = 'cube-solid';

  const matrix = new THREE.Matrix4();
  const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 1, 0.12), gold, positions.length);
  positions.forEach((position, i) => mesh.setMatrixAt(i, matrix.makeTranslation(...position)));
  mesh.name = 'cube-pieces';
  mesh.visible = false;
  mesh.frustumCulled = false; // the pieces fly away when it bursts

  const glint = new THREE.Mesh(roundedBox(1, 2, 0.3, 0.14, COLOR.white), materials.button);
  glint.name = 'cube-glint';
  glint.position.set(-2, 0.5, half + 0.5);

  // Only seen by the bloom
  const shine = new THREE.Mesh(solid.geometry, new THREE.MeshBasicMaterial({ color: '#ffb02e' }));
  shine.name = 'cube-shine';

  const cube = new THREE.Group();
  cube.name = 'cube'; // moves; its lights follow
  const spin = new THREE.Group();
  spin.name = 'cube-spin'; // turns; its lights do not
  spin.add(mesh, solid, glint, shine);
  cube.add(spin);
  cube.position.set(0, GROUND_ROW - 41 + 0.5, 10);
  return cube;
}

/** Eyelids slide down over the eyes. They hang from their top edge. */
function createEyelids(materials) {
  const geometry = roundedBox(2.5, 3.3, 0.9, 0.3, COLOR.skin).translate(0, -1.65, 0);
  const eyelids = new THREE.Group();
  eyelids.name = 'eyelids';
  for (const x of [-4.5, 4.5]) {
    const lid = new THREE.Mesh(geometry, materials.skin);
    lid.position.set(x, 31.2, faceZ(x, 29) + 0.15);
    eyelids.add(lid);
  }
  eyelids.visible = false;
  return eyelids;
}

/** Soft dark spots where the soles touch the ground. */
function createContactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  context.filter = 'blur(7px)';
  context.fillStyle = '#2a0f14';
  const scale = 128 / 26;
  for (const x of [1.5, -7.5]) context.fillRect((x + 13) * scale, (13 - 3.5) * scale, 6 * scale, 10 * scale);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, opacity: 0.75, depthWrite: false,
    }),
  );
  shadow.position.y = 0.06;
  return shadow;
}

export function createCharacter() {
  const materials = createMaterials();
  const figure = new THREE.Group();
  figure.name = 'figure';
  const hair = addHair(new THREE.Group(), materials.hair, {
    rows: HEAD_FRONT, firstRow: HEAD_FIRST_ROW, groundRow: GROUND_ROW, front: HAIR_FRONT, back: HAIR_BACK,
  });
  figure.add(createClothes(materials), createFace(materials), createHands(materials), hair);
  const cube = createCube(materials);
  const eyelids = createEyelids(materials);
  for (const part of [figure, cube, eyelids]) part.traverse((object) => object.layers.set(LAYER.studio));
  figure.traverse((object) => (object.castShadow = object.receiveShadow = true));
  cube.getObjectByName('cube-solid').receiveShadow = true;
  cube.getObjectByName('cube-shine').layers.set(LAYER.glow);

  // Plain voxels, never drawn: they cast her shadow on the island and catch the pointer
  const voxels = new Voxels();
  addBody(voxels);
  addHead(voxels);
  const body = voxels.toMesh(COLOR);
  body.material.colorWrite = body.material.depthWrite = false;
  body.name = 'body';
  body.castShadow = true;

  const character = new THREE.Group();
  character.name = 'character';
  character.add(body, createContactShadow(), figure, eyelids, cube);
  return character;
}
