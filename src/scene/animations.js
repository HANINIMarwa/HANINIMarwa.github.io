import * as THREE from 'three';

const { clamp, lerp } = THREE.MathUtils;
const TURN = Math.PI * 2;

const INTRO = { duration: 1.5, turns: 1.5, scale: 0.55 };

const easeOut = (t) => 1 - (1 - t) ** 3;

export function createAnimations({ container, canvas, camera, renderer, world, character, render }) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let time = 0; // seconds of animation actually played, pauses excluded
  let yaw = 0; // chosen by the visitor

  /* ---------- Arrival ---------- */

  function updateWorld() {
    const progress = clamp(time / INTRO.duration, 0, 1);
    const rotation = yaw - INTRO.turns * TURN * (1 - easeOut(progress));
    const scale = lerp(INTRO.scale, 1, easeOut(clamp(progress * 1.6, 0, 1)));
    if (rotation !== world.rotation.y || scale !== world.scale.x) {
      world.rotation.y = rotation;
      world.scale.setScalar(scale);
      renderer.shadowMap.needsUpdate = true;
    }
  }

  /* ---------- Loop: runs only while the scene is on screen ---------- */

  let frame = 0;
  let last = 0;
  let onScreen = false;

  function isRunning() {
    return frame !== 0;
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    const delta = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    time += delta;
    updateWorld();
    render();
  }

  /** Reduced motion: the finished pose, only turned by the visitor. */
  function drawStill() {
    time = Math.max(time, INTRO.duration);
    updateWorld();
    render();
  }

  function updateRunning() {
    const shouldRun = onScreen && !reducedMotion.matches;
    if (shouldRun && !frame) {
      last = 0;
      frame = requestAnimationFrame(tick);
    } else if (!shouldRun && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    if (reducedMotion.matches) drawStill();
  }

  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    updateRunning();
  }).observe(container);
  reducedMotion.addEventListener('change', updateRunning);
  if (reducedMotion.matches) drawStill();
  else updateWorld(); // first pose of the arrival, so the finished scene never flashes

  return {
    isRunning,
    /** Used by the test captures */
    state: () => ({ time, yaw }),
  };
}
