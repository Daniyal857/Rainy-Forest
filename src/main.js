import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'lil-gui';
import { wind } from './wind.js';
import { weather } from './weather.js';
import { createTerrain, heightAt } from './terrain.js';
import { createForest } from './trees.js';
import { bakeImpostors, createFarForest } from './impostors.js';
import { createGrass } from './grass.js';
import { createProps } from './props.js';
import { Rain } from './rain.js';
import { setupSky, Lightning, atmosphere } from './sky.js';
import { createPipeline } from './post.js';
import { Ambience } from './audio.js';
import { simplex2 } from './noise.js';
import { setCanopy, canopyAO } from './canopy.js';

const $status = document.getElementById('status');
const FREEZE = new URLSearchParams(location.search).has('freeze');

// material mrtNodes write extra targets (SSR inputs) that only exist in the
// post pipeline; rendering them straight to the canvas drops those meshes
function stripMrt(scene) {
  scene.traverse((o) => { if (o.material?.mrtNode) { o.material.mrtNode = null; o.material.needsUpdate = true; } });
}
const $bar = document.getElementById('bar');
let step = 0;
const TOTAL = 10;
const progress = async (msg) => {
  step++;
  $status.textContent = msg;
  $bar.style.width = `${Math.min(100, (step / TOTAL) * 100)}%`;
  await new Promise((r) => setTimeout(r, 0));
};

const params = new URLSearchParams(location.search);
const QUALITY = params.get('q') || (matchMedia('(pointer: coarse)').matches ? 'low' : 'high');
const Q = {
  low: { grass: 60000, drops: 30000, dpr: 1, shadow: 1024 },
  high: { grass: 240000, drops: 90000, dpr: Math.min(devicePixelRatio, 1.5), shadow: 2048 },
  ultra: { grass: 420000, drops: 140000, dpr: Math.min(devicePixelRatio, 2), shadow: 4096 },
}[QUALITY] || { grass: 170000, drops: 90000, dpr: 1, shadow: 2048 };

