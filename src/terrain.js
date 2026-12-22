import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, texture, positionWorld, attribute, varying, mix, smoothstep, max,
  mx_noise_float, floor, fract, sin, exp, hash, normalize, cameraViewMatrix, normalWorldGeometry, uniform,
  mrt, length, dot, cos, Loop, output, dFdx, dFdy, step, mx_noise_vec3, abs, If,
} from 'three/tsl';
import { fbm2, simplex2, smoothstep as ss } from './noise.js';
import { weather, wetSurface } from './weather.js';
import { loadTexture } from './textures.js';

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

// Stream water (Step 4): the surface sits WATER_DEPTH above the bed centreline,
// so the depth at any point is analytic: waterLevel(z) - heightAt(x, z).
export const WATER_DEPTH = 0.2;
export const waterLevel = (z) => heightAt(streamX(z), z) + WATER_DEPTH;
export const waterDepth = (x, z) => waterLevel(z) - heightAt(x, z);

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
const loadTex = loadTexture;
export function loadSet(name) {
  return {
    albedo: loadTex(`textures/${name}_albedo.jpg`, true),
    normal: loadTex(`textures/${name}_normal.png`, false),
    data: loadTex(`textures/${name}_data.png`, false),
  };
}

// anti-tiling: hex-tile stochastic sampling (Mikkelsen, "Practical real-time
// hex-tiling", JCGT 2022). The plane is covered by a skewed triangle grid; each
// hex vertex gets its own random offset + rotation, and the 3 surrounding
// samples are blended with barycentric weights sharpened by the height map,
// so tiles meet along pebbles/leaf edges instead of cross-fading.
// Gradients come from the unrotated uv so mip selection is seam free.
const rot2 = (v, c, s) => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)));

