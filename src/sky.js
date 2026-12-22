import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, positionWorldDirection, mix, smoothstep, mx_fractal_noise_float, uniform,
  fog, positionView, positionWorld, exp, max, color, sin, dot, cameraPosition,
} from 'three/tsl';
import { wind } from './wind.js';
import { weather } from './weather.js';
import { mulberry32 } from './noise.js';

// ?freeze runs must be reproducible: seeded strikes instead of Math.random
const P = new URLSearchParams(location.search);
const rnd = P.has('freeze') ? mulberry32(+(P.get('seed') ?? 1)) : Math.random;

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.LinearSRGBColorSpace);
// Overcast lighting: the sky dome IS the light source. These HDR radiances are
// shared by the visible sky, the IBL environment and the fog in-scattering.
// Step 1 (TARGET_D1_D10 §SKY): darker zenith so the sky has a gradient, not a flat white.
const SKY_TOP = lin(0.46, 0.49, 0.54);
const SKY_HOR = lin(0.66, 0.68, 0.70);
// the IBL keeps the previous (brighter) dome; its level is set by environmentIntensity
const IBL_TOP = lin(0.66, 0.70, 0.75).multiplyScalar(0.8);
const IBL_HOR = lin(0.82, 0.84, 0.86).multiplyScalar(0.95);
export const atmosphere = {
  fogDensity: uniform(0.012),
  fogColor: uniform(lin(0.374, 0.407, 0.451)),
  heightFalloff: uniform(0.12),
  skyTop: uniform(SKY_TOP.clone()),
  skyHorizon: uniform(SKY_HOR.clone()),
  // mean radiance the ground/grass sees from the (brighter) IBL dome, for fake back-light
  skyIrradiance: uniform(IBL_TOP.clone().lerp(IBL_HOR, 0.5)),
  curtainPhase: uniform(0),   // integrated on the CPU: time x (wind + 0.4)
};

