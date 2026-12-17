// Shared wind field. Every swaying thing (trees, leaves, grass, ferns, rain)
// samples the same gust function so motion is coherent across the scene: gust
// fronts roll across the grass and then reach the trees.
import { uniform, vec2, vec3, float, mx_noise_float, time, Fn, sin } from 'three/tsl';
import * as THREE from 'three/webgpu';

export const wind = {
  strength: uniform(0.55),              // 0..1.5 overall wind
  direction: uniform(new THREE.Vector2(0.86, 0.5).normalize()),
  gustScale: uniform(0.045),            // spatial frequency of gust fronts
  gustSpeed: uniform(5.0),              // m/s travel speed of gust fronts
  time: uniform(0),                     // driven by our own clock (pause-safe)
};

// Gust intensity in [0, ~1.4] at a world-space xz position.
export const gust = Fn(([xz]) => {
  const t = wind.time;
  const p = xz.mul(wind.gustScale).sub(wind.direction.mul(t.mul(wind.gustSpeed).mul(wind.gustScale)));
  const n1 = mx_noise_float(vec3(p.x, p.y, t.mul(0.07)));
  const n2 = mx_noise_float(vec3(p.x.mul(2.7).add(13.1), p.y.mul(2.7), t.mul(0.21)));
  const g = n1.mul(0.75).add(n2.mul(0.35)).mul(0.5).add(0.5).clamp(0, 1);
  return g.pow(1.6).mul(1.4);
});

// Fast oscillation that every plant adds on top of the gust bend.
export const flutter = Fn(([phase, freq]) => {
  const t = wind.time;
  return sin(t.mul(freq).add(phase)).mul(0.6)
    .add(sin(t.mul(freq.mul(2.31)).add(phase.mul(1.7))).mul(0.3))
    .add(sin(t.mul(freq.mul(4.7)).add(phase.mul(0.6))).mul(0.1));
});

export const windVec3 = () => vec3(wind.direction.x, float(0), wind.direction.y);
export { vec2 };
