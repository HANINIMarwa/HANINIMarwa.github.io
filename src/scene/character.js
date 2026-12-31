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
