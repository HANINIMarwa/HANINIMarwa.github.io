import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// What each pass of the renderer draws. Lights only reach the objects of their own layer.
export const LAYER = { plain: 0, studio: 1, occluder: 2, glow: 3 };

const DAY = {
  environment: 0.42, exposure: 1.0, fill: 0.15,
  key: ['#fff0dc', 2.6], rim: ['#ffc48e', 5], cube: 0, emissive: 0.36, bloom: 0.16,
};
const NIGHT = {
  environment: 0.16, exposure: 1.0, fill: 0.85,
  key: ['#a9a2f0', 0.9], rim: ['#c3b8ff', 6], cube: 1500, emissive: 0.75, bloom: 0.85,
};

// How far she and the pieces of the cube can go, in scene units
const REACH = { x: 34, bottom: -5, top: 60 };

/** Photo studio for the character: soft surroundings, one main light, one rim light. */
export function createStudio({ renderer, scene, character, isLite }) {
  const look = { exposure: 1, bloom: 0, environment: null };
  let environment = null;
  function buildEnvironment() {
    environment?.dispose();
    const generator = new THREE.PMREMGenerator(renderer);
    environment = generator.fromScene(new RoomEnvironment(), 0.04);
    generator.dispose();
    look.environment = environment.texture;
  }
  buildEnvironment();

  const key = new THREE.DirectionalLight();
  key.position.set(-42, 72, 70);
  key.target.position.set(0, 24, 0);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(isLite ? 512 : 2048);
  key.shadow.radius = isLite ? 2 : 5;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.25;
  Object.assign(key.shadow.camera, { left: -32, right: 32, top: 36, bottom: -36, near: 20, far: 190 });

  const rim = new THREE.DirectionalLight();
  rim.position.set(46, 52, -60);
  rim.target.position.set(0, 30, 0);
  const fill = new THREE.HemisphereLight('#cbbcf0', '#6d4a6c');

  const cube = character.getObjectByName('cube');
  const gold = character.getObjectByName('cube-solid').material;
  const cubeLight = new THREE.PointLight('#ffc873', 0, 90, 2); // in front, so it reaches her face
  cubeLight.position.set(0, 5, 15);
  cube.add(cubeLight);

  const group = new THREE.Group();
  group.name = 'studio';
  group.add(key, key.target, rim, rim.target, fill);
  for (const light of [key, rim, fill, cubeLight]) light.layers.set(LAYER.studio);

  const a = new THREE.Color();
  const b = new THREE.Color();
  const mix = THREE.MathUtils.lerp;
  return {
    group,
    look,
    rebuild: buildEnvironment, // after the graphics card dropped the scene
    /** 0 = sunset, 1 = night */
    setNight(night) {
      for (const [light, name] of [[key, 'key'], [rim, 'rim']]) {
        light.color.lerpColors(a.set(DAY[name][0]), b.set(NIGHT[name][0]), night);
        light.intensity = mix(DAY[name][1], NIGHT[name][1], night);
      }
      fill.intensity = mix(DAY.fill, NIGHT.fill, night);
      cubeLight.intensity = mix(DAY.cube, NIGHT.cube, night);
      gold.emissiveIntensity = mix(DAY.emissive, NIGHT.emissive, night);
      scene.environmentIntensity = mix(DAY.environment, NIGHT.environment, night);
      look.exposure = mix(DAY.exposure, NIGHT.exposure, night);
      look.bloom = mix(DAY.bloom, NIGHT.bloom, night);
    },
  };
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`;

// Ground truth ambient occlusion (Jimenez et al. 2016): in each direction around the
// pixel, find how much of the sky the neighbouring surfaces hide.
const OCCLUSION = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform mat4 projection, inverseProjection;
  uniform vec2 texel;
  uniform float radius;
  const float PI = 3.14159265;

  vec3 viewPosition(vec2 uv) {
    vec4 p = inverseProjection * vec4(vec3(uv, textureLod(tDepth, uv, 0.0).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  vec3 shortest(vec3 a, vec3 b) { return abs(a.z) < abs(b.z) ? a : b; }

  void main() {
    if (textureLod(tDepth, vUv, 0.0).r >= 1.0) { gl_FragColor = vec4(1.0); return; }
    vec3 P = viewPosition(vUv);
    vec2 dx = vec2(texel.x, 0.0), dy = vec2(0.0, texel.y);
    vec3 N = normalize(cross(
      shortest(viewPosition(vUv + dx) - P, P - viewPosition(vUv - dx)),
      shortest(viewPosition(vUv + dy) - P, P - viewPosition(vUv - dy))));
    vec3 V = normalize(-P);
    P += N * 0.08;
    vec2 cell = mod(gl_FragCoord.xy, 4.0);
    float noise = fract(52.9829189 * fract(dot(floor(cell), vec2(0.06711056, 0.00583715)) * 16.0));
    vec2 reach = 0.5 * radius * vec2(projection[0][0], projection[1][1]) / -P.z;

    float visible = 0.0;
    for (int s = 0; s < 3; s++) {
      float phi = (float(s) + noise) * PI / 3.0;
      vec3 direction = vec3(cos(phi), sin(phi), 0.0);
      vec3 ortho = direction - dot(direction, V) * V;
      vec3 axis = normalize(cross(direction, V));
      vec3 projected = N - axis * dot(N, axis);
      float len = max(length(projected), 1e-4);
      float cosN = clamp(dot(projected, V) / len, 0.0, 1.0);
      float n = sign(dot(ortho, projected)) * acos(cosN);
      for (int k = 0; k < 2; k++) {
        float side = k == 0 ? -1.0 : 1.0;
        float horizon = -1.0;
        for (int i = 0; i < 4; i++) {
          float t = (float(i) + 0.3 + 0.7 * fract(noise * 7.0)) / 4.0;
          vec3 delta = viewPosition(vUv + side * direction.xy * reach * t * t) - P;
          float d = length(delta);
          horizon = max(horizon, mix(-1.0, dot(delta / d, V), clamp(1.0 - d * d / (radius * radius), 0.0, 1.0)));
        }
        float h = n + clamp(side * acos(clamp(horizon, -1.0, 1.0)) - n, -PI / 2.0, PI / 2.0);
        visible += len * 0.25 * (cosN + 2.0 * h * sin(n) - cos(2.0 * h - n));
      }
    }
    gl_FragColor = vec4(vec3(clamp(visible / 3.0, 0.0, 1.0)), 1.0);
  }`;

// Removes the noise of the pass above without blurring across edges
const SMOOTH = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tInput, tDepth;
  uniform vec2 texel;
  uniform mat4 inverseProjection;
  float depthAt(vec2 uv) {
    vec4 p = inverseProjection * vec4(0.0, 0.0, textureLod(tDepth, uv, 0.0).r * 2.0 - 1.0, 1.0);
    return p.z / p.w;
  }
  void main() {
    float z = depthAt(vUv), sum = 0.0, weights = 0.0;
    for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) {
      vec2 uv = vUv + (vec2(x, y) + 0.5) * texel;
      float w = exp(-abs(depthAt(uv) - z) * 0.8) + 1e-4;
      sum += textureLod(tInput, uv, 0.0).r * w;
      weights += w;
    }
    gl_FragColor = vec4(vec3(sum / weights), 1.0);
  }`;

const BLUR = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tInput, tGlowDepth, tDepth;
  uniform vec2 direction;
  uniform bool masked; // first pass: drop what is hidden behind her
  uniform vec4 area; // where tDepth is on the screen: corner and size
  vec4 read(vec2 uv) {
    vec4 c = textureLod(tInput, uv, 0.0);
    vec2 inside = (uv - area.xy) / area.zw;
    if (masked && all(equal(inside, clamp(inside, 0.0, 1.0))) &&
        textureLod(tGlowDepth, uv, 0.0).r > textureLod(tDepth, inside, 0.0).r + 0.0002) return vec4(0.0);
    return c;
  }
  void main() {
    vec4 sum = vec4(0.0);
    float weights = 0.0;
    for (int i = -6; i <= 6; i++) {
      float w = exp(-float(i * i) / 14.0);
      sum += read(vUv + float(i) * direction) * w;
      weights += w;
    }
    gl_FragColor = sum / weights;
  }`;

