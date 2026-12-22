import * as THREE from 'three/webgpu';
import { loadTexture } from './textures.js';
import {
  Fn, float, vec2, vec3, vec4, uv, texture, positionLocal, modelWorldMatrix, modelWorldMatrixInverse,
  normalMap, mix, smoothstep, mx_noise_float, positionWorld, normalWorld, hash, sin, uniform, dot,
  normalLocal, vertexIndex, attribute, varying, color, cameraPosition,
} from 'three/tsl';
import { Tree, TreePreset } from '@dgreenheck/ez-tree';
import { wind, gust, flutter } from './wind.js';
import { weather, wetSurface } from './weather.js';
import { atmosphere } from './sky.js';
import { heightAt, streamDist } from './terrain.js';
import { mulberry32 } from './noise.js';

const SPECIES = [
  { preset: 'Oak Large', seeds: [1702, 77, 4021], h: [15, 19], weight: 3, minR: 6 },
  { preset: 'Ash Large', seeds: [12, 913], h: [16, 21], weight: 3, minR: 6 },
  { preset: 'Aspen Medium', seeds: [5, 808], h: [11, 15], weight: 2, minR: 4 },
  { preset: 'Pine Large', seeds: [3, 66, 2024], h: [17, 23], weight: 3, minR: 5 },
  { preset: 'Oak Medium', seeds: [44], h: [8, 11], weight: 1.5, minR: 4 },
  { preset: 'Bush 1', seeds: [1, 2], h: [1.4, 2.4], weight: 2.5, minR: 2, bush: true },
  { preset: 'Bush 2', seeds: [3], h: [1.2, 2.0], weight: 1.5, minR: 2, bush: true },
  { preset: 'Bush 3', seeds: [4], h: [1.0, 1.8], weight: 1.5, minR: 2, bush: true },
];

// ------------------------------------------------------------------ wind deformation (local space)
function windOffset(H, isLeaf, stiffness) {
  return Fn(() => {
    const p = positionLocal;
    const origin = modelWorldMatrix.mul(vec4(0, 0, 0, 1));
    const dirW = vec4(wind.direction.x, 0, wind.direction.y, 0);
    const dirL = modelWorldMatrixInverse.mul(dirW).xyz.normalize();
    const g = gust(origin.xz);
    const h = p.y.div(H).clamp(0, 1.2);
    const h2 = h.mul(h);
    const phase0 = origin.x.mul(0.37).add(origin.z.mul(0.21));
    const s = wind.strength.mul(stiffness);
    // 1) whole-tree bend in the wind direction (+ slow oscillation)
    const bend = s.mul(float(0.12).add(g)).mul(H * 0.028).mul(h2)
      .add(flutter(phase0, float(0.55)).mul(s).mul(H * 0.009).mul(h2));
    // 2) branch-level sway: grows with distance from the trunk axis
    const radial = vec2(p.x, p.z).length().div(H * 0.35).clamp(0, 1.5);
    const bphase = dot(p, vec3(0.13, 0.07, 0.11)).add(phase0);
    const bsway = flutter(bphase, float(1.6)).mul(s).mul(float(0.3).add(g)).mul(radial.pow(1.5)).mul(H * 0.006);
    let off = dirL.mul(bend.add(bsway)).add(vec3(0, bsway.mul(0.6), 0));
    if (isLeaf) {
      // 3) leaf flutter, strongest at the tip of each leaf card
      const lphase = hash(vertexIndex.div(4)).mul(6.283);
      const tip = uv().y;
      const fl = sin(wind.time.mul(float(7).add(g.mul(5))).add(lphase)).mul(s).mul(float(0.25).add(g)).mul(tip).mul(H * 0.004);
      off = off.add(vec3(fl, fl.mul(0.7), fl.mul(-0.6)));
    }
    return p.add(off);
  })();
}

// ------------------------------------------------------------------ materials
const mossSet = { albedo: loadTexture('textures/moss_albedo.jpg', true) };

