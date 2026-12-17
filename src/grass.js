import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uv, instancedBufferAttribute, mix, smoothstep, cameraPosition,
  varying, cos, sin, normalize, cross, cameraViewMatrix, hash, color, max, faceDirection,
} from 'three/tsl';
import { wind, gust, flutter } from './wind.js';
import { weather, wetSurface } from './weather.js';
import { heightAt, splatAt, streamDist, puddleField } from './terrain.js';
import { mulberry32, simplex2, smoothstep as ss } from './noise.js';

const SEGMENTS = 5;

function bladeGeometry() {
  const g = new THREE.BufferGeometry();
  const pos = [], uvs = [], idx = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const t = i / SEGMENTS;
    if (i < SEGMENTS) {
      pos.push(-0.5, t, 0, 0.5, t, 0);
      uvs.push(0, t, 1, t);
    } else {
      pos.push(0, 1, 0);
      uvs.push(0.5, 1);
    }
  }
  for (let i = 0; i < SEGMENTS - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
  }
  const last = (SEGMENTS - 1) * 2;
  idx.push(last, last + 1, last + 2);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  return g;
}

export function createGrass({ count = 160000, avoid = [] } = {}) {
  const rand = mulberry32(7);
  const aPos = new Float32Array(count * 4);   // x, y, z, facing angle
  const aPar = new Float32Array(count * 4);   // height, width, lean, color seed
  let n = 0;
  const R = 62;
  for (let tries = 0; n < count && tries < count * 12; tries++) {
    const x = (rand() * 2 - 1) * R, z = (rand() * 2 - 1) * R;
    if (x * x + z * z > R * R) continue;
    const w = splatAt(x, z);
    const clump = ss(-0.35, 0.45, simplex2(x * 0.35, z * 0.35) + simplex2(x * 1.3, z * 1.3) * 0.35);
    let p = w[2] * (0.5 + 0.5 * clump) + w[1] * 0.07 * clump + w[3] * 0.1 * clump;
    p *= ss(2.8, 4.5, streamDist(x, z));     // keep the sand bed mostly clear
    if (rand() > p) continue;
    let blocked = false;
    for (const a of avoid) if (Math.hypot(x - a.x, z - a.z) < a.r) { blocked = true; break; }
    if (blocked) continue;
    const y = heightAt(x, z);
    aPos.set([x, y - 0.02, z, rand() * Math.PI * 2], n * 4);
    const tall = 0.75 + clump * 0.5;
    aPar.set([(0.1 + rand() * rand() * 0.42) * tall, 0.012 + rand() * 0.012, (rand() - 0.5) * 0.45, rand()], n * 4);
    n++;
  }

  const geo = bladeGeometry();
  const posAttr = new THREE.InstancedBufferAttribute(aPos, 4);
  const parAttr = new THREE.InstancedBufferAttribute(aPar, 4);
  const iPos = instancedBufferAttribute(posAttr);
  const iPar = instancedBufferAttribute(parAttr);

  const base = iPos.xyz;
  const ang = iPos.w;
  const height = iPar.x, width = iPar.y, lean = iPar.z, seed = iPar.w;
  const t = uv().y;
  const across = uv().x.sub(0.5);
  const facing = vec3(cos(ang), 0, sin(ang));          // blade plane normal
  const side = vec3(sin(ang).negate(), 0, cos(ang));    // blade width axis
  const windDir = vec3(wind.direction.x, 0, wind.direction.y);

  const g = varying(gust(base.xz));
  const camDist = base.sub(cameraPosition).length();

  const bladeDisplacement = Fn(() => {
    const s = wind.strength;
    const phase = base.x.mul(0.9).add(base.z.mul(0.7)).add(seed.mul(6.28));
    const push = s.mul(float(0.06).add(g.mul(0.6))).add(flutter(phase, float(2.7)).mul(s).mul(0.08));
    const bendVec = windDir.mul(push).add(facing.mul(lean)).add(windDir.mul(weather.rain.mul(0.05)));
    const t2 = t.mul(t);
    const disp = bendVec.mul(t2).mul(height);
    const droop = disp.length().pow(2).div(height.mul(2)).min(height.mul(0.6)); // keep blade length
    // distance LOD: thin out & widen far blades
    const keep = smoothstep(70, 38, camDist.add(seed.mul(28)));
    const wScale = width.mul(float(1).add(camDist.div(22))).mul(keep).mul(float(1).sub(t.mul(0.7)));
    const local = side.mul(across.mul(wScale)).add(vec3(0, t.mul(height).sub(droop), 0)).add(disp);
    return base.add(local);
  });

  const mat = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  mat.specularIntensity = 0.3;
  mat.positionNode = bladeDisplacement();

  // rounded blade normal, leaning up for softer meadow lighting
  const curved = normalize(facing.add(side.mul(across.mul(1.6))));
  const bent = normalize(mix(curved, vec3(0, 1, 0), 0.45).add(windDir.mul(g.mul(0.3))));
  mat.normalNode = varying(cameraViewMatrix.mul(vec4(bent, 0)).xyz).normalize().mul(faceDirection);

  const c0 = color(0x13200a), c1 = color(0x3d5c14), c2 = color(0x71862a), cDry = color(0x8a7644);
  const tipCol = mix(c1, c2, hash(seed.mul(1000).add(3)));
  let albedo = mix(c0, tipCol, t.pow(0.8));
  albedo = mix(albedo, cDry.mul(mix(float(0.5), float(1), t)), smoothstep(0.86, 0.97, seed));
  albedo = albedo.mul(mix(float(0.35), float(1), t.pow(0.6)));   // fake AO at the root
  const wet = wetSurface(albedo, float(0.75), float(0.3));
  mat.colorNode = wet.albedo;
  mat.roughnessNode = wet.roughness.max(0.5);
  mat.emissiveNode = albedo.mul(vec3(0.6, 0.8, 0.3)).mul(t).mul(0.06);  // translucency

  const mesh = new THREE.Mesh(geo, mat);
  mesh.count = n;
  geo.instanceCount = n;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'grass';
  return { mesh, count: n };
}