const FINAL = /* glsl */ `
  #include <tonemapping_pars_fragment>
  varying vec2 vUv;
  uniform sampler2D tColor, tOcclusion;
  void main() {
    vec4 c = texture2D(tColor, vUv);
    vec3 color = c.rgb / max(c.a, 1e-4) * texture2D(tOcclusion, vUv).r;
    gl_FragColor = vec4(sRGBTransferOETF(vec4(ACESFilmicToneMapping(color), 1.0)).rgb * c.a, c.a);
  }`;

const SHINE = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tGlowSmall, tGlowLarge;
  uniform float bloom;
  void main() {
    vec3 glow = bloom * (0.45 * texture2D(tGlowSmall, vUv).rgb + 0.75 * texture2D(tGlowLarge, vUv).rgb);
    glow = min(glow, 1.0);
    gl_FragColor = vec4(glow, max(glow.r, max(glow.g, glow.b)));
  }`;

/**
 * Draws the scene in layers: first the sky and the island as they are, then the character
 * with studio lights. `isLite` (phones) skips ambient occlusion and bloom.
 */
export function createPipeline({ renderer, scene, camera, look, isLite }) {
  function plain() {
    scene.environment = null;
    camera.layers.set(LAYER.plain);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
  }

  if (isLite) {
    return {
      setSize() {},
      render() {
        const shadows = renderer.shadowMap.needsUpdate;
        plain();
        renderer.shadowMap.needsUpdate = shadows;
        camera.layers.set(LAYER.studio);
        scene.environment = look.environment;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = look.exposure;
        renderer.autoClear = false;
        renderer.render(scene, camera);
        renderer.autoClear = true;
      },
    };
  }

  const target = (options) => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, ...options });
  const half = { type: THREE.HalfFloatType };
  const color = target({ ...half, depthBuffer: true, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  const glow = target({ ...half, depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1) });
  const occlusion = [target(), target()];
  const small = [target(half), target(half)];
  const large = [target(half), target(half)];

  const pass = (fragmentShader, uniforms, options) =>
    new FullScreenQuad(new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([name, value]) => [name, { value }])),
      ...options,
    }));
  const texel = new THREE.Vector2();
  // The costly passes only cover the part of the screen around her, seen by this camera
  const close = camera.clone();
  const area = new THREE.Vector4(0, 0, 1, 1);
  const matrices = { projection: close.projectionMatrix, inverseProjection: close.projectionMatrixInverse };
  const occlude = pass(OCCLUSION, { tDepth: color.depthTexture, texel, radius: 5, ...matrices });
  const smooth = pass(SMOOTH, {
    tInput: occlusion[0].texture, tDepth: color.depthTexture, texel, inverseProjection: close.projectionMatrixInverse,
  });
  const blur = pass(BLUR, {
    tInput: null, tGlowDepth: glow.depthTexture, tDepth: color.depthTexture, direction: new THREE.Vector2(), masked: false, area,
  });
  const over = { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor };
  const final = pass(FINAL, {
    tColor: color.texture, tOcclusion: occlusion[1].texture, toneMappingExposure: 1,
  }, { ...over, blendDst: THREE.OneMinusSrcAlphaFactor });
  const shine = pass(SHINE, {
    tGlowSmall: small[1].texture, tGlowLarge: large[1].texture, bloom: 0,
  }, { ...over, blendDst: THREE.OneMinusSrcColorFactor }); // lightens, never darkens
  // Island and objects, drawn without any colour
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false });

  function draw(quad, to) {
    renderer.setRenderTarget(to);
    quad.render(renderer);
  }

  function spread(from, pair, masked) {
    const { uniforms } = blur.material;
    const { width, height } = pair[0];
    uniforms.tInput.value = from;
    uniforms.masked.value = masked;
    uniforms.direction.value.set(1 / width, 0);
    draw(blur, pair[0]);
    uniforms.tInput.value = pair[0].texture;
    uniforms.masked.value = false;
    uniforms.direction.value.set(0, 1 / height);
    draw(blur, pair[1]);
  }

  return {
    setSize(width, height) {
      const at = (scale) => [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
      camera.updateMatrixWorld();
      const low = new THREE.Vector3(-REACH.x, REACH.bottom, 18).project(camera);
      const high = new THREE.Vector3(REACH.x, REACH.top, 18).project(camera);
      const pixel = (value, size) => THREE.MathUtils.clamp(Math.round(((value + 1) / 2) * size), 0, size);
      const x = pixel(low.x, width);
      const y = pixel(low.y, height);
      const w = Math.max(1, pixel(high.x, width) - x);
      const h = Math.max(1, pixel(high.y, height) - y);
      area.set(x / width, y / height, w / width, h / height);
      close.copy(camera);
      close.setViewOffset(width, height, x, height - y - h, w, h);
      close.updateMatrixWorld();
      color.setSize(w, h);
      glow.setSize(...at(1 / 4));
      occlusion.forEach((item) => item.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
      small.forEach((item) => item.setSize(...at(1 / 4)));
      large.forEach((item) => item.setSize(...at(1 / 12)));
      texel.set(2 / w, 2 / h);
    },
    render() {
      const shadows = renderer.shadowMap.needsUpdate;
      plain();

      // The island only hides what is behind it here
      close.layers.set(LAYER.occluder);
      scene.overrideMaterial = depthOnly;
      renderer.setRenderTarget(color);
      renderer.render(scene, close);
      scene.overrideMaterial = null;

      renderer.shadowMap.needsUpdate = shadows;
      close.layers.set(LAYER.studio);
      scene.environment = look.environment;
      renderer.autoClear = false;
      renderer.render(scene, close);
      renderer.autoClear = true;

      draw(occlude, occlusion[0]);
      draw(smooth, occlusion[1]);

      camera.layers.set(LAYER.glow);
      renderer.setRenderTarget(glow);
      renderer.render(scene, camera);
      spread(glow.texture, small, true);
      spread(small[1].texture, large, false);

      renderer.autoClear = false;
      shine.material.uniforms.bloom.value = look.bloom;
      final.material.uniforms.toneMappingExposure.value = look.exposure;
      const screen = renderer.getSize(new THREE.Vector2());
      renderer.setViewport(area.x * screen.x, area.y * screen.y, area.z * screen.x, area.w * screen.y);
      draw(final, null);
      renderer.setViewport(0, 0, screen.x, screen.y);
      draw(shine, null);
      renderer.autoClear = true;
      camera.layers.set(LAYER.plain);
    },
  };
}
