import * as THREE from 'three';
import { random } from './voxels.js';

/** Small repeating relief drawn in code: `height(x, y)` returns 0 to 1. */
function reliefTexture(size, height, unitsPerTile) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const value = Math.round(255 * THREE.MathUtils.clamp(height(x, y), 0, 1));
    data.set([value, value, value, 255], (y * size + x) * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.repeat.setScalar(1 / unitsPerTile);
  texture.needsUpdate = true;
  return texture;
}

// Plain weave for the jacket: threads pass over and under each other
const weave = () => reliefTexture(64, (x, y) => {
  const over = ((x >> 3) + (y >> 3)) % 2 === 0;
  const across = Math.sin((((over ? y : x) % 8) + 0.5) / 8 * Math.PI);
  return 0.25 + 0.6 * across + 0.15 * random(x, y);
}, 3.2);

// Diagonal twill for the jeans
const twill = () => reliefTexture(64, (x, y) => {
  const line = Math.sin((((x + y) % 8) + 0.5) / 8 * Math.PI);
  return 0.2 + 0.6 * line + 0.2 * random(x, y);
}, 3.4);

/** Everything the character is made of. Colours come from the geometry unless given here. */
export function createMaterials() {
  const make = (options) => new THREE.MeshPhysicalMaterial(options);
  return {
    skin: make({
      vertexColors: true, roughness: 0.55, sheen: 0.3, sheenRoughness: 0.5, sheenColor: '#ff8f6a',
    }),
    hair: make({
      vertexColors: true, roughness: 0.5, specularIntensity: 0.55, sheen: 0.25, sheenRoughness: 0.45, sheenColor: '#b9805c',
    }),
    jacket: make({
      vertexColors: true, roughness: 0.92, bumpMap: weave(), bumpScale: 1.2,
      sheen: 0.35, sheenRoughness: 0.7, sheenColor: '#8f8fae',
    }),
    jean: make({
      vertexColors: true, roughness: 0.88, bumpMap: twill(), bumpScale: 1.4,
      sheen: 0.25, sheenRoughness: 0.7, sheenColor: '#8fa2ea',
    }),
    shoe: make({ vertexColors: true, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.4 }),
    button: make({ vertexColors: true, roughness: 0.3, clearcoat: 0.6 }),
    eye: make({ color: '#1f0e15', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }),
    gold: make({ color: '#ffcb52', metalness: 1, roughness: 0.25, envMapIntensity: 3 }),
  };
}
