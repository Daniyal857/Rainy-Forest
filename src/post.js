import * as THREE from 'three/webgpu';
import {
  pass, mrt, output, normalView, metalness, roughness, vec2, vec3, vec4, float, sample, packNormalToRGB,
  unpackRGBToNormal, screenUV, uniform, Fn, floor, fract, hash, smoothstep, mix, length, dot, uv,
  viewportSize,
} from 'three/tsl';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ssao } from 'three/addons/tsl/display/SSAONode.js';
import { weather } from './weather.js';
import { wind } from './wind.js';

const URLP = new URLSearchParams(location.search);

export function createPipeline(renderer, scene, camera) {
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt({
    output,
    normal: packNormalToRGB(normalView),
    metalrough: vec2(metalness, roughness),
  }));
  scenePass.getTexture('normal').type = THREE.UnsignedByteType;
  scenePass.getTexture('metalrough').type = THREE.UnsignedByteType;

  const color = scenePass.getTextureNode('output');
  const depth = scenePass.getTextureNode('depth');
  const mr = scenePass.getTextureNode('metalrough');
  const normal = sample((u) => unpackRGBToNormal(scenePass.getTextureNode('normal').sample(u)));

  const ssrPass = ssr(color, depth, normal, { metalnessNode: mr.r, roughnessNode: mr.g, camera });
  ssrPass.resolutionScale = 0.5;
  ssrPass.quality.value = 0.6;
  ssrPass.maxDistance.value = 40;
  ssrPass.thickness.value = 0.6;
  ssrPass.intensity.value = 1.0;

  const params = {
    ssr: uniform(1),
    bloom: uniform(0.25),
    veil: uniform(1),
    exposure: uniform(1),
    ao: uniform(+(URLP.get('ao') ?? 1)),
  };

  // contact/ambient occlusion (Step 1 / gap D1): under an overcast sky nearly all
  // light is ambient, so AO multiplies the whole lit colour. Half res + built-in
  // depth-aware blur. Grounds trunks, rocks, the log and grass roots.
  const aoPass = ssao(depth, normal, camera);
  aoPass.resolutionScale = 0.5;
  aoPass.radius.value = 0.5;
  aoPass.intensity.value = 1.0;
  aoPass.samples.value = 12;
  const aoTerm = mix(float(1), aoPass.getTextureNode().r, params.ao);

  const lit = color.rgb.mul(aoTerm).add(ssrPass.rgb.mul(params.ssr));
  const bloomPass = bloom(vec4(lit, 1), 0.6, 0.5, 1.6);

  // screen-space rain "veils": thin falling streaks over distant geometry,
  // gives the heavy-rain depth that individual 3D drops can't fill
  const linDepth = scenePass.getLinearDepthNode();
  const veil = Fn(() => {
    const aspect = viewportSize.x.div(viewportSize.y);
    const p = vec2(screenUV.x.mul(aspect), screenUV.y);
    const t = weather.time;
    const acc = float(0).toVar();
    for (let layer = 0; layer < 3; layer++) {
      const cols = 220 + layer * 140;
      const skew = wind.direction.x.mul(wind.strength).mul(0.12 + layer * 0.03);
      const q = vec2(p.x.add(p.y.mul(skew)).mul(cols), p.y);
      const col = floor(q.x);
      const r1 = hash(col.add(layer * 1000 + 5000));
      const r2 = hash(col.add(layer * 1000 + 9000));
      const speed = float(1.6 + layer * 0.5).add(r1.mul(1.2));
      const y = fract(q.y.mul(1.4 + layer * 0.6).add(t.mul(speed)).add(r2));
      const streak = smoothstep(0.0, 0.03, y).mul(smoothstep(0.14, 0.03, y));
      const thin = smoothstep(0.5, 0.0, fract(q.x).sub(0.5).abs());
      const on = r1.greaterThan(0.55).select(float(1), float(0));
      acc.addAssign(streak.mul(thin).mul(on).mul(0.6 / (layer + 1)));
    }
    const far = smoothstep(0.004, 0.05, linDepth);
    return acc.mul(far).mul(weather.rain).mul(params.veil).mul(0.105);   // x1.5 (Step 5 / D7)
  });

  const graded = Fn(() => {
    let c = lit.add(bloomPass.rgb.mul(params.bloom)).mul(params.exposure);
    c = c.add(vec3(0.55, 0.6, 0.66).mul(veil()));
    // overcast grade (TARGET_D1_D10 §GRADE), in scene-linear before tone mapping:
    // contrast 1.10 around mid-grey 0.18, no lift, sat 0.95, cool tint,
    // cool-green shadows, -10% saturation in the highlights
    c = c.max(0).div(0.18).pow(1.1).mul(0.18);
    const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    const hiDesat = smoothstep(0.35, 0.8, l).mul(0.1);
    c = mix(vec3(l), c, float(1.0).sub(hiDesat)).mul(vec3(0.97, 1.0, 1.03));
    c = c.mul(mix(vec3(0.94, 1.0, 1.0), vec3(1), smoothstep(0.0, 0.08, l)));
    // vignette
    const v = length(screenUV.sub(0.5).mul(vec2(1.1, 1.0)));
    c = c.mul(smoothstep(0.95, 0.35, v).mul(0.25).add(0.75));
    // subtle film grain
    const g = hash(screenUV.x.mul(1973).add(screenUV.y.mul(9277)).add(weather.time.mul(60)).mul(1000)).sub(0.5);
    c = c.add(g.mul(0.012));
    return vec4(c, 1);
  });

  pipeline.outputNode = graded();
  return { pipeline, ssrPass, aoPass, params, scenePass };
}
