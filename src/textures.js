import * as THREE from 'three/webgpu';

// One GPU upload per image: every module loads textures through this cache
// (the moss albedo used to be uploaded 4x, see docs/QA_REPORT.md).
const loader = new THREE.TextureLoader();
const cache = new Map();
export function loadTexture(url, srgb = false) {
  const key = url + (srgb ? '#srgb' : '');
  let t = cache.get(key);
  if (!t) {
    t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(key, t);
  }
  return t;
}
