import * as THREE from 'three';
import { random } from './voxels.js';

const { clamp, lerp } = THREE.MathUtils;
const TURN = Math.PI * 2;

const INTRO = { duration: 1.5, turns: 1.5, scale: 0.55 };
const BREATH = { period: 3.6, amount: 0.012 };
const BLINK = { every: 3.8, close: 0.07, hold: 0.07, open: 0.11 };


const easeOut = (t) => 1 - (1 - t) ** 3;

export function createAnimations({ container, canvas, camera, renderer, world, character, render }) {
  const eyelids = character.getObjectByName('eyelids');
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

  /* ---------- Breathing and blinking ---------- */

  function updateBody() {
    character.scale.y = 1 + (BREATH.amount * (1 - Math.cos((time / BREATH.period) * TURN))) / 2;

    // One blink per slot, at an irregular moment inside it
    const slot = Math.floor(time / BLINK.every);
    const t = time - (slot + 0.25 + 0.6 * random(slot, 4)) * BLINK.every;
    const reopening = BLINK.close + BLINK.hold;
    const closed =
      t < reopening ? clamp(t / BLINK.close, 0, 1) : 1 - clamp((t - reopening) / BLINK.open, 0, 1);
    eyelids.visible = closed > 0;
    eyelids.children.forEach((lid) => (lid.scale.y = Math.max(closed, 0.01)));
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
    updateBody();
    render();
  }

  /** Reduced motion: the finished pose, only turned by the visitor. */
  function drawStill() {
    time = Math.max(time, INTRO.duration);
    updateWorld();
    character.scale.y = 1;
    eyelids.visible = false;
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
    state: () => ({ time, yaw, blinking: eyelids.visible }),
  };
}
