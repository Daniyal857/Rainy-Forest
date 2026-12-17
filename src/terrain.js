import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, texture, positionWorld, attribute, varying, mix, smoothstep, max,
  mx_noise_float, floor, fract, sin, exp, hash, normalize, cameraViewMatrix, normalWorldGeometry, uniform,
  mrt, length, dot, cos, Loop, output,
} from 'three/tsl';
import { fbm2, simplex2, smoothstep as ss } from './noise.js';
import { weather, wetSurface } from './weather.js';

export const WORLD = 150;           // terrain size (m)
const RES = 300;                     // grid cells per side (0.5 m)

// ------------------------------------------------------------------ layout (CPU)
export const streamX = (z) => 5.5 * Math.sin(z * 0.045 + 0.6) + 2.6 * Math.sin(z * 0.115 + 1.3);
export const streamDist = (x, z) => Math.abs(x - streamX(z));

export function heightAt(x, z) {
  const r = Math.hypot(x, z);
  let h = fbm2(x * 0.018, z * 0.018, 4) * 2.2 + fbm2(x * 0.09 + 7, z * 0.09, 3) * 0.25;
  h += ss(30, 90, r) * 5.0;                       // bowl: forest rises around the clearing
  const d = streamDist(x, z);
  h -= 0.85 * (1 - ss(1.2, 7.0, d));              // sandy stream bed
  const pud = puddleField(x, z);
  h -= 0.07 * ss(0.45, 0.8, pud) * (1 - ss(2.5, 6, d));
  return h;
}

export function puddleField(x, z) {
  return fbm2(x * 0.11 + 31, z * 0.11 - 4, 3) * 0.5 + 0.5;
}

/** CPU splat weights: [sand, moss, grass, forest] */
export function splatAt(x, z, mossBoost = 0) {
  const d = streamDist(x, z) + simplex2(x * 0.25, z * 0.25) * 1.2;
  const sand = 1 - ss(3.6, 6.4, d);
  const forestN = fbm2(x * 0.035 + 50, z * 0.035, 3) * 0.5 + 0.5;
  const r = Math.hypot(x, z);
  let forest = ss(0.42, 0.7, forestN + ss(18, 45, r) * 0.45) * (1 - sand);
  const mossN = fbm2(x * 0.07 - 20, z * 0.07 + 9, 3) * 0.5 + 0.5;
  let moss = Math.min(1, ss(0.5, 0.72, mossN) + mossBoost) * (1 - sand);
  // moss loves the damp stream banks
  moss = Math.max(moss, (1 - ss(5.5, 9.5, d)) * (1 - sand) * 0.85);
  let grass = Math.max(0, 1 - sand - forest * 0.9);
  const sum = sand + moss + grass + forest + 1e-5;
  return [sand / sum, moss / sum, grass / sum, forest / sum];
}

