import * as THREE from 'three';
import { random } from './voxels.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TURN = Math.PI * 2;

const INTRO = { duration: 1.5, turns: 1.5, scale: 0.55 };
const BREATH = { period: 3.6, amount: 0.012 };
const BLINK = { every: 3.8, close: 0.07, hold: 0.07, open: 0.11 };

// The cube rests in her hands, rises just above them, makes one slow turn and comes
// back. It shrinks a little on the way so that its corners clear her hands and chin.
const FLOAT = { rest: 2, rise: 1.3, hover: 9, up: 4.6, forward: 5, scale: 0.85, bob: 0.4 };
const BURST = { out: 0.5, hold: 0.25, back: 0.75 };

const DRAG = { speed: 0.009, friction: 4, clickTolerance: 6 };

const easeOut = (t) => 1 - (1 - t) ** 3;

/** `objects` maps section names to the island objects that open them. */
export function createAnimations({
  container, canvas, camera, renderer, world, character, render, objects, onSelect,
}) {
  const cube = character.getObjectByName('cube');
  const spin = character.getObjectByName('cube-spin');
  const pieces = character.getObjectByName('cube-pieces');
  const solid = character.getObjectByName('cube-solid');
  const shine = character.getObjectByName('cube-shine');
  const glint = character.getObjectByName('cube-glint');
  const eyelids = character.getObjectByName('eyelids');
  const body = character.getObjectByName('body');
  const cubeHome = cube.position.clone();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let time = 0; // seconds of animation actually played, pauses excluded
  let yaw = 0; // chosen by the visitor
  let velocity = 0;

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

  /* ---------- Floating cube ---------- */

  let floatTime = 0;

  function updateCube(delta) {
    if (time > INTRO.duration && !burst) floatTime += delta;
    const { rest, rise, hover } = FLOAT;
    const t = floatTime % (rest + rise + hover + rise);
    const lift = smoothstep(t, rest, rest + rise) - smoothstep(t, rest + rise + hover, rest + 2 * rise + hover);
    const turn = clamp((t - rest - rise) / hover, 0, 1);
    const bob = FLOAT.bob * (1 - Math.cos(turn * 3 * TURN));

    cube.position.set(cubeHome.x, cubeHome.y + FLOAT.up * lift + bob, cubeHome.z + FLOAT.forward * lift);
    cube.scale.setScalar(lerp(1, FLOAT.scale, lift));
    // Starts and stops gently, almost constant speed in between
    spin.rotation.y = TURN * turn - 0.6 * Math.sin(TURN * turn);
  }

  /* ---------- Burst ---------- */

  const homes = [];
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < pieces.count; i++) {
    pieces.getMatrixAt(i, matrix);
    homes.push(new THREE.Vector3().setFromMatrixPosition(matrix));
  }
  let burst = null;

  function startBurst() {
    if (burst || reducedMotion.matches || time < INTRO.duration) return;
    // Away from her body: the pieces that would fly backwards are sent forwards
    const up = new THREE.Vector3(0, 1, 0);
    const targets = homes.map((home, i) => {
      const direction = home.clone().normalize().applyAxisAngle(up, spin.rotation.y);
      direction.x += random(i, 1) - 0.5;
      direction.y += random(i, 2) * 0.9 - 0.25;
      direction.z = Math.abs(direction.z) + 0.5 * random(i, 3);
      return direction
        .normalize()
        .multiplyScalar(8 + 16 * random(i, 5))
        .applyAxisAngle(up, -spin.rotation.y);
    });
    burst = { time: 0, targets };
  }

  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const scale = new THREE.Vector3();

  function updateBurst(delta) {
    if (!burst) return;
    burst.time += delta;
    const { out, hold, back } = BURST;
    const spread =
      easeOut(clamp(burst.time / out, 0, 1)) - smoothstep(burst.time, out + hold, out + hold + back);
    const done = burst.time >= out + hold + back;

    homes.forEach((home, i) => {
      const amount = done ? 0 : spread;
      position.copy(home).addScaledVector(burst.targets[i], amount);
      euler.set(amount * 5 * (random(i, 6) - 0.5), amount * 5 * (random(i, 7) - 0.5), 0);
      scale.setScalar(1 + 0.35 * amount);
      pieces.setMatrixAt(i, matrix.compose(position, quaternion.setFromEuler(euler), scale));
    });
    pieces.instanceMatrix.needsUpdate = true;
    glint.visible = solid.visible = shine.visible = done;
    pieces.visible = !done;
    if (done) burst = null;
  }

  /* ---------- Objects of the island ---------- */

  function updateObjects(delta) {
    for (const object of Object.values(objects)) object.update(delta, time);
  }

  let section = null;
  function setSection(id) {
    section = id;
    for (const [name, object] of Object.entries(objects)) object.setOpen(name === id);
    if (!isRunning()) drawStill();
  }

  let highlight = null;
  function setHighlight(id) {
    if (id === highlight) return;
    highlight = id;
    for (const [name, object] of Object.entries(objects)) object.setHighlighted(name === id);
    if (!isRunning()) drawStill();
  }

  /* ---------- Mouse and touch ---------- */

  const raycaster = new THREE.Raycaster();
  raycaster.layers.enableAll();
  const pointer = new THREE.Vector2();
  // A little bigger than the cube, so it is easy to tap
  const target = new THREE.Mesh(new THREE.BoxGeometry(11, 11, 11), new THREE.MeshBasicMaterial({ visible: false }));
  spin.add(target);

  /** What is under the pointer: 'cube', a section name, or null. */
  function pick(event) {
    const box = canvas.getBoundingClientRect();
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    raycaster.setFromCamera(pointer, camera);
    const targets = [target, ...Object.values(objects).map((object) => object.target)];
    const [hit] = raycaster.intersectObjects(targets);
    if (!hit) return null;
    const [bodyHit] = raycaster.intersectObject(body); // she may be in front of it
    if (bodyHit && bodyHit.distance < hit.distance - 3) return null;
    if (hit.object === target) return 'cube';
    return Object.keys(objects).find((name) => objects[name].target === hit.object);
  }

  let drag = null;
  let wasDragged = false;

  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, startX: event.clientX, startY: event.clientY, moved: false, at: event.timeStamp };
    velocity = 0;
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return;
    if (!drag) {
      if (event.pointerType === 'mouse') {
        const picked = pick(event);
        const isObject = Boolean(picked) && picked !== 'cube';
        canvas.classList.toggle('is-over-object', isObject || (picked === 'cube' && !reducedMotion.matches));
        setHighlight(isObject ? picked : null);
      }
      return;
    }
    if (!drag.moved) {
      const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
      if (distance < DRAG.clickTolerance) return;
      drag.moved = true;
      drag.x = event.clientX;
      canvas.classList.add('is-dragging');
    }
    const change = (event.clientX - drag.x) * DRAG.speed;
    const elapsed = Math.max((event.timeStamp - drag.at) / 1000, 0.008);
    drag.x = event.clientX;
    drag.at = event.timeStamp;
    yaw += change;
    velocity = lerp(velocity, change / elapsed, 0.4);
    if (!isRunning()) drawStill();
  });

  function endDrag(event) {
    if (!drag || !event.isPrimary) return;
    wasDragged = drag.moved;
    // No momentum if the pointer stopped before letting go
    if (event.timeStamp - drag.at > 80) velocity = 0;
    velocity = clamp(velocity, -8, 8);
    drag = null;
    canvas.classList.remove('is-dragging');
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag); // the browser took over to scroll

  canvas.addEventListener('pointerleave', () => setHighlight(null));

  canvas.addEventListener('click', (event) => {
    if (wasDragged) return;
    const picked = pick(event);
    if (picked === 'cube') startBurst();
    else if (picked) {
      event.stopPropagation(); // a click outside the panel would close it
      onSelect(picked);
    }
  });

  function updateMomentum(delta) {
    if (drag || !velocity) return;
    yaw += velocity * delta;
    velocity *= Math.exp(-DRAG.friction * delta);
    if (Math.abs(velocity) < 0.01) velocity = 0;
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
    updateMomentum(delta);
    updateWorld();
    updateBody();
    updateCube(delta);
    updateBurst(delta);
    updateObjects(delta);
    render();
  }

  /** Reduced motion: the finished pose, only turned by the visitor. */
  function drawStill() {
    time = Math.max(time, INTRO.duration);
    velocity = 0;
    floatTime = 0;
    if (burst) updateBurst(Infinity);
    updateWorld();
    character.scale.y = 1;
    eyelids.visible = false;
    updateCube(0);
    updateObjects(Infinity); // the lid first,
    updateObjects(Infinity); // then the scroll that waits for it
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
    setSection,
    setHighlight,
    /** Used by the test captures */
    state: () => ({ time, yaw, floatTime, section, bursting: Boolean(burst), blinking: eyelids.visible }),
  };
}
