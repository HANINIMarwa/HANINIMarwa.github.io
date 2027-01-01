import * as THREE from 'three';
import { getTheme, onThemeChange } from '../theme.js';
import { createAnimations } from './animations.js';
import { createCharacter } from './character.js';
import { createChest } from './chest.js';
import { createIsland } from './island.js';
import { createLights } from './lights.js';
import { createSky } from './sky.js';
import { LAYER, createPipeline, createStudio } from './studio.js';

const THEME_DURATION = 600; // same as --theme-duration in styles.css

// The part of the scene that must always be visible, in character voxels.
// The labels in styles.css use the same width and height.
const VIEW = { width: 88, height: 104, centerY: 20 };

const LABELS = {
  light: 'Voxel scene at sunset: Marwa stands on a small floating desert island, holding a golden cube',
  dark: 'Voxel scene at night: Marwa stands on a small floating desert island, lit by her golden cube',
};

/**
 * Builds the 3D scene inside `container`. Throws if WebGL is not available.
 * `onSelect(section)` is called when the visitor clicks an object of the island.
 */
export function createScene(container, { onSelect }) {
  // Phones and tablets: no ambient occlusion, no bloom, smaller shadows
  const isLite = matchMedia('(pointer: coarse), (max-width: 700px)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // only redrawn when the island turns
  renderer.shadowMap.needsUpdate = true;

  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img');
  container.append(canvas);

  // The graphics card can drop the scene at any time: show the avatar until it is back.
  canvas.addEventListener('webglcontextlost', () => container.classList.add('scene--fallback'));
  canvas.addEventListener('webglcontextrestored', () => {
    container.classList.remove('scene--fallback');
    studio.rebuild();
    renderer.shadowMap.needsUpdate = true;
    render();
  });

  const scene = new THREE.Scene();
  const character = createCharacter();
  const world = new THREE.Group(); // what turns: the island and her
  const chest = createChest();
  chest.group.position.set(15, 0, 15);
  chest.group.rotation.y = -0.22;
  const island = createIsland();
  world.add(island, character, chest.group);
  const lights = createLights(character, isLite);
  const studio = createStudio({ renderer, scene, character, isLite });
  for (const part of [island, chest.group]) {
    part.traverse((object) => object.isInstancedMesh && object.layers.enable(LAYER.occluder));
  }
  const sky = createSky();
  scene.add(world, lights.group, studio.group, sky.group);

  const camera = new THREE.PerspectiveCamera(20, 1, 10, 1000);
  const pipeline = createPipeline({ renderer, scene, camera, look: studio.look, isLite });
  const render = () => pipeline.render();

  /** Moves the camera back until the whole view fits, on wide and narrow screens. */
  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    const visibleHeight = Math.max(VIEW.height, VIEW.width / camera.aspect);
    const distance = visibleHeight / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, VIEW.centerY + distance * 0.14, distance);
    camera.lookAt(0, VIEW.centerY, 0);
    camera.updateProjectionMatrix();
    pipeline.setSize(canvas.width, canvas.height);
    render();
  }

  // Sunset <-> night
  let night = getTheme() === 'dark' ? 1 : 0;
  let themeFrame = 0;

  function setNight(value) {
    night = value;
    lights.setNight(night);
    studio.setNight(night);
    sky.setNight(night);
  }

  function changeTheme(theme) {
    canvas.setAttribute('aria-label', LABELS[theme]);
    cancelAnimationFrame(themeFrame);
    const from = night;
    const to = theme === 'dark' ? 1 : 0;
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : THEME_DURATION;
    const start = performance.now();
    const step = (now) => {
      const progress = duration ? THREE.MathUtils.clamp((now - start) / duration, 0, 1) : 1;
      setNight(from + (to - from) * THREE.MathUtils.smoothstep(progress, 0, 1));
      if (!animations.isRunning()) render();
      if (progress < 1) themeFrame = requestAnimationFrame(step);
    };
    themeFrame = requestAnimationFrame(step);
  }

  canvas.setAttribute('aria-label', LABELS[getTheme()]);
  setNight(night);
  const animations = createAnimations({
    container, canvas, camera, renderer, world, character, render,
    objects: { cv: chest },
    onSelect,
  });
  onThemeChange(changeTheme);
  new ResizeObserver(resize).observe(container);

  return {
    scene, camera, world, renderer, render, animations,
    setSection: animations.setSection,
    setHighlight: animations.setHighlight,
  };
}
