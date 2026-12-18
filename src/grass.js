import * as THREE from 'three/webgpu';
import {
  Fn, float, vec3, vec4, uv, attribute, varying, varyingProperty, mix, smoothstep, cameraPosition,
  cos, sin, normalize, cross, dot, abs, sign, inversesqrt, cameraViewMatrix, faceDirection,
  positionWorld, mx_noise_float, clamp,
} from 'three/tsl';
import { wind, gust, flutter } from './wind.js';
import { weather, wetSurface } from './weather.js';
import { atmosphere } from './sky.js';
import { heightAt, splatAt, streamDist } from './terrain.js';
import { mulberry32, simplex2, smoothstep as ss } from './noise.js';

// Grass rework (ROADMAP 1.2 + 2.1), following docs/research/RESEARCH_02_grass.md:
//  - blades placed in clumps, bucketed into 10 m tiles with real bounds, so
//    the renderer frustum-culls tiles and each tile draws a distance-based
//    prefix of its (seed-sorted) blades: works on WebGPU and WebGL;
//  - near/far geometry bands (7 / 3 segments);
//  - length-preserving quadratic Bezier bend with clump-coherent wind;
//  - view-space widening of edge-on blades;
//  - linear ART_TARGETS colours, facing-masked specular + root AO in aoNode
//    (the grey sky sheen fix), and a sky back-light translucency term.

const TILE = 10, MARGIN = 0.9, NEAR_IN = 14, NEAR_OUT = 16;   // band hysteresis (QA #11)

// blade density vs distance; the same curve on the CPU (tile count) and GPU (fade)
const densityJS = (d) => {
  const c = (x) => Math.min(1, Math.max(0, x));
  return Math.max(0, 1 - 0.65 * c((d - 12) / 18) - 0.23 * c((d - 30) / 25) - 0.12 * c((d - 55) / 15));
};
const densityTSL = (d) => float(1)
  .sub(clamp(d.sub(12).div(18), 0, 1).mul(0.65))
  .sub(clamp(d.sub(30).div(25), 0, 1).mul(0.23))
  .sub(clamp(d.sub(55).div(15), 0, 1).mul(0.12)).max(0);

