# QA report: code review pass (roadmap 7.5, 7.6)

Scope: `src/` on `main` at `9811802`, three r187, plus PR #2 where noted.
Method: reading the code against the three r187 source, and headless Chromium
runs (SwiftShader) of the new `tests/` scripts. A reproduction is given for
each item. Ranked by severity. **No rendering code was changed in this PR.**

| Sev | Meaning |
|---|---|
| 🔴 High | Wrong output, or a silent failure users or tests will hit |
| 🟠 Medium | Measurable waste, or a trap for planned roadmap work |
| 🟡 Low | Hygiene, dead code, small leaks |

---

## 🔴 High

### H1. `?nopost` loses the terrain and rocks on WebGL, and the whole frame on WebGPU (roadmap 7.6: confirmed)
- **Repro (WebGL):**
  ```
  node tools/shot.mjs "http://localhost:5173/?webgl&nogui&q=low&nopost&cam=2.2,1.15,6.5,3.6,0.2,-2" out.png
  ```
  The terrain, the 6 rock `InstancedMesh`es and all the pebbles are missing, and the fog colour shows through. The console logs `GL_INVALID_OPERATION: glDrawElements(Instanced): Active draw buffers with missing fragment shader outputs` (2 non-instanced draws + 19 instanced draws per frame at this camera).