async function init() {
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: params.has('webgl') });
  renderer.setPixelRatio(Q.dpr);
  renderer.setSize(innerWidth, innerHeight);
  // Step 1 grade (TARGET_D1_D10): Neutral keeps greens green and the sky unsquashed;
  // ?tm=aces for A/B against the old look
  const TM = params.get('tm') === 'aces';
  renderer.toneMapping = TM ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = TM ? 0.95 : 1.1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  document.getElementById('app').appendChild(renderer.domElement);
  await renderer.init();
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2 (fallback)';
  document.getElementById('backend').textContent = backend;
  await progress('renderer ready: ' + backend);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 400);
  camera.position.set(-4.5, 2.6, 15.5);

  const lights = setupSky(scene);
  lights.sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  await progress('growing trees (ez-tree)…');

  const { group: forest, placed, bark, variants } = createForest();
  scene.add(forest);
  setCanopy(placed);
  await progress('placing Blender props…');

  const props = await createProps({ trees: placed, bark });
  scene.add(props.group);
  await progress('sculpting terrain…');

  const treeStamps = placed.filter((t) => !t.bush).map((t) => ({ x: t.x, z: t.z, r: 1.6, k: 0.55 }));
  const terrain = createTerrain({ mossStamps: [...props.mossStamps, ...treeStamps] });
  terrain.layers.enable(1); terrain.layers.enable(2);   // + ground-only rain capture
  scene.add(terrain);
  await progress('planting grass…');

  const avoid = [...props.avoid, ...placed.map((t) => ({ x: t.x, z: t.z, r: t.bush ? 0.6 : 0.9 }))];
  const grass = createGrass({ count: Q.grass, avoid });
  scene.add(grass.group);
  await progress('baking far forest…');
  // Step 2 / gap D2: far ring + understory of impostors (?noimp to compare)
  let far = null;
  if (!params.has('noimp')) {
    const atlas = await bakeImpostors(renderer, variants);
    far = createFarForest({ atlas, variants, placed, avoid: props.avoid });
    scene.add(far.group);
    if (params.has('impatlas')) {   // debug: expose the baked atlas as a PNG data URL
      const { rt } = atlas, px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, rt.width, rt.height);
      const c = document.createElement('canvas'); c.width = rt.width; c.height = rt.height;
      const id = c.getContext('2d').createImageData(rt.width, rt.height);
      for (let i = 0; i < px.length; i++) id.data[i] = Math.min(255, Math.pow(px[i] / 255, 1 / 2.2) * 255 * (i % 4 === 3 ? 0 : 1) + (i % 4 === 3 ? 255 : 0));
      c.getContext('2d').putImageData(id, 0, 0); window.__atlas = c.toDataURL();
    }
  }
  // canopy sky-occlusion (Step 1 / gap D1): ground under crowns sees less overcast sky
  const occluded = new Set();
  for (const root of [terrain, grass.group, props.group, ...(far ? [far.group] : [])]) root.traverse((o) => {
    const m = o.material;
    if (!m?.isNodeMaterial || occluded.has(m)) return;
    occluded.add(m);
    m.aoNode = m.aoNode ? m.aoNode.mul(canopyAO()) : canopyAO();
    m.needsUpdate = true;
  });
  await progress('summoning rain (compute)…');

  const rain = new Rain(renderer, scene, { maxDrops: Q.drops });
  const ambience = new Ambience();
  const lightning = new Lightning(lights, (d) => ambience.thunder(d));
  await progress('post-processing (SSR, bloom)…');

  const post = createPipeline(renderer, scene, camera);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.5, 1.3, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.5;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI * 0.53;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.25;
  if (params.get('cam')) {
    const v = params.get('cam').split(',').map(Number);
    camera.position.set(v[0], v[1], v[2]); controls.target.set(v[3], v[4], v[5]);
    controls.autoRotate = false;
  }
  controls.update();

  await progress('compiling shaders…');
  rain.captureCollision();
  // build every render/compute pipeline now, behind the loader, instead of
  // stuttering through ~175 lazy pipeline builds in the first visible frames
  const renderFrame = () => (params.has('nopost') ? renderer.render(scene, camera) : post.pipeline.render());
  if (params.has('nopost')) stripMrt(scene);
  // warm up from 4 yaw angles so objects outside the start view get pipelines too
  const camStart = camera.position.clone(), tgt = controls.target;
  for (let i = 0; i < 4; i++) {
    camera.position.copy(camStart).sub(tgt).applyAxisAngle(new THREE.Vector3(0, 1, 0), i * Math.PI / 2).add(tgt);
    camera.lookAt(tgt);
    grass.update(camera); rain.update(1 / 60, i / 60, tgt); renderFrame(); await new Promise((r) => setTimeout(r, 0));
  }
  camera.position.copy(camStart); camera.lookAt(tgt); controls.update();
  await renderer.backend.device?.queue.onSubmittedWorkDone();
  await progress('done');

  // ---------------------------------------------------------------- GUI
  const ui = {
    rain: weather.rain.value, autoWet: true, wetness: weather.wetness.value,
    wind: wind.strength.value, windDir: 30, gustSpeed: wind.gustSpeed.value,
    fog: atmosphere.fogDensity.value, lightning: lightning.enabled, strikeNow: () => lightning.strike(clockTime),
    ssr: 1, bloom: 0.25, veil: 1, exposure: renderer.toneMappingExposure, autoRotate: true, timeScale: 1, sound: false,
  };
  const gui = new GUI({ title: 'Rainy Forest' });
  const fW = gui.addFolder('Weather');
  fW.add(ui, 'rain', 0, 1, 0.01).name('rain intensity');
  fW.add(ui, 'autoWet').name('wetness follows rain');
  const wetCtl = fW.add(ui, 'wetness', 0, 1, 0.01).name('surface wetness').listen();
  fW.add(ui, 'fog', 0, 0.06, 0.001).name('fog density').onChange((v) => (atmosphere.fogDensity.value = v));
  fW.add(ui, 'lightning').name('thunderstorm').onChange((v) => (lightning.enabled = v));
  fW.add(ui, 'strikeNow').name('⚡ strike now');
  const fWi = gui.addFolder('Wind');
  fWi.add(ui, 'wind', 0, 1.5, 0.01).name('strength').onChange((v) => (wind.strength.value = v));
  fWi.add(ui, 'windDir', 0, 360, 1).name('direction °').onChange((v) => {
    const a = (v * Math.PI) / 180; wind.direction.value.set(Math.cos(a), Math.sin(a));
  });
  fWi.add(ui, 'gustSpeed', 0, 15, 0.1).name('gust speed').onChange((v) => (wind.gustSpeed.value = v));
  const fR = gui.addFolder('Rendering');
  fR.add(ui, 'ssr', 0, 1.5, 0.01).name('puddle reflections (SSR)').onChange((v) => (post.params.ssr.value = v));
  fR.add(ui, 'bloom', 0, 1, 0.01).onChange((v) => (post.params.bloom.value = v));
  fR.add(ui, 'veil', 0, 2, 0.01).name('rain veils').onChange((v) => (post.params.veil.value = v));
  fR.add(ui, 'exposure', 0.5, 2, 0.01).onChange((v) => (renderer.toneMappingExposure = v));
  fR.add(ui, 'timeScale', 0, 2, 0.01).name('time scale');
  const fC = gui.addFolder('Camera & Sound');
  fC.add(ui, 'autoRotate').name('auto orbit').onChange((v) => (controls.autoRotate = v));
  fC.add(ui, 'sound').name('🔊 ambience').listen().onChange((v) => (v ? ambience.start() : ambience.stop()));
  if (innerWidth < 700) gui.close();

  const soundBtn = document.getElementById('sound');
  soundBtn.addEventListener('click', () => {
    ui.sound = !ui.sound;
    ui.sound ? ambience.start() : ambience.stop();
    soundBtn.textContent = ui.sound ? '🔊 sound on' : '🔈 enable sound';
  });

  if (params.has('nogui')) { gui.hide(); document.querySelector('.hud').style.display = 'none'; soundBtn.style.display = 'none'; }
  if (params.has('rain')) ui.rain = +params.get('rain');
  if (params.has('wet')) { ui.autoWet = false; ui.wetness = +params.get('wet'); }
  if (params.has('fog')) { ui.fog = +params.get('fog'); atmosphere.fogDensity.value = ui.fog; }
  if (params.has('wind')) { ui.wind = +params.get('wind'); wind.strength.value = ui.wind; }
  if (params.has('ssr')) { ui.ssr = +params.get('ssr'); post.params.ssr.value = ui.ssr; }
  const stats = document.getElementById('stats');
  stats.textContent = `${placed.length} trees · ${grass.count.toLocaleString()} grass blades · ${Q.drops.toLocaleString()} GPU raindrops`;
  document.getElementById('loader').classList.add('hidden');

  // ---------------------------------------------------------------- loop
  let clockTime = params.has('t') ? +params.get('t') : 0, last = performance.now();
  let curtainPhase = null;
  let fpsAcc = 0, fpsN = 0;
  const fpsEl = document.getElementById('fps');
  const center = new THREE.Vector3();

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  renderer.setAnimationLoop(() => {
    const now = performance.now();
    // ?freeze: fixed 1/60 s steps, so frame N is identical on every run (tests)
    const wallDt = Math.min(0.1, (now - last) / 1000);
    const realDt = FREEZE ? 1 / 60 : wallDt;
    last = now;
    const dt = realDt * ui.timeScale;
    clockTime += dt;
    fpsAcc += wallDt; fpsN++;
    if (fpsAcc > 0.5) { fpsEl.textContent = `${Math.round(fpsN / fpsAcc)} fps`; fpsAcc = 0; fpsN = 0; }

    weather.rain.value = ui.rain;
    if (ui.autoWet) {
      // soaking takes time, drying takes longer
      const target = Math.min(1, ui.rain * 1.25);
      const rate = target > ui.wetness ? 0.08 : 0.025;
      ui.wetness += (target - ui.wetness) * Math.min(1, dt * rate * 4);
    }
    weather.wetness.value = ui.wetness;
    weather.time.value = clockTime;
    wind.time.value = clockTime;
    // rain-curtain drift phase, integrated so wind changes don't jump the bands (QA #20)
    if (curtainPhase === null) curtainPhase = clockTime * (wind.strength.value + 0.4);
    else curtainPhase += dt * (wind.strength.value + 0.4);
    atmosphere.curtainPhase.value = curtainPhase;

    controls.update();
    // keep the camera above the ground
    const gy = heightAt(camera.position.x, camera.position.z) + 0.6;
    if (camera.position.y < gy) camera.position.y = gy;

    // shadow frustum follows the view target (texel-snapped to avoid shimmer)
    const snap = 84 / Q.shadow;
    const tx = Math.round(controls.target.x / snap) * snap, tz = Math.round(controls.target.z / snap) * snap;
    lights.sun.target.position.set(tx, 0, tz);
    lights.sun.position.set(tx - 30, 50, tz - 18);

    lightning.update(clockTime);
    center.set(camera.position.x * 0.6 + controls.target.x * 0.4, camera.position.y, camera.position.z * 0.6 + controls.target.z * 0.4);
    rain.update(dt, clockTime, center);
    const g = Math.max(0, simplex2(clockTime * 0.25, 3.1) * 0.5 + 0.5);
    ambience.update(ui.rain, wind.strength.value, g * g * 1.4);

    grass.update(camera);
    renderFrame();
  });

  window.__forest = { renderer, scene, camera, controls, ui, rain, post, lightning, grass };
}

init().catch((e) => {
  console.error(e);
  $status.textContent = 'Error: ' + e.message;
  document.getElementById('loader').classList.add('error');
});
