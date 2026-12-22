import * as THREE from 'three/webgpu';
import {
  float, vec2, vec3, vec4, uv, texture, normalMap, mix, smoothstep, mx_noise_float, positionWorld,
  normalWorld, positionLocal, vertexColor, instancedBufferAttribute, fract, length, mrt, color, Fn,
  varying, hash, instanceIndex, output,
} from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { wind, gust, flutter } from './wind.js';
import { weather, wetSurface } from './weather.js';
import { heightAt, streamDist, splatAt, waterDepth } from './terrain.js';
import { mulberry32 } from './noise.js';
import { loadTexture } from './textures.js';

const tex = loadTexture;

// low-poly pebble: a jittered icosphere (80 tris) instead of the 576-tri
// boulder mesh, which put ~1.5 M micro-triangles on screen (QA perf report)
function pebbleGeometry(seed) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const rnd = mulberry32(seed);
  const p = g.attributes.position, v = new THREE.Vector3();
  const off = new Map();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;   // keep shared corners welded
    if (!off.has(k)) off.set(k, 0.82 + rnd() * 0.3);
    v.multiplyScalar(off.get(k));
    v.y *= 0.62;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // weld into an indexed mesh so normals are smooth (non-indexed = faceted)
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const w = mergeVertices(g);
  w.computeVertexNormals();
  return w;
}

// pebbles: per-instance tinted wet stone, no atlas/moss (the rock atlas read
// as green flecks at pebble size, see QA review of PR #6)
function pebbleMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const h = hash(instanceIndex.add(17));
  const h2 = hash(instanceIndex.add(911));
  // Designer ART target: dry ~(0.12, 0.11, 0.095) linear, wet ~(0.05, 0.047, 0.042)
  const base = mix(vec3(0.09, 0.083, 0.072), vec3(0.15, 0.137, 0.118), h).mul(mix(float(0.85), float(1.1), h2));
  const speck = mx_noise_float(positionLocal.mul(9)).mul(0.08).add(1);
  const wet = wetSurface(base.mul(speck), float(0.7), float(0.9), normalWorld.y.mul(0.4).add(0.6));
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness;
  m.mrtNode = mrt({ output, metalrough: vec2(wet.film.mul(0.1), wet.roughness) });
  return m;
}

// ------------------------------------------------------------------ materials
function mossyOverlay(albedo, rough, amount) {
  const mossA = texture(tex('textures/moss_albedo.jpg', true), positionWorld.xz.mul(0.9)).rgb;
  const n = mx_noise_float(positionWorld.mul(0.9)).mul(0.5).add(0.5);
  const up = normalWorld.y;
  const m = smoothstep(0.55, 0.85, up.mul(0.75).add(n.mul(0.55)).add(amount.sub(0.5))).mul(amount.greaterThan(0.01).select(1, 0));
  return { albedo: mix(albedo, mossA, m), rough: mix(rough, float(0.95), m), moss: m };
}

function rockMaterial(params) {
  const m = new THREE.MeshStandardNodeMaterial();
  const alb = texture(tex('textures/rocks_albedo.jpg', true), uv()).rgb.mul(1.15);
  const mossAmt = params ? params.w : float(0.6);
  const o = mossyOverlay(alb, float(0.78), mossAmt);
  const exposure = normalWorld.y.mul(0.4).add(0.6);
  const wet = wetSurface(o.albedo, o.rough, mix(float(0.35), float(0.75), o.moss), exposure);
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness;
  m.normalNode = normalMap(texture(tex('textures/rocks_normal.png', false), uv()), vec2(1.3, 1.3));
  m.mrtNode = mrt({ output, metalrough: vec2(wet.film.mul(0.12).mul(o.moss.oneMinus()), wet.roughness) });
  return m;
}

function woodMaterial(bark) {
  const m = new THREE.MeshStandardNodeMaterial();
  const isCap = vertexColor().r;
  const tuv = uv();
  const barkCol = texture(bark.map, tuv).rgb.mul(0.85);
  // growth rings on cut ends
  const r = length(tuv.sub(0.5));
  const wob = mx_noise_float(vec3(tuv.mul(9), 0)).mul(0.06);
  const rings = fract(r.add(wob).mul(42));
  const ringCol = mix(color(0x6b4a2c), color(0x3a2616), smoothstep(0.55, 0.95, rings));
  const crack = smoothstep(0.03, 0.0, mx_noise_float(vec3(tuv.mul(5), 4)).abs()).mul(0.6);
  const capCol = ringCol.mul(crack.oneMinus()).mul(smoothstep(0.52, 0.3, r).mul(0.4).add(0.6));
  let albedo = mix(barkCol, capCol, isCap);
  let rough = mix(texture(bark.roughnessMap, tuv).g, float(0.85), isCap);
  const o = mossyOverlay(albedo, rough, float(0.42).mul(isCap.oneMinus()));
  const wet = wetSurface(o.albedo, o.rough, float(0.7), normalWorld.y.mul(0.4).add(0.6));
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness;
  m.normalNode = normalMap(texture(bark.normalMap, tuv), vec2(1.5, 1.5));
  return m;
}