function barkMaterial(src, H, bush) {
  const m = new THREE.MeshStandardNodeMaterial();
  const rep = src.map ? vec2(src.map.repeat.x, src.map.repeat.y) : vec2(1, 1);
  const tuv = uv().mul(rep);
  const tint = color(src.color);
  let albedo = src.map ? texture(src.map, tuv).rgb.mul(tint) : tint;
  let rough = src.roughnessMap ? texture(src.roughnessMap, tuv).g : float(0.9);
  // moss creeping up the trunk on the windward/north side, mostly near the ground
  const hN = positionLocal.y.div(H);
  const n = mx_noise_float(positionLocal.mul(vec3(0.35, 0.12, 0.35))).mul(0.5).add(0.5);
  const side = normalWorld.dot(vec3(-0.5, 0.25, -0.8).normalize()).mul(0.5).add(0.5);
  // Step 3 (GAP_REVIEW §3.4): a solid moss band at the base (~0-1.5 m on a 17 m tree) +
  // windward/north streaks higher up, broken up by noise
  const baseBand = smoothstep(0.11, 0.03, hN).mul(n.mul(0.5).add(0.6));
  const moss = bush ? float(0) : smoothstep(0.45, 0.7, n.mul(side).add(smoothstep(0.35, 0.0, hN).mul(0.45))).max(baseBand.clamp(0, 1));
  const mossCol = texture(mossSet.albedo, tuv.mul(2.3)).rgb.mul(0.9);
  albedo = mix(albedo, mossCol, moss);
  // pale grey-green lichen patches on the upper trunk
  const lich = mx_noise_float(positionLocal.mul(vec3(1.3, 0.6, 1.3)).add(7.1)).mul(0.5).add(0.5);
  const lichen = bush ? float(0) : smoothstep(0.68, 0.74, lich).mul(smoothstep(0.08, 0.2, hN)).mul(moss.oneMinus()).mul(0.7);
  albedo = mix(albedo, vec3(0.28, 0.31, 0.24), lichen);
  rough = mix(rough, float(0.95), moss);
  // rain streaks: water running down the bark is uneven
  const streak = mx_noise_float(vec3(positionLocal.x.mul(2), positionLocal.y.mul(0.08), positionLocal.z.mul(2))).mul(0.5).add(0.5);
  const exposure = smoothstep(0.1, 0.9, streak).mul(0.5).add(0.5);
  const wet = wetSurface(albedo, rough, mix(float(0.65), float(0.8), moss), exposure);
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness;
  if (src.normalMap) m.normalNode = normalMap(texture(src.normalMap, tuv), vec2(1.2, 1.2));
  if (src.aoMap) m.aoNode = texture(src.aoMap, tuv).r;
  m.positionNode = windOffset(H, false, bush ? 1.6 : 1.0);
  return m;
}

function leafMaterial(src, H, bush, crown) {
  const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, transparent: false });
  m.specularIntensity = 0.35;
  const tex = texture(src.map);
  // per-card hue variation + darker inner crown (cheap self-shadowing)
  const card = varying(hash(vertexIndex.div(4)));
  const inner = varying(positionLocal.xz.length().div(H * 0.4).clamp(0, 1));
  const heightK = varying(positionLocal.y.div(H).clamp(0, 1));
  const tint = color(src.color);
  let albedo = tex.rgb.mul(tint).mul(mix(vec3(0.75, 0.82, 0.7), vec3(1.15, 1.1, 0.9), card));
  albedo = albedo.mul(mix(float(0.8), float(1.0), inner.mul(0.6).add(heightK.mul(0.4))));
  // Step 3 crown occlusion (GAP_REVIEW §3.1): how deep inside the crown volume a leaf sits.
  // shell = 1 on the crown surface, 0 at its centre; the underside is darker too.
  const rel = positionLocal.sub(vec3(crown.c.x, crown.c.y, crown.c.z)).div(vec3(crown.h.x, crown.h.y, crown.h.z));
  const shell = varying(rel.length().clamp(0, 1));
  const under = varying(smoothstep(-1.0, 0.2, rel.y));
  const crownAO = mix(float(0.22), float(1.0), smoothstep(0.3, 0.95, shell)).mul(mix(float(0.55), float(1), under));
  const wet = wetSurface(albedo, float(0.55), float(0.35));
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness.max(0.48);
  m.opacityNode = tex.a;
  m.alphaTest = src.alphaTest ?? 0.5;
  m.positionNode = windOffset(H, true, bush ? 1.6 : 1.0);
  // fake translucency: light leaking through backlit leaves
  // + sky light on the outer shell of the crown: Step 1 lowered the IBL to 0.6 for the
  // ground; outer leaves see open sky and should stay lit (Designer: 08 lit leaves 22-32)
  m.aoNode = crownAO;
  // sky light on the outer shell (Step 1) + translucency: looking up/through the crown
  // toward the bright sky, thin leaves glow yellow-green (P6); deep inside they don't
  const sky = atmosphere.skyIrradiance;
  const outerSky = sky.mul(smoothstep(0.5, 1.0, shell)).mul(heightK.mul(0.5).add(0.5)).mul(0.3);
  const lookUp = smoothstep(-0.1, 0.6, positionWorld.sub(cameraPosition).normalize().y);
  const trans = sky.mul(vec3(0.85, 1.0, 0.45)).mul(lookUp.mul(0.75).add(0.1)).mul(shell.pow(0.7)).mul(0.6);
  m.emissiveNode = albedo.mul(outerSky.add(trans).mul(weather.flash.mul(2).add(1)));
  return m;
}

