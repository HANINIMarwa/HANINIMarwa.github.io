import * as THREE from 'three';

// Every light has a sunset and a night setting; setNight() blends between them.
const DAY = {
  sky: ['#fff8f2', 2], ground: '#f4ddd2',
  key: ['#fff3e4', 1.7],
  rim: ['#ffb880', 1.5],
  cube: 0, glow: 0,
};
const NIGHT = {
  sky: ['#beb0d6', 2.05], ground: '#7a6284',
  key: ['#aaa4ea', 0.9],
  rim: ['#c3b8ff', 2.4],
  cube: 1050, glow: 0.55,
};

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255, 205, 100, 1)');
  gradient.addColorStop(0.35, 'rgba(255, 190, 80, 0.45)');
  gradient.addColorStop(1, 'rgba(255, 180, 70, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft golden light around an object. */
export function createGlow(size) {
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false }),
  );
  glow.scale.setScalar(size);
  return glow;
}

/** `character` carries the cube, which is the main light at night. */
export function createLights(character) {
  const sky = new THREE.HemisphereLight();

  // From the front left; casts the shadow on the sand
  const key = new THREE.DirectionalLight();
  key.position.set(-32, 52, 80);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.5;
  Object.assign(key.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 10, far: 200 });

  // From the sun or the moon, behind her on the right
  const rim = new THREE.DirectionalLight();
  rim.position.set(50, 22, -50);

  const cube = character.getObjectByName('cube');
  // In front of the cube, so that it also reaches her face
  const cubeLight = new THREE.PointLight('#ffd594', 0, 90, 2);
  cubeLight.position.set(0, 5, 16);
  const glow = createGlow(44);
  cube.add(cubeLight, glow);
  const cubeMaterial = cube.getObjectByName('cube-pieces').material;

  const group = new THREE.Group();
  group.name = 'lights';
  group.add(sky, key, rim);

  const a = new THREE.Color();
  const b = new THREE.Color();
  const mix = THREE.MathUtils.lerp;
  const blend = (light, name, night) => {
    light.color.lerpColors(a.set(DAY[name][0]), b.set(NIGHT[name][0]), night);
    light.intensity = mix(DAY[name][1], NIGHT[name][1], night);
  };

  return {
    group,
    /** 0 = sunset, 1 = night */
    setNight(night) {
      blend(sky, 'sky', night);
      sky.groundColor.lerpColors(a.set(DAY.ground), b.set(NIGHT.ground), night);
      blend(key, 'key', night);
      blend(rim, 'rim', night);
      cubeLight.intensity = mix(DAY.cube, NIGHT.cube, night);
      cubeMaterial.color.setScalar(mix(1, 1.25, night));
      glow.material.opacity = mix(DAY.glow, NIGHT.glow, night);
      glow.visible = night > 0;
    },
  };
}
