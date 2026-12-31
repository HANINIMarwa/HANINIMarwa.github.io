import * as THREE from 'three';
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
  skin: '#efc3a4',
  eye: '#2a141d',
  white: '#ffffff',
  cheek: '#ee9a8a',
  mouth: '#a34a50',
  gold: '#f0b93f',
  jacket: '#33333f',
  jacketDark: '#26242f',
  button: '#fff0c9',
  jean: '#3f4f96',
  jeanDark: '#34417e',
  shoe: '#ffffff',
  sole: '#d8d0d6',
};
const CUBE = { top: '#ffe08a', front: '#f0b93f', side: '#c98a22' };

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

/** The golden cube is its own object, so it can float and burst later on. */
function createCube() {
  const size = 9;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  // Box faces come in the order +x, -x, +y, -y, +z, -z, with 4 corners each.
  const faces = [CUBE.side, CUBE.side, CUBE.top, CUBE.side, CUBE.front, CUBE.front];
  const colors = faces.flatMap((face) => {
    const { r, g, b } = new THREE.Color(face);
    return Array(4).fill([r, g, b]).flat();
  });
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const half = (size - 1) / 2;
  const positions = [];
  for (let x = -half; x <= half; x++)
    for (let y = -half; y <= half; y++)
      for (let z = -half; z <= half; z++)
        if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === half) positions.push([x, y, z]);

  const matrix = new THREE.Matrix4();
  const mesh = new THREE.InstancedMesh(
    geometry,
    // Unlit: its three golds stay exact by day, and it glows by night.
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    positions.length,
  );
  positions.forEach((position, i) => mesh.setMatrixAt(i, matrix.makeTranslation(...position)));
  mesh.name = 'cube-pieces';
  mesh.frustumCulled = false; // the pieces fly away when it bursts

  const glint = new THREE.Mesh(
    new THREE.BoxGeometry(1, 2, 0.2),
    new THREE.MeshBasicMaterial({ color: COLOR.white }),
  );
  glint.name = 'cube-glint';
  glint.position.set(-2, 0.5, half + 0.5);

  const cube = new THREE.Group();
  cube.name = 'cube'; // moves; its lights follow
  const spin = new THREE.Group();
  spin.name = 'cube-spin'; // turns; its lights do not
  spin.add(mesh, glint);
  cube.add(spin);
  cube.position.set(0, GROUND_ROW - 41 + 0.5, 10);
  return cube;
}

/**
 * Eyelids slide down over the top three rows of the eyes. The dark row left
 * at the bottom reads as a closed eye. They hang from their top edge.
 */
function createEyelids() {
  const geometry = new THREE.BoxGeometry(2, 3, 0.1).translate(0, -1.5, 0);
  const material = new THREE.MeshLambertMaterial({ color: COLOR.skin });
  const eyelids = new THREE.Group();
  eyelids.name = 'eyelids';
  for (const x of [-4.5, 4.5]) {
    const lid = new THREE.Mesh(geometry, material);
    lid.position.set(x, GROUND_ROW - 23 + 1, 11.56);
    eyelids.add(lid);
  }
  eyelids.visible = false;
  return eyelids;
}

export function createCharacter() {
  const voxels = new Voxels();
  addBody(voxels);
  addHead(voxels);

  const body = voxels.toMesh(COLOR, { flatShaded: ['white', 'eye'], softShaded: ['skin', 'cheek', 'mouth'] });
  body.name = 'body';
  body.castShadow = true;

  const character = new THREE.Group();
  character.name = 'character';
  character.add(body, createEyelids(), createCube());
  return character;
}