// ------------------------------------------------------------------ textures
const loader = new THREE.TextureLoader();
function loadTex(url, srgb) {
  const t = loader.load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function loadSet(name) {
  return {
    albedo: loadTex(`textures/${name}_albedo.jpg`, true),
    normal: loadTex(`textures/${name}_normal.png`, false),
    data: loadTex(`textures/${name}_data.png`, false),
  };
}

// anti-tiling: sample at two rotated scales, blend with a low-frequency noise
const ROT = Math.PI * 0.27;
function sampleSet(set, uvBase, scale, blend) {
  const uvA = uvBase.mul(scale);
  const c = Math.cos(ROT), s = Math.sin(ROT);
  const uvR = vec2(uvBase.x.mul(c).sub(uvBase.y.mul(s)), uvBase.x.mul(s).add(uvBase.y.mul(c)))
    .mul(scale * 0.41).add(vec2(0.37, 0.71));
  const a1 = texture(set.albedo, uvA), a2 = texture(set.albedo, uvR);
  const n1 = texture(set.normal, uvA), n2 = texture(set.normal, uvR);
  const d1 = texture(set.data, uvA), d2 = texture(set.data, uvR);
  // rotate the 2nd normal sample back
  const nr2 = n2.xyz.mul(2).sub(1);
  const nb = vec3(nr2.x.mul(c).add(nr2.y.mul(s)), nr2.y.mul(c).sub(nr2.x.mul(s)), nr2.z);
  return {
    albedo: mix(a1.rgb, a2.rgb, blend),
    normal: mix(n1.xyz.mul(2).sub(1), nb, blend),
    data: mix(d1.rgb, d2.rgb, blend), // r=height g=rough b=ao
  };
}

// ------------------------------------------------------------------ rain ripples
// Procedural impact rings, several layers of jittered cells, each cell
// spawning a ring at a random phase. Returns a tangent-space normal offset.
export const rainRipples = Fn(([p, t, intensity]) => {
  const n = vec2(0).toVar();
  Loop(3, ({ i }) => {
    const fi = float(i);
    const q = p.mul(float(2.6).add(fi.mul(0.9))).add(vec2(fi.mul(17.3), fi.mul(9.1)));
    const cell = floor(q);
    const f = fract(q);
    const seed = cell.x.add(cell.y.mul(131)).add(fi.mul(977)).add(100000).mul(8);
    const r1 = hash(seed);
    const r2 = hash(seed.add(1));
    const r3 = hash(seed.add(2));
    const r4 = hash(seed.add(3));
    const center = vec2(r1, r2).mul(0.6).add(0.2);
    const age = fract(t.mul(float(0.7).add(r4.mul(0.5))).add(r3));
    const d = f.sub(center);
    const dist = length(d).max(1e-4);
    const ring = dist.sub(age.mul(0.42)).mul(38);
    const wave = cos(ring.mul(2.2)).mul(exp(ring.mul(ring).mul(-0.35)));
    const amp = age.oneMinus().pow(2).mul(r4.lessThan(intensity).select(float(1), float(0)));
    n.addAssign(d.div(dist).mul(wave).mul(amp));
  });
  return n.mul(0.22);
});

// ------------------------------------------------------------------ mesh + material
export function createTerrain({ mossStamps = [] } = {}) {
  const geo = new THREE.PlaneGeometry(WORLD, WORLD, RES, RES);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const splat = new Float32Array(pos.count * 4);
  const pud = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, heightAt(x, z));
    let boost = 0;
    for (const s of mossStamps) {
      const dd = Math.hypot(x - s.x, z - s.z);
      boost = Math.max(boost, (1 - ss(s.r * 0.6, s.r * 1.6, dd)) * s.k);
    }
    const w = splatAt(x, z, boost);
    splat.set(w, i * 4);
    pud[i] = puddleField(x, z) * (1 - ss(2.2, 5.5, streamDist(x, z)));
  }
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  geo.setAttribute('puddle', new THREE.BufferAttribute(pud, 1));
  geo.computeVertexNormals();

  const sets = { sand: loadSet('sand'), moss: loadSet('moss'), forest: loadSet('forest') };
  const mat = new THREE.MeshStandardNodeMaterial();

  const wp = positionWorld;
  const uvW = vec2(wp.x, wp.z.negate());
  const blend = varying(smoothstep(-0.25, 0.25, mx_noise_float(vec3(wp.x.mul(0.06), 0.0, wp.z.mul(0.06)))));
  const variation = varying(mx_noise_float(vec3(wp.x.mul(0.025), 3.0, wp.z.mul(0.025))).mul(0.5).add(0.5));
  const w = attribute('splat', 'vec4');
  const puddleAttr = attribute('puddle', 'float');

  const S = sampleSet(sets.sand, uvW, 0.22, blend);
  S.albedo = S.albedo.mul(vec3(0.62, 0.56, 0.5));
  const M = sampleSet(sets.moss, uvW, 0.35, blend);
  const F = sampleSet(sets.forest, uvW, 0.2, blend);
  // grass soil: forest floor texture re-tinted green-brown at a different scale
  const G = sampleSet(sets.forest, uvW.add(vec2(13.7, 5.1)), 0.31, blend.oneMinus());
  const gAlb = mix(G.albedo.mul(vec3(0.55, 0.62, 0.32)), vec3(0.09, 0.11, 0.04), 0.35);

  // height-based blending: higher texels win at the boundaries
  const depth = float(0.18);
  const aS = w.x.add(S.data.r.mul(0.5));
  const aM = w.y.add(M.data.r.mul(0.6));
  const aG = w.z.add(G.data.r.mul(0.3));
  const aF = w.w.add(F.data.r.mul(0.45));
  const ma = max(max(aS, aM), max(aG, aF)).sub(depth);
  const bS = aS.sub(ma).max(0), bM = aM.sub(ma).max(0), bG = aG.sub(ma).max(0), bF = aF.sub(ma).max(0);
  const bSum = bS.add(bM).add(bG).add(bF).add(1e-4);
  const kS = bS.div(bSum), kM = bM.div(bSum), kG = bG.div(bSum), kF = bF.div(bSum);

  let albedo = S.albedo.mul(kS).add(M.albedo.mul(kM)).add(gAlb.mul(kG)).add(F.albedo.mul(kF));
  albedo = albedo.mul(mix(float(0.82), float(1.12), variation));
  const tn = S.normal.mul(kS).add(M.normal.mul(kM)).add(G.normal.mul(kG)).add(F.normal.mul(kF));
  const rough0 = S.data.g.mul(kS).add(M.data.g.mul(kM)).add(G.data.g.mul(kG)).add(F.data.g.mul(kF));
  const ao = S.data.b.mul(kS).add(M.data.b.mul(kM)).add(G.data.b.mul(kG)).add(F.data.b.mul(kF));
  const hBlend = S.data.r.mul(kS).add(M.data.r.mul(kM)).add(F.data.r.mul(kF)).add(G.data.r.mul(kG));
  const porosity = kS.mul(1.0).add(kM.mul(0.75)).add(kG.mul(0.8)).add(kF.mul(0.85));

  // puddles grow with wetness, sit in the low texels of the height map
  const pThresh = float(1.02).sub(weather.wetness.mul(0.5));
  const puddle = smoothstep(pThresh, pThresh.add(0.07), puddleAttr.sub(hBlend.mul(0.12)).add(0.06));
  // damp ring around puddles (capillary wet sand)
  const shore = smoothstep(pThresh.sub(0.12), pThresh, puddleAttr.sub(hBlend.mul(0.12)).add(0.06));

  const wet = wetSurface(albedo, rough0, porosity.add(shore.mul(0.3)).min(1));
  // muddy water tint
  const water = mix(wet.albedo, wet.albedo.mul(vec3(0.42, 0.40, 0.36)).add(vec3(0.004, 0.005, 0.004)), puddle);
  const rough = mix(wet.roughness, float(0.035), puddle);

  // normals: texture detail flattened by water film; ripples on puddles + light ripples on wet sand
  const rip = rainRipples(uvW.mul(1.6), weather.time, weather.rain);
  const flatten = mix(float(1), float(0.35), wet.film).mul(puddle.oneMinus());
  const nTS = vec3(tn.x.mul(flatten).add(rip.x.mul(puddle.mul(0.9).add(wet.film.mul(0.12)))),
    tn.y.mul(flatten).add(rip.y.mul(puddle.mul(0.9).add(wet.film.mul(0.12)))), tn.z);
  // world-space TBN for a xz-mapped heightfield: T=+x, B=-z
  const N = normalWorldGeometry;
  const T = normalize(vec3(1, 0, 0).sub(N.mul(N.x)));
  const B = normalize(vec3(0, 0, -1).sub(N.mul(N.z.negate())));
  const nW = normalize(T.mul(nTS.x).add(B.mul(nTS.y)).add(N.mul(nTS.z)));

  mat.colorNode = water;
  mat.roughnessNode = rough;
  mat.metalnessNode = float(0);
  mat.aoNode = mix(ao, float(1), puddle).mul(0.7).add(0.3);
  mat.normalNode = cameraViewMatrix.mul(vec4(nW, 0)).xyz.normalize();
  // tell the SSR pass where it should reflect (puddles + glossy wet film)
  mat.mrtNode = mrt({ output, metalrough: vec2(puddle.mul(0.95).add(wet.film.mul(shore).mul(0.25)), rough) });

  const dbg = new URLSearchParams(location.search).get('dbg');
  if (dbg === 'puddle') { mat.colorNode = vec3(0); mat.emissiveNode = vec3(puddle, shore, kS); }
  if (dbg === 'normal') { mat.colorNode = vec3(0); mat.emissiveNode = nW.mul(0.5).add(0.5); }
  if (dbg && dbg.startsWith('mirror')) { mat.roughnessNode = float(0.03); mat.colorNode = vec3(0.02); }
  if (dbg === 'mirror2') { mat.normalNode = null; }
  if (dbg === 'mirror3') { mat.mrtNode = null; }
  if (dbg === 'mirror4') { mat.aoNode = null; }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