function bladeGeometry(segments) {
  const g = new THREE.BufferGeometry();
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    if (i < segments) { pos.push(-0.5, t, 0, 0.5, t, 0); uvs.push(0, t, 1, t); }
    else { pos.push(0, 1, 0); uvs.push(0.5, 1); }
  }
  for (let i = 0; i < segments - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  const last = (segments - 1) * 2;
  idx.push(last, last + 1, last + 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------ placement (CPU)
function gauss(rand) {
  const u = Math.max(1e-6, rand()), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185 * v);
}

function placeClumps(count, avoid, rand) {
  const pos = new Float32Array(count * 4);    // x, y, z, facing angle
  const par = new Float32Array(count * 4);    // height, width, rest bend (rad), seed
  const clp = new Float32Array(count * 4);    // rest dir angle, stiffness, clump colour seed, dead + phase*0.5
  const R = 62;
  let n = 0;
  for (let tries = 0; n < count && tries < count * 4; tries++) {
    const cx = (rand() * 2 - 1) * R, cz = (rand() * 2 - 1) * R;
    if (cx * cx + cz * cz > R * R) continue;
    const w = splatAt(cx, cz);
    const patchN = simplex2(cx * 0.35, cz * 0.35) + simplex2(cx * 1.3, cz * 1.3) * 0.35;
    const clumpMask = ss(-0.35, 0.45, patchN);
    let p = w[2] * (0.5 + 0.5 * clumpMask) + w[1] * 0.12 * clumpMask + w[3] * 0.1 * clumpMask;
    p *= ss(2.8, 4.5, streamDist(cx, cz));     // keep the sand bed mostly clear
    if (rand() > p) continue;
    let blocked = false;
    for (const a of avoid) if (Math.hypot(cx - a.x, cz - a.z) < a.r) { blocked = true; break; }
    if (blocked) continue;

    const k = Math.round(5 + rand() * 10);              // blades per clump
    const r = 0.08 + rand() * 0.1;                      // clump radius: 16-36 cm wide
    const hC = (0.6 + rand() * 0.8) * (0.75 + clumpMask * 0.5);
    const cSeed = rand();
    const phase = rand();
    const rest0 = rand() * Math.PI * 2;
    for (let j = 0; j < k && n < count; j++) {
      const ox = gauss(rand) * r * 0.5, oz = gauss(rand) * r * 0.5;
      const x = cx + ox, z = cz + oz;
      const outA = Math.atan2(oz, ox);
      const facing = outA + (rand() - 0.5) * 0.7;
      const restA = Math.atan2(Math.sin(outA) * 0.45 + Math.sin(rest0) * 0.55, Math.cos(outA) * 0.45 + Math.cos(rest0) * 0.55);
      const h = hC * (0.8 + rand() * 0.4) * (0.1 + rand() * rand() * 0.34);
      const dead = rand() < 0.12;
      const fan = Math.min(0.61, 0.17 + rand() * 0.44 + ((dead || h > 0.35) ? 0.25 : 0)); // <= 35 deg (Designer)
      pos.set([x, heightAt(x, z) - 0.02, z, facing], n * 4);
      par.set([h, 0.016 + rand() * 0.014, fan, rand()], n * 4);
      clp.set([restA, 0.6 + rand() * 0.8, cSeed, (dead ? 1 : 0) + phase * 0.5], n * 4);
      n++;
    }
  }
  return { pos, par, clp, n };
}

function buildTiles({ pos, par, clp, n }, geoNear, geoFar, material) {
  const buckets = new Map();
  for (let i = 0; i < n; i++) {
    const key = `${Math.floor(pos[i * 4] / TILE)},${Math.floor(pos[i * 4 + 2] / TILE)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(i);
  }
  const tiles = [];
  for (const ids of buckets.values()) {
    // seed-ascending order: any prefix is a uniform subsample (distance LOD = draw a prefix)
    ids.sort((a, b) => par[a * 4 + 3] - par[b * 4 + 3]);
    const gather = (src) => {
      const out = new Float32Array(ids.length * 4);
      ids.forEach((id, i) => out.set(src.subarray(id * 4, id * 4 + 4), i * 4));
      return out;
    };
    const P = gather(pos), Pa = gather(par);
    const attrs = {
      iPos: new THREE.InstancedBufferAttribute(P, 4),
      iPar: new THREE.InstancedBufferAttribute(Pa, 4),
      iClump: new THREE.InstancedBufferAttribute(gather(clp), 4),
    };
    const box = new THREE.Box3();
    for (let i = 0; i < ids.length; i++) {
      box.expandByPoint(new THREE.Vector3(P[i * 4], P[i * 4 + 1], P[i * 4 + 2]));
      box.max.y = Math.max(box.max.y, P[i * 4 + 1] + Pa[i * 4]);
    }
    box.expandByScalar(MARGIN);
    const mk = (src) => {
      const g = new THREE.BufferGeometry();
      g.setIndex(src.index);
      g.setAttribute('position', src.attributes.position);
      g.setAttribute('uv', src.attributes.uv);
      for (const k in attrs) g.setAttribute(k, attrs[k]);
      g.boundingBox = box.clone();
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      g.instanceCount = ids.length;
      return g;
    };
    const near = mk(geoNear), far = mk(geoFar);
    const mesh = new THREE.Mesh(near, material);
    mesh.count = ids.length;
    mesh.frustumCulled = true;
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    const seeds = new Float32Array(ids.length);
    for (let i = 0; i < ids.length; i++) seeds[i] = Pa[i * 4 + 3];
    tiles.push({ mesh, near, far, n: ids.length, box, seeds, isNear: true });
  }
  return tiles;
}

// ------------------------------------------------------------------ material
function grassMaterial() {
  const iPos = attribute('iPos', 'vec4'), iPar = attribute('iPar', 'vec4'), iClump = attribute('iClump', 'vec4');
  const base = iPos.xyz, ang = iPos.w;
  const h = iPar.x, w = iPar.y, thetaRest = iPar.z, seed = iPar.w;
  const restAng = iClump.x, stiff = iClump.y, cSeed = iClump.z;
  const dead = iClump.w.greaterThanEqual(1.0);
  const cPhase = iClump.w.fract().mul(2.0);
  const t = uv().y, across = uv().x.sub(0.5);

  const facing = vec3(cos(ang), 0, sin(ang));
  const side = vec3(sin(ang).negate(), 0, cos(ang));
  const g = gust(base.xz);
  const vN = varyingProperty('vec3', 'vGrassN');
  const vBack = varyingProperty('float', 'vGrassBack');

  const position = Fn(() => {
    // length-preserving quadratic Bezier bend (RESEARCH_02 §2.2)
    const thW = wind.strength.mul(float(0.06).add(g.mul(0.6))).div(stiff)
      .add(flutter(cPhase.mul(6.28).add(seed.mul(0.7)), float(2.7)).mul(wind.strength).mul(0.08))
      .add(weather.rain.mul(0.05));
    const restDir = vec3(cos(restAng), 0, sin(restAng));
    const wDir = vec3(wind.direction.x, 0, wind.direction.y);
    const b = normalize(mix(restDir, wDir, thW.div(thetaRest.add(thW).add(1e-3)).saturate()));
    const th = thetaRest.add(thW).min(1.35);
    const P2 = vec3(0, cos(th), 0).add(b.mul(sin(th))).mul(h);
    const P1 = vec3(0, 0.62, 0).add(b.mul(sin(th).mul(0.33))).mul(h);
    const L = P1.length().add(P2.sub(P1).length()).mul(2).add(P2.length()).div(3);
    const s = h.div(L.max(1e-4));
    const B = P1.mul(t.mul(t.oneMinus()).mul(2)).add(P2.mul(t.mul(t))).mul(s);
    const dB = P1.mul(t.mul(2).oneMinus().mul(2)).add(P2.mul(t.mul(2)));

    // distance density fade (matches the CPU tile count) + taper + widening
    const dist = base.sub(cameraPosition).length();
    const dens = densityTSL(dist);
    const fade = smoothstep(dens.sub(0.08), dens, seed).oneMinus();
    const wAt = w.mul(t.oneMinus().div(0.3).min(1)).mul(fade).mul(inversesqrt(dens.max(0.12)));

    // view-space thickening: edge-on blades swing their width toward the camera
    const Vh = normalize(cameraPosition.xz.sub(base.xz));
    const edge = abs(dot(facing.xz, Vh)).oneMinus();
    const perp = vec3(Vh.y.negate(), 0, Vh.x);
    const sideV = perp.mul(sign(dot(side, perp)));
    const sideW = normalize(mix(side, sideV, edge.mul(0.6)));

    const N0 = normalize(cross(normalize(dB), side).add(facing.mul(1e-3)));
    vN.assign(normalize(mix(normalize(N0.add(side.mul(across.mul(1.6)))), vec3(0, 1, 0), 0.35)));
    vBack.assign(thW.saturate());
    return base.add(B).add(sideW.mul(across.mul(wAt)));
  })();

  const mat = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  mat.positionNode = position;
  const Nf = vN.normalize().mul(faceDirection);                 // world normal toward the viewer
  mat.normalNode = cameraViewMatrix.mul(vec4(Nf, 0)).xyz.normalize();

  // albedo in linear ART_TARGETS values (RESEARCH_02 §3.1)
  const root = vec3(0.015, 0.025, 0.006), mid = vec3(0.08, 0.15, 0.03), tip = vec3(0.17, 0.25, 0.05);
  let albedo = mix(root, mid, smoothstep(0.0, 0.35, t));
  albedo = mix(albedo, tip, smoothstep(0.45, 1.0, t));
  const patch = varying(mx_noise_float(vec3(base.x.div(4.5), 0, base.z.div(4.5))));
  const hueT = cSeed.sub(0.5).mul(0.5).add(patch.mul(0.25));           // - blue-green / + yellow-green
  albedo = mix(albedo, albedo.mul(vec3(1.25, 1.0, 0.55)), hueT.max(0));
  albedo = mix(albedo, albedo.mul(vec3(0.7, 1.0, 1.6)), hueT.negate().max(0));
  albedo = albedo.mul(float(1).add(cSeed.sub(0.5).mul(0.3))).mul(float(1).add(patch.mul(0.08)));
  albedo = dead.select(mix(albedo, vec3(0.28, 0.22, 0.09), smoothstep(0.6, 0.8, t)), albedo);
  const backFace = faceDirection.lessThan(0);
  albedo = backFace.select(albedo.mul(vec3(1.5, 1.45, 0.85)), albedo);   // lighter, yellower backs

  const wet = wetSurface(albedo, float(0.62), float(0.3));
  mat.colorNode = wet.albedo;
  mat.roughnessNode = mix(float(0.62), float(0.4), wet.film);

  // the grey-sheen fix (RESEARCH_02 §3.2): specularIntensity also scales F90,
  // so mask it for edge-on views, and put the root AO where it reaches specular
  const V = normalize(cameraPosition.sub(positionWorld));
  const NdotV = abs(dot(Nf, V));
  const midline = smoothstep(0.08, 0.35, abs(across)).oneMinus();
  mat.specularIntensityNode = mix(float(0.5), float(0.7), wet.film)
    .mul(smoothstep(0.05, 0.45, NdotV))
    .mul(mix(float(0.35), float(1.0), wet.film.mul(midline)));
  mat.aoNode = mix(float(0.55), float(1.0), t.pow(0.6));

  // sky back-light translucency (RESEARCH_02 §3.3, option A, no sun term)
  const backUp = Nf.y.mul(-0.5).add(0.5).saturate();
  const skyIrr = mix(atmosphere.skyHorizon, atmosphere.skyTop, 0.5).mul(0.9).mul(weather.flash.mul(2).add(1));
  const Eback = mix(vec3(0.025, 0.024, 0.016), skyIrr, backUp);
  const viewT = NdotV.oneMinus().pow(1.5).mul(0.5).add(0.5);
  const trans = vec3(0.26, 0.36, 0.05).mul(Eback).mul(viewT).mul(0.9).mul(t.pow(0.7))
    .mul(vBack.mul(0.4).add(1));
  mat.emissiveNode = backFace.select(trans.mul(1.2), trans);
  return mat;
}

// ------------------------------------------------------------------ public API
export function createGrass({ count = 160000, avoid = [] } = {}) {
  const data = placeClumps(count, avoid, mulberry32(7));
  const geoNear = bladeGeometry(7), geoFar = bladeGeometry(3);
  const material = grassMaterial();
  const tiles = buildTiles(data, geoNear, geoFar, material);
  const group = new THREE.Group();
  group.name = 'grass';
  tiles.forEach((t) => group.add(t.mesh));

  const camPos = new THREE.Vector3();
  let drawn = 0;
  function update(camera) {
    camera.getWorldPosition(camPos);
    drawn = 0;
    for (const t of tiles) {
      const d = t.box.distanceToPoint(camPos);
      // draw every blade the shader fade can still show (seed < dens): seeds are sorted,
      // so binary-search the cut. densityJS(nearest box distance) >= any blade's own density.
      const dens = densityJS(d);
      let lo = 0, hi = t.n;
      while (lo < hi) { const m = (lo + hi) >> 1; if (t.seeds[m] < dens) lo = m + 1; else hi = m; }
      const c = lo;
      t.isNear = t.isNear ? d < NEAR_OUT : d < NEAR_IN;
      const geo = t.isNear ? t.near : t.far;
      if (t.mesh.geometry !== geo) t.mesh.geometry = geo;
      t.mesh.count = c;
      geo.instanceCount = c;
      t.mesh.visible = c > 0;
      drawn += c;
    }
  }
  return { group, update, count: data.n, tiles: tiles.length, get drawn() { return drawn; } };
}
