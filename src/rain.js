import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uv, instancedArray, instanceIndex, hash, If, texture, positionWorld,
  uniform, cameraPosition, normalize, cross, positionGeometry, smoothstep, mix, Loop, cos, sin, length,
  max, uint, select,
} from 'three/tsl';
import { wind } from './wind.js';
import { weather } from './weather.js';
import { atmosphere } from './sky.js';
import { WORLD } from './terrain.js';

export class Rain {
  constructor(renderer, scene, { maxDrops = 90000 } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.maxDrops = maxDrops;
    this.center = uniform(new THREE.Vector3());
    this.dt = uniform(1 / 60);
    this.time = uniform(0);
    this.fallSpeed = uniform(9.5);
    this.radius = 34;
    this.top = 24;

    // ---- top-down height capture (terrain, canopy, rocks, log) for collisions
    const S = WORLD / 2;
    this.collisionCam = new THREE.OrthographicCamera(-S, S, S, -S, 0.1, 200);
    this.collisionCam.position.set(0, 120, 0);
    this.collisionCam.lookAt(0, 0, 0);
    this.collisionCam.layers.disableAll();
    this.collisionCam.layers.enable(1);
    this.collisionRT = new THREE.RenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: true });
    this.collisionRT.texture.minFilter = this.collisionRT.texture.magFilter = THREE.NearestFilter;
    this.collisionRT.texture.generateMipmaps = false;
    // ground-only capture (layer 2: terrain, rocks, log, stumps, no crowns) so a
    // share of the drops can fall through the canopy as drips (Step 5 / D7)
    this.groundRT = new THREE.RenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: true });
    this.groundRT.texture.minFilter = this.groundRT.texture.magFilter = THREE.NearestFilter;
    this.groundRT.texture.generateMipmaps = false;
    this.collisionMat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    this.collisionMat.colorNode = vec4(positionWorld.y, 0, 0, 1);

    const N = maxDrops;
    this.pos = instancedArray(N, 'vec4');      // xyz + speed factor
    this.splash = instancedArray(N, 'vec4');   // xyz + impact time

    const colTex = texture(this.collisionRT.texture);
    // same mapping as three's compute-rain example (camera above, looking straight down)
    const groundTex = texture(this.groundRT.texture);
    const floorAt = (xz) => colTex.sample(xz.div(WORLD).add(0.5)).x;
    const groundAt = (xz) => groundTex.sample(xz.div(WORLD).add(0.5)).x;
    // ~25% of the drops ignore the crowns: under a tree they read as drips
    // and give bright streaks in front of the dark trunks (shot 08)
    const DRIP = 0.25;
    const R = this.radius;

    const spawnXZ = (seed) => vec2(hash(seed).sub(0.5), hash(seed.add(7)).sub(0.5)).mul(R * 2).add(this.center.xz);

    this.computeInit = Fn(() => {
      const p = this.pos.element(instanceIndex);
      const seed = instanceIndex.mul(13);
      const xz = spawnXZ(seed);
      p.x = xz.x; p.z = xz.y;
      p.y = hash(seed.add(3)).mul(this.top).add(this.center.y.sub(4));
      p.w = hash(seed.add(5)).mul(0.35).add(0.8);
      const s = this.splash.element(instanceIndex);
      s.w = float(-100);
    })().compute(N);

    this.computeUpdate = Fn(() => {
      const p = this.pos.element(instanceIndex);
      const windV = vec3(wind.direction.x, 0, wind.direction.y).mul(wind.strength.mul(3.2));
      const vel = vec3(windV.x, this.fallSpeed.mul(p.w).negate(), windV.z);
      p.xyz = p.xyz.add(vel.mul(this.dt));
      const drip = hash(instanceIndex.add(4242)).lessThan(DRIP);
      const floorY = drip.select(groundAt(p.xz), floorAt(p.xz));
      const off = p.xz.sub(this.center.xz);
      const outside = off.x.abs().greaterThan(R).or(off.y.abs().greaterThan(R));
      If(p.y.lessThan(floorY).or(outside), () => {
        If(outside.not(), () => {
          const s = this.splash.element(instanceIndex);
          s.xyz = vec3(p.x, floorY.add(0.01), p.z);
          s.w = this.time;
        });
        const seed = instanceIndex.mul(31).add(uint(this.time.mul(1000)));
        const xz = spawnXZ(seed).sub(windV.xz.mul(1.2)); // pre-compensate drift
        p.x = xz.x; p.z = xz.y;
        p.y = this.center.y.add(this.top).sub(hash(seed.add(2)).mul(6));
      });
    })().compute(N);

    // ---- streaks
    const streakGeo = new THREE.PlaneGeometry(1, 1);
    streakGeo.translate(0, 0.5, 0);
    const pAttr = this.pos.toAttribute();
    const rainMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    rainMat.blending = THREE.AdditiveBlending;
    const windV = vec3(wind.direction.x, 0, wind.direction.y).mul(wind.strength.mul(3.2));
    const vel = vec3(windV.x, this.fallSpeed.mul(pAttr.w).negate(), windV.z);
    const axis = normalize(vel).negate();
    const toCam = normalize(cameraPosition.sub(pAttr.xyz));
    const side = normalize(cross(axis, toCam));
    const dist = cameraPosition.sub(pAttr.xyz).length();
    const len = vel.length().mul(0.028).mul(float(1).add(dist.mul(0.01)));
    const width = float(0.006).add(dist.mul(0.0011));
    rainMat.positionNode = pAttr.xyz.add(axis.mul(positionGeometry.y.mul(len))).add(side.mul(positionGeometry.x.mul(width)));
    const along = uv().y;
    const across = uv().x.sub(0.5).abs().mul(2);
    const shape = smoothstep(0, 0.35, along).mul(smoothstep(1, 0.6, along)).mul(across.oneMinus().pow(1.5));
    const near = smoothstep(0.3, 1.5, dist).mul(smoothstep(this.radius, this.radius * 0.6, dist));
    // Step 5 / D7: a falling drop is a tiny wide-angle lens that shows mostly
    // the sky (Garg & Nayar 2006), so light the streak with the sky's radiance
    // (the brighter IBL dome) instead of a flat grey. Additive, it reads bright
    // on trunks and dark crowns and nearly vanishes against the sky itself.
    rainMat.colorNode = atmosphere.skyIrradiance.mul(1.15).mul(float(1).add(weather.flash.mul(4)));
    rainMat.opacityNode = shape.mul(near).mul(0.42);
    this.streaks = new THREE.Mesh(streakGeo, rainMat);
    this.streaks.frustumCulled = false;
    this.streaks.renderOrder = 10;
    scene.add(this.streaks);

    // ---- splash crowns (camera-facing, droplets thrown on parabolas + spreading ring)
    const sAttr = this.splash.toAttribute();
    const splashGeo = new THREE.PlaneGeometry(1, 1);
    splashGeo.translate(0, 0.45, 0);
    const splashMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    splashMat.blending = THREE.AdditiveBlending;
    const age = this.time.sub(sAttr.w);
    const life = float(0.32);
    const k = age.div(life).clamp(0, 1);
    const alive = age.lessThan(life).and(age.greaterThan(0));
    const sDist = cameraPosition.sub(sAttr.xyz).length();
    const size = float(0.16).mul(float(1).add(sDist.mul(0.02))).mul(alive.select(float(1), float(0)));
    const camRight = normalize(cross(vec3(0, 1, 0), cameraPosition.sub(sAttr.xyz)));
    splashMat.positionNode = sAttr.xyz.add(camRight.mul(positionGeometry.x.mul(size))).add(vec3(0, positionGeometry.y.mul(size), 0));
    const splashShape = Fn(() => {
      const q = uv().sub(vec2(0.5, 0.05)).mul(vec2(2, 2.2));
      const a = float(0).toVar();
      const seedS = sAttr.w.mul(1000);
      Loop(7, ({ i }) => {
        const fi = float(i);
        const ang = fi.div(7).mul(6.283).add(hash(seedS.add(fi)).mul(0.8));
        const sp = hash(seedS.add(fi.add(11))).mul(0.4).add(0.6);
        const dx = cos(ang).mul(k).mul(0.8).mul(sp);
        const dy = k.mul(sp).mul(2.4).mul(k.oneMinus()).mul(0.9).add(sin(ang).mul(k).mul(0.08));
        const d = length(q.sub(vec2(dx, dy)));
        a.addAssign(smoothstep(0.075, 0.0, d));
      });
      // flattened expanding ring at the impact point
      const ring = length(q.mul(vec2(1, 3.5)));
      a.addAssign(smoothstep(0.08, 0.0, ring.sub(k.mul(0.75)).abs()).mul(0.7));
      return a.mul(k.oneMinus().pow(1.3));
    });
    splashMat.colorNode = vec3(0.6, 0.65, 0.72).mul(float(1).add(weather.flash.mul(4)));
    splashMat.opacityNode = splashShape().mul(0.55).mul(smoothstep(this.radius * 0.7, 4, sDist));
    // The quads are mostly empty, but every fragment they emit overwrites the
    // normal/metalrough attachments (MRT targets aren't blended), which turned
    // each splash footprint into a dark, reflection-less square on the water
    // (Designer #19). Discard the empty part so only droplet pixels write.
    rainMat.alphaTest = 0.01;
    splashMat.alphaTest = 0.01;
    this.splashes = new THREE.Mesh(splashGeo, splashMat);
    this.splashes.frustumCulled = false;
    this.splashes.renderOrder = 11;
    scene.add(this.splashes);

    this.initialized = false;
  }

  captureCollision() {
    const r = this.renderer;
    const prevBg = this.scene.background, prevBgN = this.scene.backgroundNode;
    const prevFog = this.scene.fogNode;
    this.scene.background = null; this.scene.backgroundNode = null; this.scene.fogNode = null;
    this.scene.overrideMaterial = this.collisionMat;
    const prevRT = r.getRenderTarget();
    r.setRenderTarget(this.collisionRT);
    r.setClearColor(0x000000, 1);
    r.clear();
    r.render(this.scene, this.collisionCam);
    this.collisionCam.layers.disableAll();
    this.collisionCam.layers.enable(2);
    r.setRenderTarget(this.groundRT);
    r.clear();
    r.render(this.scene, this.collisionCam);
    this.collisionCam.layers.disableAll();
    this.collisionCam.layers.enable(1);
    r.setRenderTarget(prevRT);
    this.scene.overrideMaterial = null;
    this.scene.background = prevBg; this.scene.backgroundNode = prevBgN; this.scene.fogNode = prevFog;
  }

  update(dt, elapsed, center) {
    this.center.value.copy(center);
    this.dt.value = Math.min(dt, 1 / 20);
    this.time.value = elapsed;
    if (!this.initialized) { this.renderer.compute(this.computeInit); this.initialized = true; }
    this.renderer.compute(this.computeUpdate);
    const n = Math.floor(this.maxDrops * weather.rain.value);
    this.streaks.count = n;
    this.splashes.count = n;
    this.streaks.visible = this.splashes.visible = n > 0;
  }
}
