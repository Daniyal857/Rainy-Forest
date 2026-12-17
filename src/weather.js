// Global weather state shared by every material (TSL uniforms) + CPU mirror.
import { uniform, float, mix, smoothstep, vec3 } from 'three/tsl';

export const weather = {
  rain: uniform(0.75),        // rain intensity 0..1
  wetness: uniform(0.85),     // how soaked surfaces are 0..1 (lags behind rain)
  flash: uniform(0),          // lightning flash 0..1
  time: uniform(0),
};

/**
 * Physically-motivated "wet surface" model (after Lagarde's wet-surface notes):
 * porous materials darken (water fills pores, less diffuse scattering), all
 * surfaces get a glossy water film, so roughness drops.
 *  porosity 0..1: sand/soil ~1, moss ~0.7, rock ~0.35, bark ~0.6
 *  exposure 0..1: how much this surface faces the sky (rain reaches it)
 */
export function wetSurface(albedo, roughness, porosity, exposure = float(1)) {
  const w = weather.wetness.mul(exposure).clamp(0, 1);
  const darken = mix(float(1), float(0.34), w.mul(porosity));
  // water film slightly saturates the color (less white scattering)
  const lum = albedo.dot(vec3(0.299, 0.587, 0.114));
  const sat = mix(vec3(lum), albedo, float(1).add(w.mul(0.35)));
  const wetAlbedo = sat.mul(darken).max(0);
  const film = smoothstep(0.25, 0.85, w);
  const wetRough = mix(roughness, mix(float(0.32), float(0.12), porosity.oneMinus()), film);
  return { albedo: wetAlbedo, roughness: wetRough, film };
}