function fernMaterial(aWorld) {
  const m = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  m.specularIntensity = 0.4;
  const s = uv().x;              // 0 at the crown -> 1 at the frond tip
  const pinna = uv().y;          // 0 at the stem -> 1 at the leaflet tip
  const world = aWorld.xyz;
  const g = varying(gust(world.xz));
  const phase = world.x.mul(1.3).add(world.z.mul(0.7)).add(aWorld.w.mul(6.28));
  m.positionNode = Fn(() => {
    const p = positionLocal;
    const str = wind.strength;
    const sway = str.mul(float(0.12).add(g)).mul(0.16).mul(s.mul(s));
    const fl = flutter(phase.add(s.mul(3)), float(2.4)).mul(str).mul(0.05).mul(s)
      .add(flutter(phase.add(pinna.mul(2)).add(p.x.mul(9)), float(6.5)).mul(str).mul(0.02).mul(pinna));
    const dir = vec3(wind.direction.x, 0, wind.direction.y);
    const rainDroop = weather.rain.mul(0.05).mul(s.mul(s)); // heavy wet fronds hang lower
    return p.add(dir.mul(sway.add(fl))).add(vec3(0, fl.mul(0.8).sub(sway.mul(0.4)).sub(rainDroop), 0));
  })();
  const vc = vertexColor().rgb;
  const albedo = vc.mul(mix(float(0.55), float(1.15), pinna)).mul(mix(vec3(0.9, 1, 0.85), vec3(1.15, 1.05, 0.8), aWorld.w));
  const wet = wetSurface(albedo, float(0.6), float(0.25));
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness;
  m.emissiveNode = albedo.mul(0.05);
  return m;
}

function mushroomMaterial() {
  const m = new THREE.MeshStandardNodeMaterial();
  const c = vertexColor().rgb;
  const wet = wetSurface(c, float(0.55), float(0.2));
  m.colorNode = wet.albedo;
  m.roughnessNode = wet.roughness.min(0.35);
  m.emissiveNode = c.mul(0.04);
  return m;
}

// ------------------------------------------------------------------ placement
function instanced(geo, mat, items, { castShadow = true, extra } = {}) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  items.forEach((it, i) => {
    e.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(it.s, it.sy ?? it.s, it.s));
    mesh.setMatrixAt(i, m4);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere?.();
  return mesh;
}

