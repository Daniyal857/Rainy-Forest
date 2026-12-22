// Step 2 / gap D2 "forest mass": a far ring of impostor trees and an understory of
// impostor saplings/shrubs, so the clearing sits inside a closed forest instead of
// a few lollipop trees on bare hills.
//
// Every ez-tree variant is rendered once at load time (3 views, 60 deg apart) into one
// atlas with ambient-only light, i.e. its wet albedo. Each impostor is a 3-plane
// "star" (both windings, so normals never flip) that samples the view matching its
// plane, and is re-lit in the scene with up-biased crown normals.
import * as THREE from 'three/webgpu';
import {
  Fn, attribute, texture, uv, vec2, vec3, vec4, float, mix, smoothstep, floor, mod, positionLocal,
  sin, instanceIndex, hash, positionWorld, cameraPosition, screenCoordinate, step,
} from 'three/tsl';
import { wind } from './wind.js';
import { heightAt, streamDist, WORLD } from './terrain.js';
import { mulberry32 } from './noise.js';

// 3 side views for the star + 1 top view for the crown card seen from above
const IMPDEBUG = new URLSearchParams(location.search).has('impdebug');
const VIEWS = 3, CELLS = 4, TOP = 3, COLS = 8, CELL_W = 256, CELL_H = 384, CROWN_Y = 0.62;

/** Bake all variants into one atlas. Returns per-variant quad sizes (in units of tree height). */
export async function bakeImpostors(renderer, variants) {
  const cells = variants.length * CELLS;
  const rows = Math.ceil(cells / COLS);
  const rt = new THREE.RenderTarget(COLS * CELL_W, rows * CELL_H, { samples: 0 });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  rt.texture.generateMipmaps = false;   // built once after the last cell (QA #17)
  rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  rt.texture.magFilter = THREE.LinearFilter;
  rt.texture.anisotropy = 4;

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.0));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const prevTarget = renderer.getRenderTarget(), prevAuto = renderer.autoClear;
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  // clear to a dark foliage tone (alpha 0) so mips and alpha-test edges don't fringe black
  renderer.setClearColor(new THREE.Color().setRGB(0.035, 0.045, 0.025, THREE.LinearSRGBColorSpace), 0);
  renderer.clear();
  renderer.autoClear = false;

  const info = [];
  const drawCell = (idx) => {
    const col = idx % COLS, row = Math.floor(idx / COLS);
    rt.viewport.set(col * CELL_W, row * CELL_H, CELL_W, CELL_H);
    rt.scissor.set(col * CELL_W, row * CELL_H, CELL_W, CELL_H);
    rt.scissorTest = true;
    renderer.render(scene, cam);
  };
  variants.forEach((v, vi) => {
    const box = new THREE.Box3();
    for (const p of [v.branches, v.leaves]) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); }
    const H = box.max.y - Math.min(0, box.min.y);
    // square-ish horizontal extent around the trunk axis, fitted into the 2:3 cell
    const R = Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)) * 1.04;
    let halfW = R, halfH = H * 0.52;
    if (halfW / halfH > CELL_W / CELL_H) halfH = halfW * CELL_H / CELL_W; else halfW = halfH * CELL_W / CELL_H;
    const cy = halfH - 0.02 * H;                  // trunk base just above the cell bottom
    info.push({ w: (2 * halfW) / v.H, h: (2 * halfH) / v.H, base: (cy - halfH) / v.H });
    const meshes = [v.branches, v.leaves].map((p) => new THREE.Mesh(p.geo, p.mat));
    meshes.forEach((m) => scene.add(m));
    for (let k = 0; k < VIEWS; k++) {
      const a = (k / VIEWS) * Math.PI;              // planes at 0, 60, 120 deg
      cam.left = -halfW; cam.right = halfW; cam.top = halfH; cam.bottom = -halfH;
      cam.position.set(Math.sin(a) * 100, cy, Math.cos(a) * 100);
      cam.lookAt(0, cy, 0);
      cam.updateProjectionMatrix();
      drawCell(vi * CELLS + k);
    }
    // top view: looking down, screen right = +x, screen up = -z; square crown in a 2:3 cell
    cam.left = -halfW; cam.right = halfW; cam.top = halfW * CELL_H / CELL_W; cam.bottom = -cam.top;
    cam.up.set(0, 0, -1);
    cam.position.set(0, 100, 0);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    drawCell(vi * CELLS + TOP);
    cam.up.set(0, 1, 0);
    meshes.forEach((m) => scene.remove(m));
  });
  // one empty 1-px render with mips on builds the mip chain once
  rt.texture.generateMipmaps = true;
  rt.viewport.set(0, 0, 1, 1); rt.scissor.set(0, 0, 1, 1); rt.scissorTest = true;
  renderer.render(new THREE.Scene(), cam);
  rt.scissorTest = false;
  rt.viewport.set(0, 0, rt.width, rt.height);
  renderer.autoClear = prevAuto;
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.setRenderTarget(prevTarget);
  return { texture: rt.texture, info, rows, rt };
}

