# Perf budget (roadmap 7.7)

Measured on `main` at `9811802` (three r187), 2026-12-18. Collected by
`npm run test:perf` (raw JSON in `test-results/perf.json`), plus one-off probes
quoted below.

**Caveats.** Everything here ran headless on SwiftShader, a CPU rasterizer, on
4 vCPUs.
- The **counts are exact**: draw calls, triangles, memory, bytes.
- The **timings are not representative** of real GPUs, so no fps is given. The only real-hardware number is the owner's: about 28 fps on "high", WebGPU.
- Per-pass GPU time needs the timing overlay (1.1) on real hardware.
- Viewport 1280×720, DPR 1 (headless). Default camera: `cam=-4.5,2.6,15.5,0.5,1.3,0`.

## Per preset, one full frame

The frame covers: shadow map, MRT scene pass, SSR, bloom, output, and the rain compute pass.

| preset | grass blades | raindrops | shadow map | draw calls | render passes | triangles drawn | compute dispatches | GPU textures | vertex + index buffers | storage buffers | GPU total | pipelines |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| low | 60 000 | 30 000 | 1024² | **327** | 21 | **5.48 M** | 1 | 246 MB (55) | 19.2 MB | 0.9 MB | **268 MB** | 175 |
| high | 240 000 | 90 000 | 2048² | **327** | 21 | **7.28 M** | 1 | 270 MB (55) | 24.7 MB | 2.7 MB | **300 MB** | 175 |
| ultra | 420 000 | 140 000 | 4096² | **327** | 21 | **9.05 M** | 1 | 366 MB (55) | 30.2 MB | 4.3 MB | **403 MB** | 175 |

WebGL 2 gives identical counts, with 176 programs. JS heap is 65–82 MB on WebGPU and 98–125 MB on WebGL.

### Where the triangles come from

These are the scene totals before frustum culling. Shadow-pass triangles are listed separately and are drawn **in addition** to the main pass.

| group | meshes | main pass | shadow pass | note |
|---|---|---|---|---|
| **pebbles** (props) | 6 instanced | **1.50 M** | – | 2 600 instances of the full **576-tri rock mesh**, for stones 3–19 cm across |
| ferns (props) | 3 instanced | 0.53 M | 0.53 M | 207 instances × 2.3–2.8 k tris, cast shadows |
| tree bark | 120 | 1.03 M | 1.03 M | one draw per tree, plus a second one in the shadow pass |
| tree leaves | 120 | 0.70 M | 0.70 M | DoubleSide + alphaTest (discard, so no early-Z) |
| grass | 1 instanced | 0.54 / 2.16 / 3.78 M | – | 9 tris per blade, `frustumCulled = false`, so every blade is drawn even behind the camera |
| terrain | 1 | 0.18 M | – | 300² grid |
| rocks, log, stumps, mushrooms | 10 | 0.08 M | 0.03 M | |
| rain streaks + splashes | 2 instanced | 0.09 / 0.27 / 0.42 M | – | |
| **sum** | | **4.66 / 6.46 / 8.23 M** | **2.29 M** | low / high / ultra |

### Where the texture memory goes (low; high and ultra only add shadow map size)

| MB | what |
|---|---|
| **85.3** | 16 × 1024² ez-tree bark and leaf textures, embedded as data URIs in the ez-tree bundle |
| 42.7 | rocks albedo + normal, 2 × 2048² |
| **21.3** | `moss_albedo.jpg` loaded **4 times** (terrain, trees, rocks, wood), so 16 MB is duplicate (QA_REPORT M2) |
| 42.7 | terrain sets: sand, moss, forest × albedo, normal, data (8 × 1024²; moss albedo counted above) |
| 12 | rain collision map 1024² half-float + its depth |
| 8 / 32 / **128** | shadow map: a depth texture **plus** an RGBA8 `ShadowMap` colour target of the same size, at low / high / ultra |
| ~35 | post targets at 720p: scene MRT (output, normal, metalrough, depth), SSR at half resolution, bloom mips, PMREM, frame-buffer target |

All albedo and normal maps are uncompressed RGBA8 with mips. KTX2/Basis would cut the ~190 MB of material textures by roughly 4–6×.

## Download and bundle