export async function createProps({ trees, bark }) {
  const gltf = await new GLTFLoader().loadAsync('models/forest_kit.json');
  const geos = {};
  gltf.scene.traverse((o) => { if (o.isMesh) geos[o.name] = o.geometry; });
  const rand = mulberry32(99);
  const group = new THREE.Group();
  const avoid = [];        // footprints other scatter (grass) must avoid
  const mossStamps = [];   // terrain moss around props
  const collision = [];    // meshes that rain should hit

  // ---- boulders (a few hero rocks along the stream + scattered in the forest)
  const rockMat = rockMaterial();
  const rockItems = Array.from({ length: 6 }, () => []);
  const placeRock = (x, z, s, sink = 0.28) => {
    const v = Math.floor(rand() * 6);
    rockItems[v].push({ x, y: heightAt(x, z) - s * sink, z, s, sy: s * (0.8 + rand() * 0.4), ry: rand() * 6.28, rx: (rand() - 0.5) * 0.3 });
    avoid.push({ x, z, r: s * 1.1 });
    mossStamps.push({ x, z, r: s * 1.6, k: 0.8 });
  };
  const heroRocks = [[3.2, -2.5, 1.1], [-2.8, 5.5, 0.8], [5.5, 9.5, 1.5], [-5.2, -9, 0.9], [1.5, 15, 0.7], [-1.0, -18, 1.3], [4.0, -24, 0.9]];
  for (const [x, z, s] of heroRocks) placeRock(x + streamOffset(z), z, s);
  for (let i = 0; i < 46; i++) {
    const a = rand() * 6.28, r = 6 + rand() * 55;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.5)) continue;
    placeRock(x, z, 0.35 + rand() * rand() * 1.4);
  }
  rockItems.forEach((items, v) => {
    if (!items.length) return;
    const mesh = instanced(geos[`rock_${v}`], rockMat, items);
    mesh.layers.enable(1); mesh.layers.enable(2);   // + ground-only rain capture
    group.add(mesh); collision.push(mesh);
  });

  // ---- pebbles: lots of tiny rocks in the sand bed and paths
  const pebbleItems = Array.from({ length: 6 }, () => []);
  for (let i = 0; i < 2600; i++) {
    const z = (rand() * 2 - 1) * 60;
    const x = streamOffset(z) + (rand() * 2 - 1) * (rand() < 0.7 ? 5 : 14);
    const s = 0.03 + rand() * rand() * 0.16;
    const v = Math.floor(rand() * 6);
    const item = { x, y: heightAt(x, z) - s * 0.25, z, s, sy: s * 0.7, ry: rand() * 6.28, rx: rand(), rz: rand() };
    // the water is shaded on the bed, so a pebble under it would poke through:
    // keep only those on dry or barely-wet bed (rand() calls stay in step)
    if (waterDepth(x, z) < s * 0.3) pebbleItems[v].push(item);
  }
  const pebbleGeos = [11, 23, 37].map(pebbleGeometry);
  const pebbleMat = pebbleMaterial();
  pebbleItems.forEach((items, v) => group.add(instanced(pebbleGeos[v % 3], pebbleMat, items, { castShadow: false })));

  // ---- fallen log across the stream bank & a stump
  const wood = woodMaterial(bark);
  const logX = -6.8, logZ = 2.5;
  const log = new THREE.Mesh(geos.log, wood);
  log.position.set(logX, heightAt(logX, logZ) + 0.12, logZ);
  log.rotation.y = 0.55;
  log.castShadow = log.receiveShadow = true;
  log.layers.enable(1); log.layers.enable(2);   // + ground-only rain capture
  group.add(log); collision.push(log);
  for (let k = -2; k <= 2; k++) avoid.push({ x: logX + Math.cos(0.55) * k * 1.2, z: logZ - Math.sin(0.55) * k * 1.2, r: 0.7 });
  mossStamps.push({ x: logX, z: logZ, r: 3.0, k: 0.9 });
  const stumps = [[9.5, -5.5, 1.0], [-14, -14, 1.2], [16, 14, 0.9]];
  for (const [x, z, s] of stumps) {
    const st = new THREE.Mesh(geos.stump, wood);
    st.position.set(x, heightAt(x, z), z);
    st.scale.setScalar(s);
    st.rotation.y = rand() * 6.28;
    st.castShadow = st.receiveShadow = true;
    st.layers.enable(1); st.layers.enable(2);   // + ground-only rain capture
    group.add(st); collision.push(st);
    avoid.push({ x, z, r: 0.9 * s });
    mossStamps.push({ x, z, r: 1.6, k: 0.7 });
  }

  // ---- ferns: around tree bases, banks and rocks
  for (let v = 0; v < 3; v++) {
    const items = [];
    const world = [];
    for (let i = 0; i < 70; i++) {
      let x, z;
      if (rand() < 0.55 && trees.length) {
        const t = trees[Math.floor(rand() * trees.length)];
        const a = rand() * 6.28, r = 1.2 + rand() * 3;
        x = t.x + Math.cos(a) * r; z = t.z + Math.sin(a) * r;
      } else {
        z = (rand() * 2 - 1) * 45;
        x = streamOffset(z) + (rand() < 0.5 ? -1 : 1) * (5.5 + rand() * 6);
      }
      if (streamDist(x, z) < 4.5) continue;
      const s = 0.6 + rand() * 0.7;
      items.push({ x, y: heightAt(x, z) - 0.05, z, s });
      world.push(x, heightAt(x, z), z, rand());
      avoid.push({ x, z, r: 0.5 * s });
    }
    const geo = geos[`fern_${v}`].clone();
    const aWorld = new THREE.InstancedBufferAttribute(new Float32Array(world), 4);
    const mesh = instanced(geo, fernMaterial(instancedBufferAttribute(aWorld)), items);
    group.add(mesh);
  }

  // ---- mushrooms: at stumps, log and tree roots
  const mush = mushroomMaterial();
  for (let v = 0; v < 2; v++) {
    const items = [];
    const spots = [{ x: logX, z: logZ }, ...stumps.map(([x, z]) => ({ x, z })), ...trees.slice(0, 30)];
    for (let i = 0; i < 40; i++) {
      const sp = spots[Math.floor(rand() * spots.length)];
      const a = rand() * 6.28, r = 0.6 + rand() * 1.4;
      const x = sp.x + Math.cos(a) * r, z = sp.z + Math.sin(a) * r;
      items.push({ x, y: heightAt(x, z) - 0.01, z, s: 0.8 + rand() * 0.9, ry: rand() * 6.28 });
    }
    group.add(instanced(geos[`mushrooms_${v}`], mush, items, { castShadow: false }));
  }

  return { group, avoid, mossStamps, collision };
}

function streamOffset(z) {
  return 5.5 * Math.sin(z * 0.045 + 0.6) + 2.6 * Math.sin(z * 0.115 + 1.3);
}