// one star = 3 crossed unit quads (x in -0.5..0.5, y in 0..1), front + back windings
function starGeometry() {
  const pos = [], nor = [], uvs = [], view = [], idx = [];
  for (let k = 0; k < VIEWS; k++) {
    const a = (k / VIEWS) * Math.PI;
    // the bake camera for view k sat at (sin a, cos a): the plane faces that way
    const tx = Math.cos(a), tz = -Math.sin(a);     // plane tangent (camera's right)
    const base = pos.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const x = (u - 0.5) * tx, z = (u - 0.5) * tz;
      pos.push(x, v, z);
      // crown-like normal: outward along the plane, mostly up, more up near the top
      const n = new THREE.Vector3((u - 0.5) * tx * 1.2, 0.55 + v * 0.6, (u - 0.5) * tz * 1.2).normalize();
      nor.push(n.x, n.y, n.z);
      uvs.push(u, v);
      view.push(k);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);   // front
    idx.push(base, base + 2, base + 1, base, base + 3, base + 2);   // back (same normals)
  }
  // horizontal crown card (seen from above), matching the top-view bake
  const base = pos.length / 3;
  const vspan = CELL_W / CELL_H;                     // the square crown fills this much of the cell height
  for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    pos.push(a - 0.5, CROWN_Y, b - 0.5);
    nor.push(0, 1, 0);
    uvs.push(a, 0.5 - (b - 0.5) * vspan);
    view.push(TOP);
  }
  idx.push(base, base + 2, base + 1, base, base + 3, base + 2, base, base + 1, base + 2, base, base + 2, base + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('view', new THREE.Float32BufferAttribute(view, 1));
  g.setIndex(idx);
  return g;
}

function impostorMaterial(atlas, rows) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide });
  const iVar = attribute('iVar', 'float');
  const view = attribute('view', 'float');
  const cell = iVar.mul(CELLS).add(view);
  const col = mod(cell, COLS), row = floor(cell.div(COLS));
  const cuv = uv();
  // render targets come out v-flipped relative to the viewport rows (cells stay in place)
  const auv = vec2(col.add(cuv.x).div(COLS), row.add(float(1).sub(cuv.y)).div(rows));
  const s = texture(atlas.texture, auv);
  const h = hash(instanceIndex.add(331));
  // far rows read darker and slightly cooler (D2 "dark rim"), per-instance hue variation
  const dist = positionWorld.xz.sub(cameraPosition.xz).length();
  const rim = mix(float(1), float(0.55), smoothstep(30, 70, dist));
  // seen from above, the star dissolves into the horizontal crown card
  const elev = cameraPosition.sub(positionWorld).normalize().y;
  const isTop = view.greaterThan(2.5);
  const fade = isTop.select(smoothstep(0.35, 0.6, elev), smoothstep(0.8, 0.55, elev));
  m.colorNode = s.rgb.mul(rim).mul(mix(vec3(0.85, 0.92, 0.85), vec3(1.08, 1.04, 0.95), h));
  // near fade (Designer #17, moved out in #18): impostors dissolve out between 10 and 7 m from the camera,
  // screen-space dithered, so one can never fill the frame as a flat blob. The same
  // dither softens the alpha-test stair-steps at mid distance.
  const dither = hash(screenCoordinate.x.add(screenCoordinate.y.mul(4099)));
  const camDist = cameraPosition.sub(positionWorld).length();
  const near = step(dither, smoothstep(7, 10, camDist));
  m.opacityNode = s.a.mul(fade).mul(near);   // edge dither removed: it speckled against the sky (Designer)
  m.alphaTest = 0.5;
  m.roughness = 0.85;
  m.aoNode = isTop.select(float(0.8), mix(float(0.35), float(1), smoothstep(0.0, 0.6, cuv.y)));   // dark base and inner crown
  // slow whole-tree sway, top only
  m.positionNode = Fn(() => {
    const p = positionLocal;
    const ph = h.mul(6.283);
    const sway = sin(wind.time.mul(0.9).add(ph)).mul(wind.strength).mul(p.y.mul(p.y)).mul(0.02);
    return p.add(vec3(wind.direction.x.mul(sway), 0, wind.direction.y.mul(sway)));
  })();
  return m;
}

