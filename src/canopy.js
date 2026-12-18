// Canopy sky-occlusion: a low-res top-down coverage map of the tree crowns.
// Under an overcast sky almost all light is sky light, so how much of the sky a
// point can see (not the sun shadow) is what darkens a forest floor. The map is
// sampled in aoNode (indirect light only) by terrain, grass and props.
import * as THREE from 'three/webgpu';
import { texture, positionWorld, vec2, float, mix } from 'three/tsl';
import { WORLD } from './terrain.js';

const N = 128;                                   // ~1.2 m per texel over the 150 m world
const cover = new Float32Array(N * N);
// 8-bit: linear filtering works on every device (R32F is not filterable everywhere, QA #16)
const data = new Uint8Array(N * N);
const tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
tex.magFilter = THREE.LinearFilter;
tex.minFilter = THREE.LinearFilter;
tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
tex.needsUpdate = true;

const P = new URLSearchParams(location.search);
export const canopy = { tex, strength: +(P.get('canopy') ?? 0.65) };

/** Rasterise crowns as soft discs; call once after the forest is placed, before rendering. */
export function setCanopy(placed) {
  cover.fill(0);
  const cell = WORLD / N;
  for (const t of placed) {
    // a crown shades a wider area than its footprint: sky is hidden up to ~40-50 deg
    const R = t.bush ? t.height * 0.55 : t.height * 0.42 + 1.5;
    const k = t.bush ? 0.35 : 0.8;               // bushes only occlude what's right under them
    const i0 = Math.floor((t.x - R + WORLD / 2) / cell), i1 = Math.ceil((t.x + R + WORLD / 2) / cell);
    const j0 = Math.floor((t.z - R + WORLD / 2) / cell), j1 = Math.ceil((t.z + R + WORLD / 2) / cell);
    for (let j = Math.max(0, j0); j <= Math.min(N - 1, j1); j++) {
      for (let i = Math.max(0, i0); i <= Math.min(N - 1, i1); i++) {
        const x = (i + 0.5) * cell - WORLD / 2, z = (j + 0.5) * cell - WORLD / 2;
        const d = Math.hypot(x - t.x, z - t.z) / R;
        if (d >= 1) continue;
        const c = k * (1 - d * d) ** 2;
        const idx = j * N + i;
        cover[idx] = 1 - (1 - cover[idx]) * (1 - c);  // union of crowns
      }
    }
  }
  for (let i = 0; i < N * N; i++) data[i] = Math.round(cover[i] * 255);
  tex.needsUpdate = true;
}

/** 0 = open sky, 1 = under dense canopy, at the shaded fragment's world position. */
export const canopyCover = () => {
  const u = positionWorld.xz.div(WORLD).add(0.5);
  return texture(tex, vec2(u.x, u.y)).r;
};

/** Multiplier for aoNode: 1 in the open, (1 - strength) under a full canopy. */
export const canopyAO = (strength = canopy.strength) => mix(float(1), float(1 - strength), canopyCover());