function sampleSet(set, uvBase, scale, { maxRot = Math.PI, hexScale = 1.7, contrast = 5.0 } = {}) {
  const uv = uvBase.mul(scale);
  const dx = dFdx(uv), dy = dFdy(uv);
  const st = uv.mul(hexScale);
  const sk = vec2(st.x.sub(st.y.mul(0.57735027)), st.y.mul(1.15470054));
  const base = floor(sk);
  const f = fract(sk);
  const z = float(1).sub(f.x).sub(f.y);
  const sFlag = step(0, z.negate());
  const s2 = sFlag.mul(2).sub(1);
  const w = [z.negate().mul(s2), sFlag.sub(f.y.mul(s2)), sFlag.sub(f.x.mul(s2))];
  const verts = [base.add(vec2(sFlag, sFlag)), base.add(vec2(sFlag, sFlag.oneMinus())), base.add(vec2(sFlag.oneMinus(), sFlag))];

  const taps = verts.map((v) => {
    // hash() casts to uint: keep the seed positive and integral (hex coords stay well inside ±512)
    const seed = v.x.add(512).mul(1031).add(v.y.add(512));
    const ang = hash(seed).sub(0.5).mul(2 * maxRot);
    const c = cos(ang), s = sin(ang);
    const off = vec2(hash(seed.add(1999993)), hash(seed.add(3999971))).mul(8.0);
    const uvR = rot2(uv, c, s).add(off);
    const gx = rot2(dx, c, s), gy = rot2(dy, c, s);
    const a = texture(set.albedo, uvR).grad(gx, gy).rgb;
    const nRaw = texture(set.normal, uvR).grad(gx, gy).xyz.mul(2).sub(1);
    // rotate the tangent-space normal back into the unrotated frame
    const n = vec3(nRaw.x.mul(c).add(nRaw.y.mul(s)), nRaw.y.mul(c).sub(nRaw.x.mul(s)), nRaw.z);
    const d = texture(set.data, uvR).grad(gx, gy).rgb;
    return { a, n, d };
  });
  const k = taps.map((t, i) => w[i].max(0).pow(3).mul(exp(t.d.r.mul(contrast))));
  const sum = k[0].add(k[1]).add(k[2]).add(1e-5);
  const mixT = (key) => taps[0][key].mul(k[0]).add(taps[1][key].mul(k[1])).add(taps[2][key].mul(k[2])).div(sum);
  return { albedo: mixT('a'), normal: mixT('n'), data: mixT('d') }; // data: r=height g=rough b=ao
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
  const wat = new Float32Array(pos.count * 3);   // depth, flow.x, flow.z (m/s)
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
    // signed water depth, clamped so far-off ground doesn't waste precision
    const sd = streamDist(x, z);
    wat[i * 3] = sd < 9 ? Math.max(-0.5, waterLevel(z) - pos.getY(i)) : -0.5;
    if (sd < 9) {
      // flow: along the stream tangent, downhill on the water level; fastest on
      // the centreline and where the level drops steeply
      // one downstream direction (-z) everywhere: the level follows the bed and
      // isn't monotonic, and a downhill sign flipped the flow 35x along the
      // stream, with currents colliding in the clearing (QA #19). Where the level
      // drops toward -z the water runs faster (riffles); where it rises the
      // water is slow (pools).
      const dz = 0.5;
      const drop = (waterLevel(z + dz) - waterLevel(z - dz)) / (2 * dz);
      const tx = (streamX(z + dz) - streamX(z - dz)) / (2 * dz);
      const k = Math.hypot(tx, 1);
      const speed = (0.16 + Math.min(Math.max(drop, 0), 0.12) * 4) * Math.max(0.25, 1 - (sd / 4) ** 2);
      wat[i * 3 + 1] = -(tx / k) * speed;
      wat[i * 3 + 2] = -(1 / k) * speed;
    }
  }
  geo.setAttribute('water', new THREE.BufferAttribute(wat, 3));
  geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  geo.setAttribute('puddle', new THREE.BufferAttribute(pud, 1));
  geo.computeVertexNormals();

  const sets = { sand: loadSet('sand'), moss: loadSet('moss'), forest: loadSet('forest') };
  const mat = new THREE.MeshStandardNodeMaterial();

  const wp = positionWorld;
  const uvW = vec2(wp.x, wp.z.negate());
  const variation = varying(mx_noise_float(vec3(wp.x.mul(0.025), 3.0, wp.z.mul(0.025))).mul(0.5).add(0.5));
  const w = attribute('splat', 'vec4');
  const puddleAttr = attribute('puddle', 'float');

  const S = sampleSet(sets.sand, uvW, 0.22, { maxRot: 0.35 }); // keep wind-ripple direction
  // D5: a forest creek bed, not a beach: darker wet sand (x0.65), with silt
  // patches and drifted leaf litter in the low spots (below)
  S.albedo = S.albedo.mul(vec3(0.62, 0.56, 0.5).mul(0.65));
  S.normal = vec3(S.normal.xy.mul(0.5), S.normal.z);   // fainter dune ripples
  const M = sampleSet(sets.moss, uvW, 0.35);
  const F = sampleSet(sets.forest, uvW, 0.45); // ~2.2 m tile: 6-14 cm leaves
  // grass soil: forest floor texture re-tinted green-brown at a different scale
  // grass soil re-uses the forest-floor taps (same texture), only re-tinted:
  // saves 9 texture fetches + 9 hashes per terrain pixel
  const G = F;
  // grass soil reads as dense low grass between clumps (mid-blade ART target)
  const gAlb = mix(G.albedo.mul(vec3(0.5, 0.66, 0.3)), vec3(0.065, 0.11, 0.025), 0.55);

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

  // silt (smooth, grey-brown) and leaf drifts (forest-floor texture) in the bed
  const bedN = Fn(() => {   // only bed pixels pay for the silt noise (QA #19)
    const n = float(0.5).toVar();
    If(w.x.greaterThan(0.001), () => { n.assign(mx_noise_float(vec3(wp.x.mul(0.32), 1.7, wp.z.mul(0.32))).mul(0.5).add(0.5)); });
    return n;
  })();
  const silt = smoothstep(0.55, 0.7, bedN).mul(kS);
  const litter = smoothstep(0.3, 0.6, S.data.r.add(bedN.mul(0.5)).sub(0.35)).oneMinus().mul(kS).mul(0.4);
  const sAlb = mix(mix(S.albedo, vec3(0.055, 0.05, 0.042), silt), F.albedo.mul(0.8), litter);
  let albedo = sAlb.mul(kS).add(M.albedo.mul(kM)).add(gAlb.mul(kG)).add(F.albedo.mul(kF));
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
  // Clear puddles: the albedo is the submerged bed (visible, slightly darker and
  // cooler); the surface is a near-mirror whose normal only carries the rain
  // ripples, and SSR (additive in post.js) supplies the reflections.
  // saturated, darker submerged bed with a faint cool water-column tint
  const bedLum = dot(wet.albedo, vec3(0.3, 0.59, 0.11));
  const bedSat = mix(vec3(bedLum), wet.albedo, 1.25).max(0);
  // past the shallow rim the bed falls to ~0.045 linear so the reflection reads
  const deep = smoothstep(pThresh.add(0.03), pThresh.add(0.16), puddleAttr.sub(hBlend.mul(0.12)).add(0.06));
  const shallowBed = bedSat.mul(vec3(0.52, 0.56, 0.58));
  const deepBed = bedSat.mul(0.12).add(vec3(0.03, 0.034, 0.036));
  const bed = mix(wet.albedo, mix(shallowBed, deepBed, deep), puddle);
  let rough = mix(wet.roughness, float(0.04), puddle);

  // ---------------------------------------------------------------- stream water (Step 4)
  // Depth is analytic (CPU attribute); the edge follows the texture height so
  // the waterline hugs pebbles and ripples instead of the 0.5 m vertex grid.
  const waterAttr = attribute('water', 'vec3');
  const wDepth = waterAttr.x.add(hBlend.sub(0.5).mul(0.04));
  const wMask = smoothstep(0.0, 0.015, wDepth);
  const flow = waterAttr.yz;
  // flow-mapped waves (Vlachos 2010): two phases half a cycle apart, crossfaded
  // by a triangle wave; a noise offset on the phase hides the pulse
  const CYCLE = 1.8;
  const pw = vec2(wp.x, wp.z);
  // only water pixels pay for the noise (the rest of the terrain skips it)
  const wv = Fn(() => {
  const w = vec3(0).toVar('waves');
  If(wDepth.greaterThan(-0.01), () => {
    const jitter = mx_noise_float(vec3(wp.x.mul(0.35), 7.0, wp.z.mul(0.35))).mul(0.6);
    const ph0 = fract(weather.time.div(CYCLE).add(jitter));
    const ph1 = fract(ph0.add(0.5));
    const wgt = abs(ph0.sub(0.5)).mul(2);
    const wavesAt = (ph, o) => {
      const q = pw.sub(flow.mul(ph.mul(CYCLE))).add(o);
      const a = mx_noise_vec3(vec3(q.x.mul(1.4), q.y.mul(1.4), 3.1)).xy;
      const b = mx_noise_vec3(vec3(q.x.mul(3.1), q.y.mul(3.1), 9.7)).xy.mul(0.3);
      const f = mx_noise_float(vec3(q.x.mul(2.2), q.y.mul(2.2), 5.3));
      return vec3(a.add(b), f);
    };
    w.assign(mix(wavesAt(ph0, vec2(0)), wavesAt(ph1, vec2(3.7, 1.9)), wgt));
  });
  return w;
  })();
  const speed = length(flow);
  const waveAmp = speed.mul(0.14).add(0.025);
  // foam: thin water over the bed's high spots and the shoreline, broken up by
  // the same advected noise so it drifts with the current
  const wShore = smoothstep(0.0, 0.03, wDepth).oneMinus();
  const foam = smoothstep(0.5, 0.9, wShore.mul(wv.z.mul(0.8).add(0.7))).mul(wMask).mul(0.8);
  // Beer-Lambert tannin: blue absorbed most; in-scatter toward dark tea
  const wd = wDepth.max(0);
  const tans = exp(vec3(0.9, 2.0, 4.0).mul(wd.mul(-2)));
  const deepCol = vec3(0.02, 0.012, 0.005);
  const waterCol = mix(deepCol, mix(bedSat, vec3(dot(bedSat, vec3(0.33))), 0.4).mul(0.32), tans);
  const wCol = mix(waterCol, vec3(0.5, 0.52, 0.53), foam);
  const wRough = mix(weather.rain.mul(0.08).add(0.03), float(0.5), foam);   // rain-roughened (ART_TARGETS §2)
  rough = mix(rough, wRough, wMask);

  // normals: texture detail flattened by water film (and under standing water)
  const rip = rainRipples(uvW.mul(1.6), weather.time, weather.rain);
  const flatten = mix(float(1), float(0.35), wet.film).mul(mix(float(1), float(0.6), puddle));
  const ripW = wet.film.mul(0.12).mul(puddle.oneMinus());
  const nTS = vec3(tn.x.mul(flatten).add(rip.x.mul(ripW)), tn.y.mul(flatten).add(rip.y.mul(ripW)), tn.z);
  // world-space TBN for a xz-mapped heightfield: T=+x, B=-z
  const N = normalWorldGeometry;
  const T = normalize(vec3(1, 0, 0).sub(N.mul(N.x)));
  const B = normalize(vec3(0, 0, -1).sub(N.mul(N.z.negate())));
  const toW = (n) => normalize(T.mul(n.x).add(B.mul(n.y)).add(N.mul(n.z)));
  const nW = toW(nTS);
  // water surface: flat, plus ripple rings
  const nWater = toW(vec3(rip.x.mul(0.9), rip.y.mul(0.9), 1));
  // stream surface: flow waves (world xz -> tangent x, -z) + rain rings
  const nStream = toW(vec3(wv.x.mul(waveAmp).add(rip.x.mul(0.7)), wv.y.mul(waveAmp).negate().add(rip.y.mul(0.7)), 1));
  const toView = (n) => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();

  mat.colorNode = mix(bed, wCol, wMask);
  mat.roughnessNode = rough;
  mat.metalnessNode = float(0);
  mat.aoNode = mix(mix(ao, float(1), puddle.mul(0.5)).mul(0.7).add(0.3), float(1), wMask);
  mat.normalNode = toView(normalize(mix(mix(nW, nWater, puddle), nStream, wMask)));
  // tell the SSR pass where it should reflect (puddles + glossy wet film);
  // the scene MRT already writes normalView (= normalNode) for SSR
  mat.mrtNode = mrt({
    output,
    metalrough: vec2(mix(puddle.mul(0.9).add(wet.film.mul(shore).mul(0.25)), foam.oneMinus().mul(0.5), wMask), rough),
  });

  const dbg = new URLSearchParams(location.search).get('dbg');
  if (dbg === 'water') { mat.colorNode = vec3(0); mat.emissiveNode = vec3(wMask, foam, speed); }
  if (dbg === 'puddle') { mat.colorNode = vec3(0); mat.emissiveNode = vec3(puddle, shore, kS); }
  if (dbg === 'tiles') { mat.colorNode = vec3(0); mat.emissiveNode = albedo; }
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