/**
 * Scatter impostors.
 *  far ring: full trees 32..72 m; understory: bushes/small trees 2..4 m in 14..36 m.
 */
export function createFarForest({ atlas, variants, placed, avoid = [] }) {
  const rand = mulberry32(2718);
  const geo = starGeometry();
  const mat = impostorMaterial(atlas, atlas.rows);
  const group = new THREE.Group();
  group.name = 'impostors';
  const trees = variants.map((v, i) => ({ v, i })).filter((x) => !x.v.spec.bush);
  const smalls = variants.map((v, i) => ({ v, i })).filter((x) => x.v.spec.bush || x.v.spec.preset === 'Oak Medium');   // no autumn aspens in the understory
  // r = half the minimum centre distance (two items need r1 + r2 between centres)
  const taken = placed.map((p) => ({ x: p.x, z: p.z, r: p.bush ? 1.0 : 2.0 }));
  // keep the understory out of the hero oak / shot 08 framing (Designer #18):
  // impostors inside ~10 m of those cameras sit in the near-fade band and read
  // as a dark lattice
  const KEEP_CLEAR = [{ x: -9.5, z: -6, r: 8 }, { x: -6.2, z: -2.6, r: 10.5 }];
  taken.push(...KEEP_CLEAR);
  const free = (x, z, r) => {
    if (Math.abs(x) > WORLD / 2 - 2 || Math.abs(z) > WORLD / 2 - 2) return false;
    for (const t of taken) if ((t.x - x) ** 2 + (t.z - z) ** 2 < (t.r + r) ** 2) return false;
    for (const a of avoid) if ((a.x - x) ** 2 + (a.z - z) ** 2 < (a.r + r * 0.5) ** 2) return false;
    return true;
  };

  const build = (n, rMin, rMax, pool, sizeOf, spacing, streamGap) => {
    const items = [];
    if (IMPDEBUG) {   // ?impdebug: one 4 m impostor per variant in a row in front of the default camera
      if (pool === trees) variants.forEach((v, vi) => items.push({ x: -10 + vi * 1.45, z: 9, height: 4, vi, rot: 0 }));
      n = 0;
    }
    for (let i = 0; i < n * 30 && items.length < n; i++) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rMin * rMin + rand() * (rMax * rMax - rMin * rMin));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (streamDist(x, z) < streamGap) continue;
      if (!free(x, z, spacing)) continue;
      const pick = pool[Math.floor(rand() * pool.length)];
      const height = sizeOf(pick.v);
      taken.push({ x, z, r: spacing });
      items.push({ x, z, height, vi: pick.i, rot: rand() * Math.PI * 2 });
    }
    const mesh = new THREE.InstancedMesh(geo, mat, items.length);
    const vAttr = new Float32Array(items.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    items.forEach((t, k) => {
      const inf = atlas.info[t.vi];
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.rot);
      s.set(inf.w * t.height, inf.h * t.height, inf.w * t.height);
      p.set(t.x, heightAt(t.x, t.z) - 0.15 + inf.base * t.height, t.z);
      mesh.setMatrixAt(k, M.compose(p, q, s));
      vAttr[k] = t.vi;
    });
    mesh.geometry = geo.clone();
    mesh.geometry.setAttribute('iVar', new THREE.InstancedBufferAttribute(vAttr, 1));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;   // one draw per ring; the ring surrounds the camera
    group.add(mesh);
    return items.length;
  };

  const far = build(650, 34, 74, trees, (v) => v.spec.h[0] + rand() * (v.spec.h[1] - v.spec.h[0]), 1.6, 6.5);
  const under = build(1000, 14, 40, smalls, (v) => (v.spec.bush ? 2.2 + rand() * 1.8 : 2.5 + rand() * 2.5), 0.6, 4.5);
  console.info(`impostors: far ${far}, understory ${under}`);
  return { group, far, under };
}
