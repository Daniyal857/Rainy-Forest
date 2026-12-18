# Rainy Forest: three.js WebGPU + TSL

A real-time rainy forest clearing: trees in gusting wind, GPU-simulated rain that
collides with the canopy, wet sand with reflective rippling puddles, moss, grass,
ferns, mushrooms and Blender-made rocks, logs and stumps.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/
```

URL options: `?q=low|high|ultra` (grass and raindrop counts), `?webgl` (force the
WebGL 2 backend), `?nogui`, `?cam=x,y,z,tx,ty,tz`, `?rain=0..1`, `?wind=0..1.5`,
`?wet=0..1`, `?fog=0..0.06`.

## What's in it

| Area | Technique |
| --- | --- |
| Renderer | `WebGPURenderer`, all materials written in TSL. It falls back to WebGL 2 automatically. |
| Trees | [ez-tree](https://github.com/dgreenheck/ez-tree) generates the geometry (8 species/presets, 15 seeds, 120 placed). The materials are replaced with TSL node materials. |
| Wind | A shared gust field (`src/wind.js`): scrolling noise fronts travel across the scene, so a gust visibly rolls through the grass and then reaches the trees. The trees use a 3-level model: trunk bend from the gust, branch sway that grows with distance from the trunk, and leaf-card flutter. The grass, ferns and rain all sample the same field. |
| Leaves | Spherical crown normals for volumetric shading, inner-crown darkening, per-card hue variation, fake translucency, and reduced specular through `MeshPhysicalNodeMaterial`. |
| Grass | 60k–420k instanced blades, each with its own height, lean and colour. Gust bending conserves blade length, normals are rounded, roots are darkened and blades thin out with distance. |
| Terrain | A heightfield with a meandering sandy stream bed. Four materials (wet sand, moss, grass soil, leaf litter) are height-blended using each texture's height channel. Anti-tiling uses two rotated scales blended by noise. |
| Wetness | `wetSurface()` follows Lagarde's wet-surface model: porous albedo darkens and saturates, and a water film lowers roughness. Puddles grow as wetness rises and settle into the low texels of the height maps, with a damp capillary ring around them. Bark gets uneven rain streaks. |
| Rain | A compute shader moves 30k–140k drops (`instancedArray`). A top-down height capture of the terrain, canopy, rocks and log is the collision map, so you stay dry under trees. Every impact spawns an animated splash crown. Streaks are velocity-aligned and stretched by motion blur. |
| Puddles | Procedural impact-ring normals in 3 jittered layers, plus SSR (`SSRNode`). Each material writes its own SSR mask to an MRT channel, so only water and wet film reflect. |
| Sky & light | An HDR overcast dome (the sky is the light source) with a forest tree line in the environment map, a drifting cloud background, exponential height fog, and lightning that flickers the light and clouds. |
| Post | MRT scene pass, SSR, bloom (lightning and glints only), screen-space rain veils over distant geometry, grade, vignette and grain. ACES tone mapping. |
| Audio | Fully synthesized with WebAudio: rain hiss and body, band-passed wind that follows gusts, random drips, and thunder delayed by strike distance with a crack for close strikes. |

## Tests (`tests/`)

Headless Chromium + SwiftShader; Playwright must be installed (it is in the dev
container). Each script starts its own Vite server (or set `BASE_URL`).

```bash
npm run test:compile            # WebGPU + WebGL, with/without post: shader, GPU-validation and page errors
npm run test:visual             # 5 fixed cameras (WebGL) vs docs/baseline/*.jpg
npm run test:visual -- --update # re-baseline after an intended visual change
npm run test:perf               # draw calls / triangles / GPU memory per preset (feeds docs/PERF.md)
```

The visual suite pins the clock and seeds `Math.random` from outside the app,
so renders are bit-exact between runs. Headless WebGPU only works through an
offscreen swap-chain shim (see `tests/lib.mjs`); without it the device is
destroyed on the first present and shader errors go unreported. Findings live in
`docs/QA_REPORT.md` and the perf budget in `docs/PERF.md`.

## Asset pipeline (`tools/`)

- `blender_assets.py` runs headless Blender 5.3 (`pip install bpy`). It sculpts 6 rocks as high-poly meshes (plane-cut facets, strata, fBm, chips) and bakes them in Cycles onto low-poly game meshes: a tangent normal map, procedural albedo with pointiness-driven cavity grime, and self-only AO into one 2048 atlas. It also models a fallen log, a stump with root flares and cut-end ring masks, 3 procedural ferns (fronds with pinnae and wind weights in the UVs) and 2 mushroom clusters, then exports `tools/forest_kit.glb` (converted to the served `public/models/forest_kit.json` with `tools/glb2json.mjs`) and renders `docs/blender_kit_preview.png`.
- `make_textures.py` generates seamless PBR sets (albedo, normal, height/roughness/AO) from periodic value and Worley noise: rippled sand with pebbles and mineral specks, clumpy moss, and forest soil with leaf litter and twigs.

```bash
python -m venv .venv && .venv/bin/pip install bpy numpy pillow
.venv/bin/python tools/make_textures.py public/textures
.venv/bin/python tools/blender_assets.py public/models docs/blender_kit_preview.png
```

Credits: the tree generator, bark and leaf textures come from ez-tree by Dan
Greenheck (MIT). Everything else is procedural and made for this project.

## Deployment (Vercel)

| Purpose | URL |
| --- | --- |
| Production (`main`) | https://rainy-forest.vercel.app |
| Experiment preview (`experiment/rainy-forest`) | https://rainy-forest-preview.vercel.app |

GitHub holds the code and assets, and Vercel hosts the live builds. After you
connect this repo in Vercel (Project → Settings → Git), every push to a branch
gets its own preview URL and every push to `main` updates production. To deploy
manually from a checkout instead:

```bash
npx vercel deploy          # preview
npx vercel deploy --prod   # production
```

`vercel.json` pins the Vite build (`npm run build` → `dist/`) and long-lived caching for textures.