- **Repro (WebGPU):** the frame is **entirely black**. With the device kept alive (see H2), three logs `Error while parsing WGSL: structures must have at least one member` (`struct OutputType {}`) for 2 `MeshStandardNodeMaterial` pipelines (terrain and rocks). Without the harness fix it fails silently. `npm run test:compile` reports it, and also has a flat-frame pixel check as a backstop.
- **Cause:** `terrain.js` and `props.js` (`rockMaterial`) set `material.mrtNode` (the SSR mask and the terrain's water normal). In `NodeMaterial.setupOutput` (r187, around line 560), when the renderer has **no** MRT but **does** render into a target, the material MRT is used **on its own** (`resultNode = materialMRT`). `renderer.render()` with ACES tone mapping always renders into the internal frame-buffer target (`needsFrameBufferTarget`), and that target's texture is not named `output`. `MRTNode.setup` matches outputs by texture name, finds none, and the fragment ends up with no colour output. WebGL drops those draws. On WebGPU the pipeline is invalid, which takes the pass down with it.
- **Proof:** in the same session, clearing `mrtNode` on those materials at runtime makes nopost render correctly on WebGPU. Turning off tone mapping and colour-space conversion (so there is no frame-buffer target) also makes it render.
- **Fix (Lead):** apply the per-material SSR outputs only inside the post `pass()`. For example, have `createPipeline` own the MRT override: keep the nodes in `material.userData.ssrMRT` and assign `mrtNode` only when post is on. The cheap version: in `main.js`, when `nopost` is set, traverse the scene and set `mrtNode = null`. The same trap will hit any future non-MRT render of these materials: cube cameras, reflection probes, or a `renderer.compileAsync()` on the canvas.

### H2. Headless WebGPU destroys the device on the first canvas present, so earlier WebGPU checks were blind (test infra, not an app bug)
- **Repro:** a raw WebGPU page that only clears the canvas each frame gets `device.lost` (reason `destroyed`) at frame 2. This happens under chromium-headless-shell and under the `chromium` channel, with and without Vulkan, ANGLE and unsafe-SwiftShader flags. In the app, the device dies the moment the loader finishes (everything earlier only renders to render targets).
- **Impact:** every later pipeline error is swallowed. The log shows only `Instance dropped in popErrorScope`, which is the "known benign" message: it is the symptom of the device loss. This is also why WebGPU screenshots come out blank.
- **Fix (done here):** `tests/lib.mjs` → `WEBGPU_OFFSCREEN_SHIM` redirects the canvas swap-chain texture to an offscreen texture, so nothing is presented and the device stays alive. The shim also throttles `requestAnimationFrame` on `queue.onSubmittedWorkDone()`. Without presentation there is no back-pressure: the GPU queue grew to more than 4 GB, `mapAsync` never resolved, and the next page load hung. `captureWebGPU()` reads the pixels back, which gives **real WebGPU screenshots headless** for the first time. With the shim, `Instance dropped` no longer appears.

### H3. PR #2: the hex-tile hash collapses on about 40% of the terrain (if merged as is)
TSL `hash()` casts its seed to `uint`, and the seed goes negative. All three hex taps then share one transform, so the tiling comes back. Details and the fix are in the [PR #2 review](https://github.com/Daniyal857/Rainy-Forest/pull/2#pullrequestreview-6405865485).

---

## 🟠 Medium

### M1. The "compiling shaders…" step doesn't compile anything
`main.js` shows the step, but only runs `rain.captureCollision()`. About 178 render pipelines (`renderer.info.memory.programs`, WebGPU, q=low) are then built lazily on the first frames, and again whenever a new object type first enters the view. On real GPUs that is a visible hitch after the loader fades out.
**Fix:** `await renderer.compileAsync(scene, camera)` there. But do it only after H1 is fixed, or compile through the post `scenePass` (MRT bound). Otherwise it compiles the broken non-MRT variants.

### M2. `moss_albedo.jpg` is loaded into 4 separate GPU textures
It is loaded by `terrain.js` (`loadSet('moss')`), `trees.js` (`mossSet`), and `props.js` → `mossyOverlay()`, which calls `tex()` again on every call (rocks and wood make 2 more). Each copy is 1024² RGBA8 with mips, 5.3 MB, so **16 MB of duplicate VRAM** plus 3 extra decodes. This is measured: `npm run test:perf` shows `moss_albedo.jpg ×4 = 21.3 MB`.
**Fix:** one module-level texture cache, e.g. `textures.js` with `getTexture(url, srgb)`.

### M3. ez-tree inlines 20 base64 textures: ~4 MB of the 5.0 MB JS bundle
`vite build` gives one 5.02 MB chunk (3.27 MB gzip). `@dgreenheck/ez-tree/build/ez-tree.es.js` alone is 4.0 MB, mostly `data:image` bark and leaf textures for every species. All of them are decoded at import, including species the scene never uses.
**Fix:** alias ez-tree's texture module to a stub and load only the bark and leaf maps the 8 presets need from `public/`. Or lazy-import ez-tree and drop its textures after the variants are built.

### M4. Both model formats are shipped, and only one is used
`public/models/forest_kit.glb` (0.81 MB) and `forest_kit.json` (1.08 MB, the base64 glTF written by `tools/glb2json.mjs`) both end up in `dist/`. `props.js` loads the `.json`, which is 33% bigger and has to be base64-decoded; the README describes the `.glb`. Load the `.glb` and stop shipping the other file. If the `.json` exists to work around a hosting MIME issue, write that down.

### M5. No teardown path, which will block adaptive quality (1.7)
Quality is read once from the URL, so nothing leaks today. Nothing can be disposed, though:
- `Rain` has no `dispose()`. It owns 2 `instancedArray` storage buffers (16 B × maxDrops each), `collisionRT` (1024² half-float), 2 geometries and 3 materials.
- The grass `InstancedBufferAttribute`s (32 B × count) are created per call.
- `createPipeline` builds SSR and bloom render targets.

Before 1.7 lands, add `dispose()` to `Rain`, to the `createGrass` result and to the post pipeline, and test it with `renderer.info.memory` before and after a switch. `tests/perf.mjs` already reads those counters.

### M6. Rain compute always dispatches `maxDrops`
`Rain.update` scales only the drawn `count` by rain intensity. `computeUpdate` still runs over all 30k–140k drops even at `rain = 0`.
**Fix:** skip the dispatch when `n === 0`, and/or dispatch only `n` drops (the compute node's count / `setCount`).

### M7. WebGPU device loss is unhandled
After a device loss the loop keeps going: the HUD shows "60 fps" over a black canvas (seen headless, see H2). Real-world causes are driver resets and the GPU process crashing.
**Fix:** hook `renderer.onDeviceLost` (r187), stop the loop, and show the loader's error state with a "reload" hint.

### M8. Textures load after the loader hides, and fail silently
`TextureLoader.load()` is fire-and-forget everywhere, with no `onError`. The loader hides while the 11 PNG/JPG sets (about 17 MB) are still streaming, so surfaces pop in, and a 404 stays black without any message.
**Fix:** one `THREE.LoadingManager` shared by all the loaders, and await it before `done`.

---

## 🟡 Low

- **L1. `Lightning.update` allocates `new THREE.Color(0xe4ecff)` every frame,** and `pulses.filter` allocates a new array every frame. Hoist the colour into a constant.
- **L2. `Ambience.stop()` only fades the master gain.** The `AudioContext` and its 4 looping sources keep running. Call `ctx.suspend()` after the fade and `resume()` in `start()`.
- **L3. `Rain.captureCollision` calls `renderer.setClearColor(0x000000, 1)` and never restores it.** It is harmless today because black is the default, but it will surprise whoever changes the clear colour.
- **L4. Resize** is otherwise fine. `RenderPipeline`, SSR and bloom follow the renderer size, and the collision RT is fixed size. `Q.dpr` is computed once, though, so moving the window to a display with a different DPR keeps the old ratio. Low impact.
- **L5. Non-determinism.** Lightning scheduling, strike pulses and audio use `Math.random`, and the clock uses `performance.now`. For tests, the harness pins both from outside (`FREEZE_SHIM` in `tests/lib.mjs`). A native `?seed=&freeze` (7.4) would make this explicit.
- **L6. Dead code and unused imports:**
  - `grass.js`: `vec2`, `cross`, `puddleField`
  - `post.js`: `uv`
  - `props.js`: `vec4`, `hash`, `instanceIndex`, `splatAt`
  - `rain.js`: `mix`, `max`
  - `sky.js`: `vec4`
  - `terrain.js`: `uniform`, `dot` on `main`
  - `trees.js`: `positionWorld`, `uniform`, `normalLocal`, `attribute`
  - `wind.js` re-exports `vec2` for no reason.
  - In `post.js`, `params.exposure` is never driven (the GUI changes `renderer.toneMappingExposure`).
  - `createForest(onProgress)` is never passed a callback.
  - In `terrain.js`, `?dbg=mirror2..4` look like leftover experiments.
- **L7. `package.json`** still has the placeholder `name: "forest"`, an empty description and `main: index.js`, and no lint script. A minimal `eslint` with `no-unused-vars` would have caught L6 (roadmap 7.3).

---

## What the new tests cover

| Command | What it checks | Runtime (SwiftShader, 4 vCPU) |
|---|---|---|
| `npm run test:compile` | WebGPU + WebGL 2, with and without post: WGSL / GLSL / TSL errors, WebGPU validation errors, GL errors, page errors, wrong backend, loader failure, and a **flat-frame** check (catches silent pipeline failures like H1 on WebGPU). The nopost modes are listed as known failures (H1) until they're fixed. | ~6 min (4 modes) |
| `npm run test:visual` | 5 fixed cameras on WebGL, frozen clock and seeded RNG, RMSE + pixelmatch against `docs/baseline/*.jpg`. `-- --update` re-baselines. | ~1 min per camera |
| `npm run test:perf` | Per-preset draw calls, triangles, compute, `renderer.info.memory`, load time, network bytes. Feeds `docs/PERF.md`. | ~1–2 min per preset |