// Soft "crown" normals: blend leaf-card normals toward a sphere around the
// canopy so the foliage shades like a volume instead of flat cards.
function sphericalLeafNormals(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const c = new THREE.Vector3(); bb.getCenter(c);
  const size = new THREE.Vector3(); bb.getSize(size);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(c).divide(size).normalize();
    n.fromBufferAttribute(nor, i);
    n.lerp(v, 0.6).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
  }
  nor.needsUpdate = true;
}

// ------------------------------------------------------------------ generation & placement
function buildVariant(spec, seed) {
  const t = new Tree();
  t.options.copy(TreePreset[spec.preset]);
  t.options.seed = seed;
  // Step 3: denser-looking crowns at the same card count (bigger cards hide the bare ribs)
  if (!spec.bush) t.options.leaves.size *= 1.3;
  // oaks: bigger cards still, and leaves further down each limb (Designer #18:
  // bare upper limbs in the look-up shot)
  if (spec.preset.startsWith('Oak')) {
    t.options.leaves.size *= 1.6 / 1.3;
    t.options.leaves.start = Math.max(0, t.options.leaves.start - 0.15);
  }
  t.generate();
  const bGeo = t.branchesMesh.geometry;
  const lGeo = t.leavesMesh.geometry;
  bGeo.computeBoundingBox();
  lGeo.computeBoundingBox();
  const top = Math.max(bGeo.boundingBox.max.y, lGeo.boundingBox.max.y);
  sphericalLeafNormals(lGeo);
  const lb = lGeo.boundingBox;
  const crown = { c: lb.getCenter(new THREE.Vector3()), h: lb.getSize(new THREE.Vector3()).multiplyScalar(0.5).max(new THREE.Vector3(1e-3, 1e-3, 1e-3)) };
  return {
    spec, H: top, srcBark: t.branchesMesh.material,
    branches: { geo: bGeo, mat: barkMaterial(t.branchesMesh.material, top, spec.bush) },
    leaves: { geo: lGeo, mat: leafMaterial(t.leavesMesh.material, top, spec.bush, crown) },
  };
}

export function createForest(onProgress) {
  const rand = mulberry32(42);
  const variants = [];
  for (const spec of SPECIES) for (const s of spec.seeds) variants.push(buildVariant(spec, s));
  onProgress?.('trees generated');

  const group = new THREE.Group();
  group.name = 'forest';
  const placed = [];
  const tryPlace = (spec, x, z, minDist) => {
    for (const p of placed) if (Math.hypot(p.x - x, p.z - z) < Math.max(minDist, p.minR)) return false;
    return true;
  };
  const totalW = SPECIES.reduce((a, s) => a + s.weight, 0);
  const pickSpec = () => {
    let r = rand() * totalW;
    for (const s of SPECIES) { if ((r -= s.weight) <= 0) return s; }
    return SPECIES[0];
  };

  // hero trees framing the stream near the default view
  const heroes = [
    { x: -9.5, z: -6, preset: 'Oak Large' }, { x: 12, z: 3, preset: 'Ash Large' },
    { x: -13, z: 9, preset: 'Pine Large' }, { x: 8.5, z: -15, preset: 'Aspen Medium' },
  ];
  const candidates = heroes.map((h) => ({ ...h, spec: SPECIES.find((s) => s.preset === h.preset) }));
  for (let i = 0; i < 2400 && placed.length < 120; i++) {
    const a = rand() * Math.PI * 2;
    const r = 7 + Math.sqrt(rand()) * 58;
    candidates.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, spec: pickSpec() });
  }
  for (const c of candidates) {
    if (placed.length >= 120) break;
    const { x, z, spec } = c;
    const d = streamDist(x, z);
    if (d < (spec.bush ? 4.5 : 6.5)) continue;
    const r = Math.hypot(x, z);
    if (!c.preset && !spec.bush && r < 14 && rand() < 0.85) continue; // keep the clearing open
    if (!tryPlace(spec, x, z, spec.minR)) continue;
    const options = variants.filter((v) => v.spec === spec);
    const v = options[Math.floor(rand() * options.length)];
    const height = spec.h[0] + rand() * (spec.h[1] - spec.h[0]);
    const scale = height / v.H;
    const y = heightAt(x, z) - 0.15;
    const rotY = rand() * Math.PI * 2;
    for (const part of [v.branches, v.leaves]) {
      const mesh = new THREE.Mesh(part.geo, part.mat);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      mesh.scale.setScalar(scale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.layers.enable(1); // rain-collision layer
      group.add(mesh);
    }
    placed.push({ x, z, minR: spec.minR, bush: !!spec.bush, height });
  }
  onProgress?.(`${placed.length} trees placed`);
  const bark = variants.find((v) => v.spec.preset === 'Oak Large').srcBark;
  return { group, placed, bark, variants };
}