export function setupSky(scene) {
  // ---- background: overcast cloud deck, scrolling with the wind, lit by lightning
  scene.backgroundNode = Fn(() => {
    const dir = positionWorldDirection;
    const up = dir.y.max(0.0);
    let base = mix(atmosphere.skyHorizon, atmosphere.skyTop, smoothstep(0.0, 0.6, up));
    // +6% brighter band 3-8 deg above the horizon (light under the cloud deck)
    base = base.mul(float(1).add(smoothstep(0.03, 0.06, up).mul(smoothstep(0.16, 0.1, up)).mul(0.06)));
    const plane = dir.xz.div(dir.y.max(0.04)).mul(0.6);
    const drift = vec2(wind.direction.x, wind.direction.y).mul(weather.time.mul(0.018).mul(wind.strength.add(0.3)));
    const c1 = mx_fractal_noise_float(vec3(plane.add(drift), weather.time.mul(0.01)), 5, 2.0, 0.5).mul(0.5).add(0.5);
    const c2 = mx_fractal_noise_float(vec3(plane.mul(2.7).add(drift.mul(1.6)), 7.3), 3, 2.0, 0.5).mul(0.5).add(0.5);
    // contrastier deck: dark cloud bases, brighter gaps (cover ~80%)
    const n = c1.mul(0.75).add(c2.mul(0.35)).sub(0.55).mul(1.5).add(0.55);
    const cloud = smoothstep(0.42, 0.78, n.add(0.12));
    const gaps = base.mul(1.05);   // capped: max display <= 95
    let col = mix(gaps, base.mul(vec3(0.55, 0.57, 0.6)), cloud.mul(smoothstep(0.0, 0.3, up)));
    // lightning lights up the cloud bases from inside
    col = col.add(vec3(0.75, 0.8, 1.0).mul(weather.flash).mul(cloud.mul(3.0).add(1.0)));
    // fade to fog color at the horizon so the forest edge melts into mist
    col = mix(atmosphere.fogColor.mul(float(1).add(weather.flash.mul(2))), col, smoothstep(-0.02, 0.18, dir.y));
    return col;
  })();

  // ---- exponential height fog
  const dist = positionView.z.negate();
  const hf = exp(positionWorld.y.sub(1.0).max(0).mul(atmosphere.heightFalloff).negate());
  // + extra density past 40 m so the far forest rows step back into the rain (D2 rim)
  // rain fog (Step 5 / D7): heavy rain thickens the air past ~20 m, in slow
  // moving curtains (bands across the wind, drifting downwind) that hang in
  // front of the far trees
  // curtains are sampled on a sheet ~30 m out along each view ray, not at the
  // surface: the tree wall spans 30-70 m of depth, and per-surface bands
  // averaged out within every pixel column (Designer #20 measured <=1/255)
  const toFrag = vec2(positionWorld.x.sub(cameraPosition.x), positionWorld.z.sub(cameraPosition.z));
  const wxz = vec2(cameraPosition.x, cameraPosition.z).add(toFrag.add(vec2(1e-4, 0)).normalize().mul(30));
  const wd = vec2(wind.direction.x, wind.direction.y);
  const along = dot(wxz, wd), across = dot(wxz, vec2(wd.y.negate(), wd.x));
  const tR = atmosphere.curtainPhase;
  // ~15 m wavelength across the wind (2-3 bands span a frame), drifting
  // downwind at ~1.3 m/s, warped by a slower cross-wind wave (Designer #20)
  const bands = sin(along.mul(0.42).sub(tR.mul(0.55)).add(sin(across.mul(0.06).add(tR.mul(0.07))).mul(2.2)))
    .mul(0.7).add(sin(along.mul(0.11).sub(tR.mul(0.21)).add(across.mul(0.02))).mul(0.3));
  const curtain = bands.mul(0.95).add(1);
  const rainFog = dist.sub(20).max(0).mul(0.015).mul(weather.rain).mul(curtain);
  const optical = dist.mul(atmosphere.fogDensity).add(dist.sub(40).max(0).mul(0.003)).add(rainFog).mul(hf);
  const factor = float(1).sub(exp(optical.negate())).clamp(0, 0.97);
  scene.fogNode = fog(atmosphere.fogColor.mul(float(1).add(weather.flash.mul(2.5))), factor);

  // ---- environment (image-based lighting): equirect gradient sky over a dark forest ring
  const W = 256, H = 128;
  const data = new Float32Array(W * H * 4);
  const top = IBL_TOP.clone().multiplyScalar(2.6), hor = IBL_HOR.clone().multiplyScalar(2.4);
  const ground = lin(0.03, 0.028, 0.022), trees = lin(0.045, 0.055, 0.045);
  const c = new THREE.Color();
  for (let y = 0; y < H; y++) {
    const v = (y + 0.5) / H;        // DataTexture rows start at the bottom: v = 1 is straight up
    const el = (v - 0.5) * Math.PI; // elevation
    for (let x = 0; x < W; x++) {
      if (el > 0) {
        // seen from the forest floor, canopies hide the sky up to ~25-40 degrees
        const u = x / W * Math.PI * 2;
        const treeLine = 0.5 + 0.12 * Math.sin(u * 3 + 1) + 0.08 * Math.sin(u * 11) + 0.05 * Math.sin(u * 29 + 2);
        c.copy(hor).lerp(top, Math.min(1, el / 0.9));
        if (el < treeLine) c.copy(trees).lerp(hor, 0.12 * (el / treeLine) ** 3);
      } else c.copy(ground);
      const i = (y * W + x) * 4;
      data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; data[i + 3] = 1;
    }
  }
  const env = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType);
  env.mapping = THREE.EquirectangularReflectionMapping;
  env.colorSpace = THREE.LinearSRGBColorSpace;
  env.magFilter = THREE.LinearFilter;
  env.needsUpdate = true;
  scene.environment = env;
  scene.environmentIntensity = 0.6;

  // ---- lights
  const hemi = new THREE.HemisphereLight(0x9fb0c0, 0x2b2a1c, 0.06);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xe6e4dc, 1.5);
  sun.position.set(-30, 50, -18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 1; sc.far = 160;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 4;
  scene.add(sun, sun.target);

  return { sun, hemi, env };
}

// ---- lightning scheduler: double/triple flicker strikes at random intervals
export class Lightning {
  constructor(lights, onStrike) {
    this.lights = lights;
    this.onStrike = onStrike;
    // frozen test/storyboard renders get no random strikes unless &lightning is set
    this.enabled = !P.has('freeze') || P.has('lightning');
    this.next = 6 + rnd() * 8;
    this.pulses = [];
    this.baseSun = lights.sun.intensity;
    this.baseHemi = lights.hemi.intensity;
    this.sunColor = lights.sun.color.clone();
  }
  strike(now) {
    const n = 2 + Math.floor(rnd() * 3);
    let t = now;
    for (let i = 0; i < n; i++) {
      this.pulses.push({ t, peak: 0.5 + rnd() * 0.6, len: 0.06 + rnd() * 0.12 });
      t += 0.07 + rnd() * 0.18;
    }
    const distance = 0.4 + rnd() * 0.6;   // 0 near .. 1 far
    this.onStrike?.(distance);
  }
  update(now) {
    if (this.enabled && now > this.next) {
      this.strike(now);
      this.next = now + 9 + rnd() * 18;
    }
    let f = 0;
    this.pulses = this.pulses.filter((p) => now < p.t + p.len + 0.4);
    for (const p of this.pulses) {
      const dt = now - p.t;
      if (dt < 0) continue;
      f = Math.max(f, dt < p.len ? p.peak : p.peak * Math.exp(-(dt - p.len) * 18));
    }
    weather.flash.value = f;
    this.lights.sun.intensity = this.baseSun + f * 9;
    this.lights.hemi.intensity = this.baseHemi + f * 3.5;
    this.lights.sun.color.copy(this.sunColor).lerp(new THREE.Color(0xe4ecff), Math.min(1, f * 2));
  }
}