| item | size |
|---|---|
| JS bundle (`vite build`, one chunk) | **5.02 MB** (3.27 MB gzip). `@dgreenheck/ez-tree` alone is 4.0 MB, almost all base64 textures |
| `public/textures` (11 files) | 17.5 MB (PNG normal and data maps are 1.3–4.5 MB each) |
| `public/models/forest_kit.json` (the one that's loaded) | 1.08 MB |
| `public/models/forest_kit.glb` (shipped, **unused**) | 0.81 MB |
| `dist/` total | 25 MB |

## Load time

SwiftShader, WebGPU, time from navigation to the loader hiding:

| preset | time |
|---|---|
| low | 4.0 s |
| high | 22.3 s |
| ultra | 32.2 s |

The WebGL runs are noisier (13–40 s). Most of the growth with the preset is **main-thread CPU**, not the GPU:
- The grass scatter loop alone takes **0.36 / 1.43 / 2.52 s** in Node on this machine (low / high / ultra). That is 0.44 M / 1.76 M / 3.07 M `splatAt()` fbm evaluations.
- The `avoid` list runs a linear `Math.hypot` check per accepted blade against about 380 footprints (rocks, ferns, trees). That's roughly 90 M checks on "high".
- ez-tree generates 18 tree variants synchronously.
- After the loader hides, textures are still streaming (QA_REPORT M8), and the 175 pipelines compile lazily on the first frames (QA_REPORT M1).

## Biggest suspected costs, ranked

The ranking uses the evidence above. Confirm items 1–3 with the timing overlay (1.1) before optimizing.

1. **Terrain fragment shader.**
   - It covers roughly 60–70% of the screen in the default views (estimated from the baseline frames).
   - `main` does 24 texture fetches per pixel: 4 layers × 2 anti-tile taps × 3 maps. PR #2 raises that to 36, all `textureGrad` with anisotropy 8.
   - It also runs a 3-layer procedural rain-ripple loop, an `mx_noise` variation term and the wet-surface model. All four layers are always sampled, even where a layer's weight is 0.
   - Cheap wins: a per-layer `If(weight > 0.02)` branch; one shared hex grid for all layers; packed textures (1.4).
2. **The pebbles: 1.5 M micro-triangles.**
   - 2 600 sub-pixel to few-pixel stones use the full 576-tri rock mesh and the full rock material (moss overlay with its own noise and an extra texture fetch).
   - GPUs shade micro-triangles in 2×2 quads, so most of that work is wasted.
   - A 20–40 tri pebble mesh would cut this to about 0.08 M. A cheaper material, or dropping pebbles beyond about 25 m, would help further.
3. **The shadow pass re-renders 2.29 M triangles with full wind vertex shaders every frame.**
   - The trees cast shadows for 240 draws, and each vertex evaluates `gust()` (2 × `mx_noise_float`) plus 3 `flutter` sines.
   - The ferns (0.53 M) cast shadows too.
   - Ultra spends **128 MB** on a 4096² depth texture plus an RGBA8 colour target.
   - Options: drop fern shadows, use a lower-tessellation shadow proxy for far trees, update the shadow map every 2nd frame, use 2048² on ultra (1.6).
4. **Grass is never culled.**
   - 60 k–420 k blades (up to 3.78 M tris) go through the vertex shader every frame. Each vertex computes the gust noise (`varying(gust(base.xz))` is still evaluated per vertex: 11 per blade).
   - `frustumCulled = false`, and nothing is culled by distance or frustum. In a typical view, an estimated half of all blades sit behind the camera.
   - That is roadmap 1.2.
5. **Draw calls.** There are 327 per frame, identical across presets.
   - 120 trees × (bark + leaves) are separate meshes, drawn again in the shadow pass.
   - Instancing per variant (18 variants × 2 parts) would bring the trees from ~480 draws (main + shadow, before culling) to ~72 (1.3).
6. **Post.**
   - 21 render passes per frame: shadow, the 3-target MRT scene pass, SSR at 0.5×, SSR blur, bloom mips, output.
   - SSR runs over the whole screen even though only puddles and the wet film have metalness above 0 (1.5).
7. **Rain compute** always updates all `maxDrops` (30 k–140 k), even at `rain = 0` (QA_REPORT M6). This is cheap per drop but free to fix.
8. **Memory and download, not frame time.**
   - 85 MB of ez-tree textures and a 4 MB JS payload.
   - 16 MB of duplicate moss textures.
   - Uncompressed RGBA8 everywhere.
   - An unused 0.8 MB model file shipped.

## Re-running

```bash
npm run test:perf                                # WebGPU, low/high/ultra
BACKENDS=webgpu,webgl PRESETS=high npm run test:perf
```

Each run prints the table above and a per-texture memory breakdown. The breakdown hooks `Info.memoryMap`, in the harness only.
