# Research round 03: best quality-per-ms techniques for the top gaps

Researcher · 2026-12-18 · based on `main` at `f3a0b80` (grass rework merged), three **0.187.0**.
Companion to the Designer's GAP_REVIEW. This document is the *how*; the gap ranking is the Designer's.
Earlier rounds: [RESEARCH_01](RESEARCH_01.md) (broad survey), [RESEARCH_02_grass](RESEARCH_02_grass.md) (grass, now shipped).

**Method.**
- For each gap I list 2–4 techniques, ordered by **quality per millisecond**. Each has links, an estimated cost, and the r187 entry point.
- **r187 claims** were checked in `node_modules/three` or in the r187 example sources on GitHub (`examples/<name>.html` at tag `r187`).
- **"est." costs** are my estimates for a mid-range GPU at 1080p, not measurements. Confirm them with the timing overlay (ROADMAP 1.1).
- **Gap list.** These are the Lead's five likely gaps, plus two candidates I'd add: **G6, grounding / ambient occlusion**, and **G7, sky**.
- **Reconciled** with the Designer's [GAP_REVIEW](../storyboard/GAP_REVIEW.md) (PR #14, gaps **D1–D10**, their numbering is the shared index). See the mapping and the agreed top 5 directly below. The per-gap sections G1–G7 keep their original letters, with the D-numbers they serve.

---

## Gap index: Designer D1–D10 ↔ research sections

| Designer gap (GAP_REVIEW) | Hurts most (shots) | Research section(s) |
|---|---|---|
| **D1** Flat, sourceless light; no value structure | 08, 02 | **G6** (GTAO), **G5** (LUT grade, tone mapper, IBL follows grade), canopy sky-occlusion (RESEARCH_01 §B.5 item 2) |
| **D2** Thin "lollipop" forest on bare hills | rim, 02, 13 aerial | RESEARCH_01 §B.6 (impostors), §G3c tile scatter reused for understory (below), G2a rain fog for the far layers |
| **D3** Crowns read as cards | 08 | **G1** a–c (sky back-light + crown occlusion, cluster cards, anti-aliased edges) |
| **D4** Stream has no water | 03, 04 (SM3) | RESEARCH_01 §B.3 (flow map, Beer–Lambert, foam) |
| **D5** Stream bed reads as beach sand | 03 | **G3** (ripple normals, near parallax, clutter); the albedo and silt changes are art values (GAP_REVIEW §5) |
| **D6** Puddles are dark stains, not mirrors | 05, 11 | RESEARCH_01 §B.4 (SSR + local probe fallback). The Designer's "env with the tree-line silhouette" is the cheap version of the same idea |
| **D7** Rain barely reads | 08, 02 | **G4** (sky-lit streaks, length, splashes), **G2a** (rain fog, curtains, ground mist) |
| **D8** Too clean, no debris | 03 | **G3c** (clutter on the grass tile system) |
| **D9** Flat composition | 02, 03, 05, 07 | No technique needed (placement) |
| **D10** Flat white sky | 02, 07 | **G7** + **G5c** |

## Agreed top 5: build order and ms budget

This follows the Designer's suggested order (light first, then forest mass, crowns, water, rain). For each step I've picked the highest quality-per-ms technique.
Budgets are **estimates at 1080p, mid-range GPU**. Measure each step with the timing overlay (ROADMAP 1.1) before starting the next.

| Step | Designer gaps | Build (in this order) | Budget (est.) |
|---|---|---|---|
| **1. Light and value structure** | D1, D10 | (a) GTAO on the existing MRT normal+depth, 0.5 res, 8–12 samples, `lit × mix(1, ao, 0.8)` (G6a). (b) **Canopy sky-occlusion**: one tap of the existing rain collision height map (canopy above the surface?) feeding the materials' `aoNode`, so the IBL and hemi drop to ×0.35 under a full canopy (per GAP_REVIEW). This is the same tap as RESEARCH_01 §B.5 item 2. (c) IBL 0.9 → 0.6 in Overcast. (d) Grade presets as 3D LUTs + an AgX/Neutral trial (G5a/b). (e) Cloud-base contrast in `backgroundNode` (G7). | **≤ 0.9 ms** (GTAO 0.5–0.8, the rest ≈ 0.1) |
| **2. Forest mass** | D2 | (a) A **far ring of 300–600 impostors** at 35–90 m: cross billboards first (a cheap bake), octahedral if the popping shows (RESEARCH_01 §B.6). (b) **Understory** of 2–4 m saplings and shrubs as cards, placed with the grass **tile system** (bounds + density LOD, RESEARCH_02 §1), about 1 per 6 m² in the 14–35 m ring. (c) Dark rim albedo + fog +0.006 past 40 m (art values). Prefer cards for the understory: 300 real ez-tree saplings at ~2 k triangles each would cost about 0.6 M alpha-tested triangles. | **≤ 1.0 ms** (impostors 0.3–0.6 with overdraw, understory cards 0.2–0.4) |
| **3. Crowns** | D3 | (a) Sky back-light + crown occlusion in `emissiveNode` and `aoNode` (G1a). (b) Trunk moss/lichen mask by world-up + base height (≈ 0, art values in GAP_REVIEW §3). (c) **Cluster leaf cards** (G1b) rather than ez-tree ×1.5–2 leaves: the GAP_REVIEW's "more leaves" would add about 0.35–0.7 M alpha-tested triangles, roughly +0.4–0.8 ms. | **≤ 0.2 ms** with clusters (≈ +0.6 ms if leaves are simply doubled) |
| **4. Water** | D4, D6, D5 | (a) Stream ribbon: analytic flow map, Beer–Lambert tannin, rock foam (RESEARCH_01 §B.3). (b) SSR → local cubemap fallback for puddles and the stream (RESEARCH_01 §B.4a). (c) Bed albedo, silt and ripple changes (GAP_REVIEW §5) + raindrop ripples on all flat wet ground (G3a). | **≤ 0.5 ms** (ribbon 0.2–0.4, probe fallback ≈ 0.05, ripples ≈ 0.1) |
| **5. Rain readability** | D7 | (a) Streaks coloured by sky radiance (G4a). This is the physical answer to GAP_REVIEW's "brighter against dark backdrops", and it doesn't need the scene colour, which the streaks can't sample because they render inside the scene pass. (b) Physical streak length + a few large close drops (G4b). (c) Rain fog + curtain modulation + a 0.3 m ground-mist band in the analytic fog (G2a). (d) Material-aware splashes (G4c), then canopy drips. | **≤ 0.3 ms** |

**Total: about 2.5–3 ms (est.)** for all five steps. The grass rework freed about 1.4 M triangles (2.16 M → ≈ 0.7 M drawn), which should cover most of it on "high". If step 2 overruns, the first lever is impostor overdraw (smaller cards, `alphaTest` 0.6).
**Deferred:** volumetric shafts (G2b, 0.4–1.0 ms, "After rain" only), alpha-to-coverage or TRAA (G1c/G6c, waiting on the AA decision), clutter (D8 / G3c), and composition anchors (D9, placement only).

## Photo references for gaps D1, D2 and D5 (requested by the Designer)

Links only; nothing was downloaded. The agency photos (USGS, NPS, USFWS) are public domain. Check each file's licence before any reuse.

| Gap | Where to look | What to take from it |
|---|---|---|
| **D1** overcast forest-floor values | 08, 02 | [Wikimedia Commons: Category:Forest floors](https://commons.wikimedia.org/wiki/Category:Forest_floors); NPS Olympic NP, [temperate rain forests](https://home.nps.gov/olym/learn/nature/temperate-rain-forests.htm) and [mosses](https://www.nps.gov/olym/learn/nature/mosses.htm); USGS [moss-covered trees](https://www.usgs.gov/media/images/a-photo-moss-covered-trees) and [moss-covered logs](https://www.usgs.gov/media/images/a-photo-moss-covered-logs) (Hoh, Spruce Trail) | Sample the values under the canopy vs in open gaps. Expect the dark floor and trunk bases far below the GAP_REVIEW's "25–30% sRGB" today. Moss stays matte even when soaked (RESEARCH_01 pillar 4). |
| **D2** dense forest edge from a clearing | rim, 02, 13 aerial | [Commons: Category:Glades](https://commons.wikimedia.org/wiki/Category:Glades) (open areas inside woodland: the "clearing looking out" view); [Commons: Category:Forest boundaries](https://commons.wikimedia.org/wiki/Category:Forest_boundaries); [Commons: Category:Tree lines](https://commons.wikimedia.org/wiki/Category:Tree_lines) (mostly alpine, so use it for the silhouette layering only); Schönberger "Cloud Forest" (RESEARCH_01 ref 4) for the fog layers | Look for: a closed dark wall, saplings and shrubs filling the bottom 3 m, trunks visible only in the first rows, and no ground visible beyond. |
| **D5** forest creek bed | 03 | USGS [Clear Creek streambed](https://www.usgs.gov/media/images/clear-creek-streambed) (rocks, leaves and fine sediment seen through the water); USGS [stream with leaves on the banks](https://www.usgs.gov/media/images/stream-leaves-banks) (Bunnell Brook, CT); USFWS [Woodland Stream portrait](https://www.fws.gov/media/woodland-stream-portrait); NASA [tannin-stained water](https://earthobservatory.nasa.gov/images/147517/stained-winyah-bay) (RESEARCH_01 ref 14) | A mixed, darker bed: silt, gravel bars and leaf drifts in the low spots. Banks are mossy and root-laced, not a clean sand edge. |

---

## Research ranking (before reconciliation)

Kept for reference. The agreed top 5 above supersedes the order.

| # | Technique | Gap | Est. cost | Why it ranks here | r187 entry point |
|---|---|---|---|---|---|
| **1** | **Screen-space AO (GTAO) from the existing MRT normal + depth**, at half resolution, multiplied into the lit colour | G6 (also G1 and G3) | 0.5–0.8 ms | The biggest realism gain per ms in a forest. It grounds trunk bases, rocks and the log, puts depth inside crowns and grass, and darkens the forest floor under the canopy. Nothing provides contact darkening today. | `ao()` in `examples/jsm/tsl/display/GTAONode.js`; example `webgpu_postprocessing_ao` |
| **2** | **Sky-driven foliage translucency + crown sky-occlusion**, the same function as the grass back-light | G1 | ≈ 0 | The leaves currently use a constant `emissive × 0.08`. Translucency that follows the sky direction and is occluded inside the crown makes the canopy read as a lit volume, at no cost. | `trees.js` → `leafMaterial` (`emissiveNode`) |
| **3** | **3D-LUT grade per preset + tone-mapper choice (AgX or Neutral)** | G5 | ≈ 0.05 ms | The grade is hard-coded in `post.js` (GRADES issue #13). A LUT lets the Designer grade in a real tool and blend presets along the weather timeline. | `lut3D()` in `examples/jsm/tsl/display/Lut3DNode.js`; `LUTCubeLoader`; example `webgpu_postprocessing_3dlut` |
| **4** | **Sky-lit rain streaks + material-aware splashes** | G4 | ≈ 0.1 ms | Streaks are a flat `vec3(0.55, 0.6, 0.68)` at opacity 0.32. Lighting them from the sky (Garg & Nayar) makes them bright against trunks and invisible against the sky, as in real footage. | `rain.js` `rainMat.colorNode` |
| **5** | **Height fog upgrade (sun phase + rain fog + noise), then a `VolumeNodeMaterial` box for shafts** | G2 | 0.05 ms, then 0.4–1.0 ms | The fog step is nearly free and gives depth. The volume box gives shadowed shafts through canopy gaps for the "After rain" grade. | `scene.fogNode` (`sky.js`); `VolumeNodeMaterial`; example `webgpu_volume_lighting` |
| 6 | **Ground: near-field parallax, raindrop ripples on all flat wet ground, clutter scatter** | G3 | 0.2–0.5 ms | It closes the "flat ground" look in low shots (03, 04, 05). The clutter costs mostly memory, not ms. | `parallaxUV` (example `webgpu_parallax_uv`); the existing ring normals in `terrain.js` |
| 7 | **Alpha-to-coverage (with MSAA) or alpha-hash + TRAA on leaf cards** | G1 | depends on the AA path | Softer, denser-looking crown edges with no shimmer, but it is tied to an anti-aliasing decision (MSAA vs TRAA) the Lead hasn't made. | `material.alphaToCoverage`; example `webgpu_materials_alphahash`; `traa()` |

**Stacking budget.** Items 1–6 together come to about 1.5–2.5 ms est. Items 1–4 are about 0.7–1.0 ms and fix four gaps.

---

## G1. Tree canopy: density and translucency

**Today (`src/trees.js`).**
- Leaves are alpha-tested cards with `alphaTest 0.5`, `DoubleSide`.
- Crown shading is faked with spherical normals and an inner-crown darkening term (`inner`/`heightK`).
- Translucency is `emissive = albedo × (0.9, 1.0, 0.6) × 0.08 × (heightK + 0.3)`, which has no direction.

| Technique | What it does | Cost | Refs / r187 |
|---|---|---|---|
| **a. Sky back-light + crown occlusion** (do first) | Use the same thin-sheet transmission as grass (RESEARCH_02 §3.3): the back hemisphere's sky irradiance × τ × `(1 − |N·V|)` shaping. **Multiply by a crown sky-visibility term**: visibility = `heightK` × (1 − `inner`), raised to about 1.5. Outer and upper leaves glow, and the core goes dark. The canopy then reads as a *volume* with a bright rim against the sky, which is the Book of the Dead and Horizon look. Also feed the same visibility into `aoNode`, so the overcast IBL specular doesn't silver the inner leaves (the same r187 mechanism as the grass fix: `aoNode` occludes indirect specular, `PhysicalLightingModel.js:904-928`). | ≈ 0 | [Barré-Brisebois & Bouchard, GDC 2011](https://ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look); [Book of the Dead, occlusion probes for sky occlusion on foliage](https://unity.com/blog/industry/book-of-the-dead-photogrammetry-assets-trees-vfx); [GPU Gems 3 ch. 16 (Crysis vegetation)](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html) |
| **b. Cluster cards instead of more cards** (density) | Density comes from **leaf-cluster textures** (5–15 leaves per card) rather than more single-leaf cards. Doubling the cards doubles about 0.70 M alpha-tested triangles that get no early-Z: the worst kind of overdraw. Bake a 2–3-cluster atlas in Blender (the `tools/blender_assets.py` path) and point ez-tree's leaf texture at it. Same triangle count, about 3–5× the visual density. | ≈ 0 ms; texture memory | [Horizon Zero Dawn vegetation, GDC 2018 (Gilbert Sanders)](https://www.gdcvault.com/play/1025530) (foliage built for density within a 30 fps / 1080p PS4 budget); [GPU Gems 3 ch. 16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html) |
| **c. Anti-aliased leaf edges** | `alphaTest` gives hard, shimmering edges that make the crown look sparse and noisy in motion. **Alpha-to-coverage** turns alpha into MSAA coverage: soft edges, no sorting, no cost beyond the MSAA. Sharpen the alpha by mip level (`alpha × (1 + lod × 0.25)`, Golus) so leaves don't thin out at distance. Without MSAA, **hashed alpha** + TRAA gives the same result temporally. | MSAA 4× on the MRT scene pass costs bandwidth (est. 0.5–1.5 ms). Alpha-hash + TRAA is about 0.3–0.6 ms (est.), and TRAA also fixes grass and specular shimmer | [Golus, "Anti-aliased Alpha Test: The Esoteric Alpha to Coverage"](https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f); [Wyman & McGuire, Hashed Alpha Testing (NVIDIA 2017)](https://research.nvidia.com/sites/default/files/pubs/2017-02_Hashed-Alpha-Testing/Wyman2017Hashed.pdf); [lisyarus on mipmapping alpha-tested textures](https://lisyarus.github.io/blog/posts/exploring-ways-to-mipmap-alpha-tested-textures.html); r187 examples `webgpu_materials_alphahash`, `webgpu_postprocessing_traa` |
| d. GTAO | See G6. AO inside the crown is the other half of "volume". | (G6) | |

**Recommendation:** a now (free). b when the Blender pipeline is next touched. c depends on the anti-aliasing decision, and the TRAA route also helps G6 and the grass.

## G2. Volumetric fog and god rays under rain

**Today (`sky.js`):** exponential height fog with `fogNode = fog(color × flash, factor)`. There is no directional scattering and no shafts. `post.js` has screen-space rain veils.

| Technique | What it does | Cost | Refs / r187 |
|---|---|---|---|
| **a. Upgrade the analytic fog** (do first) | (1) **Sun phase**: multiply the fog colour by a Henyey–Greenstein lobe (`g ≈ 0.55`) toward the sun direction, and toward the flash in lightning. (2) **Rain fog**: raise the density with `weather.rain` mostly at mid-distance (20–60 m), and tint it toward the cloud-base colour. RDR2 forms a darker "rain fog" under rain clouds, driven by a rain map. (3) **Rolling mist**: a low-frequency `mx_noise_float` on the density, scrolled by the wind, stronger near the ground and over the stream. | ≈ 0.05 ms | [RDR2 atmosphere, SIGGRAPH 2019 (Fabian Bauer)](https://advances.realtimerendering.com/s2019/index.htm) ([recap](https://carlos-lopez-garces.github.io/blog/misc/2019-08-02-siggraph-2019)); r187 `exponentialHeightFogFactor` (`webgpu_fog_height`), `densityFogFactor` + blurred-scene scattering (`webgpu_custom_fog_scattering`) |
| **b. `VolumeNodeMaterial` box over the clearing** (shafts) | r187 `webgpu_volume_lighting` recipe: a `BoxGeometry` volume on its own layer; a raymarch with `steps = 12`, `offsetNode = bayer16(screenCoordinate)` dithering, and `depthNode` = scene depth for occlusion. It renders in a separate `pass()` at **0.25 resolution**, with `gaussianBlur` denoising, added to the scene colour. Lighting goes through the **normal light loop with shadows** (`VolumetricLightingModel` sets `shadowPositionWorld` per step; `src/nodes/functions/VolumetricLightingModel.js`), so the sun's shadow map carves shafts through canopy gaps. `scatteringNode({ positionRay })` returns the density, so put the fog noise and rain modulation there too. | 0.4–1.0 ms (est.: quarter resolution × 12 steps × shadow lookups) | [three.js example](https://threejs.org/examples/webgpu_volume_lighting.html); sources `src/materials/nodes/VolumeNodeMaterial.js`, `VolumetricLightingModel.js`. **To verify:** the example lights the volume with point and spot lights only. Directional-light support should follow from the generic light loop, but test it before committing. The scattering is isotropic: multiply the HG phase into `scatteringNode` yourself. |
| c. `GodraysNode` | A screen-space march against the directional shadow map (RESEARCH_01 §B.7b). Similar cost to b, but **no density field**, so no rolling mist or rain modulation. | 0.5–1.5 ms (est.) | `examples/jsm/tsl/display/GodraysNode.js` |
| d. Froxel volumetrics | Unified fog, shafts and rain veils in a frustum 3D grid (Frostbite, TLOU II). | 1.5–3 ms, high complexity | [Hillaire 2015](https://www.ea.com/frostbite/news/physically-based-unified-volumetric-rendering-in-frostbite); [Kovalovs, TLOU II](https://history.siggraph.org/learning/volumetric-effects-of-the-last-of-us-part-two-by-kovalovs) |

**Rain and shafts.** Under heavy overcast rain, real shafts are faint. Gate b by grade: full in "After rain", about 30% in Dusk, off in Overcast. Keep a (rain fog) on in all grades. This saves the 0.4–1.0 ms for most of the tour.

## G3. Wet surfaces and ground detail

**Today:** porosity-based `wetSurface`, puddles with ring normals, hex-tiled ground layers (36 fetches before ROADMAP 1.4), and pebbles (low-poly since quick-wins).

| Technique | What it does | Cost | Refs / r187 |
|---|---|---|---|
| **a. Raindrop ripples on *all* flat wet ground, streaks on slopes** | Today the rings live only in puddles. Lagarde's dynamic-rain approach applies an animated ripple normal on any surface with `normal.y > 0.8` once it is wet. Moss and litter get faint ripples, sand gets drop pits, and rock tops get rings in their micro-puddles. Slopes get downward-scrolling streak normals instead, blended by inclination. Ground in a downpour then *moves*. | ≈ 0.1 ms (reuses the ring function; 1 noise or texture tap) | Lagarde, "Water drop 2a: Dynamic rain and its effects" ([series index, 3DVF](https://3dvf.com/actualite-5676-sebastien-lagarde-simulation-pluie-en-jeu-video-html/); [fxguide, Part B](https://www.fxguide.com/?p=42356)); [the horizontal vs vertical blend in practice](https://lowysole.github.io/post/rain-shader) |
| **b. Near-field parallax on the ground layers** | Offset the UV with the existing height maps using r187 `parallaxUV(uv, scale)` (a single tap, no full occlusion march). Apply it only within about 10 m, fading out by distance, so it costs nothing far away. Leaf litter, sand ripples and moss gain relief at the low storyboard cameras (0.65–1.3 m). Full parallax occlusion mapping (8–16 taps × 4 layers × 3 hex taps) is not worth it on top of hex tiling. | 0.1–0.3 ms (est., near-field only) | r187 example [`webgpu_parallax_uv`](https://threejs.org/examples/webgpu_parallax_uv.html) |
| **c. Clutter scatter** (instanced twigs, pine needles, fallen leaves, small stones; ROADMAP 2.5) | Real geometry breaks up the texture plane, and its contact AO (with G6) grounds it. Use the **grass tile system** (tiles, bounds, density LOD) for the clutter: same code, a different mesh per tile. Place by the same masks (density higher near trunks and the log, none in the stream). | 0.1–0.2 ms with tiles (est.) | [Horizon Zero Dawn GPU procedural placement, GDC 2017 (van Muijden)](https://www.guerrilla-games.com/media/News/Files/GDC2017_VanMuijden_GPUBasedProceduralPlacementInHorizonZeroDawn.pdf); RESEARCH_02 §1 |
| d. Droplet beading on non-porous tops | Hashed micro-drops (the same cell trick as lens drops) in the normal and roughness of rock crowns and the log's top, only when wet. They catch glints in shot 05. | ≈ 0.05 ms | [Lagarde/fxguide wet surfaces, Part C](https://www.fxguide.com/?p=43362) |

## G4. Rain streaks and splashes

**Today (`rain.js`):**
- Streaks are billboards with a constant colour `vec3(0.55, 0.6, 0.68)`, boosted by the flash, at opacity 0.32.
- Splashes come from the top-down collision capture.
- There are screen-space veils in `post.js`.

| Technique | What it does | Cost | Refs |
|---|---|---|---|
| **a. Streaks lit by the sky** (do first) | A drop shows a wide, inverted view of its surroundings, which is mostly sky. Set the streak colour to the sky radiance (`atmosphere.skyHorizon`/`skyTop`, or one IBL sample along the view ray reflected upward) × 0.9, and keep the alpha. Against dark trunks they read bright; against the sky, nearly invisible. That is how rain looks in film (RESEARCH_01 ref 1). The grade and the flash then drive the rain colour automatically. | ≈ 0 | [Garg & Nayar, "Photorealistic Rendering of Rain Streaks", SIGGRAPH 2006](https://history.siggraph.org/?p=113590) |
| **b. Physical streak length** | The length is fall speed × shutter time: about 8–9 m/s × 1/60 s ≈ 14 cm, scaled by the projected camera speed. Today's length is fixed, so short streaks read as "snow-like dots" in slow frames. Add a few **large, close drops** (< 2 m from the camera) that are much wider and softer; they read as out of focus. | ≈ 0 | [Tatarchuk, ToyShop rain (SIGGRAPH 2006)](https://advances.realtimerendering.com/s2006/Tatarchuk-Rain.pdf); [Wang et al., "Real-time rendering of realistic rain" (MSR 2006)](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/RealTimeRain_MSTR.pdf) |
| **c. Material-aware splashes** | Splash size and shape depend on the surface: crowns on rock and wood, small pits on sand, rings on water, nothing in grass (blades bob instead). Store the surface type in a spare channel of the collision capture and branch on it in the splash material. | ≈ 0.05 ms | [fxguide, rain Part B §2A "Splashes" (Lagarde et al.)](https://www.fxguide.com/?p=42356); r187 example [`webgpu_compute_particles_rain`](https://threejs.org/examples/webgpu_compute_particles_rain.html) (compute rain + ripples, `instancedArray`, `billboarding`) |
| d. Canopy drips + lens drops | Already specified in RESEARCH_01 §B.8. They matter for shots 07 and 10 and the lightning reveal. | 0.2–0.4 ms | RESEARCH_01 |

## G5. Colour grading

**Today:**
- ACES Filmic with `toneMappingExposure 0.95` (`main.js:46-47`).
- The grade is hard-coded in `post.js`: 0.97 saturation, a (0.97, 1, 1.03) tint, vignette and grain.
- There are two exposure controls (GRADES.md issue #14).

| Technique | What it does | Cost | Refs / r187 |
|---|---|---|---|
| **a. One 3D LUT per preset** (do first) | Capture a frame plus a neutral 33³ identity LUT strip. The Designer grades in Resolve, Photoshop or Affinity and exports `.cube`. Load it with `LUTCubeLoader` and apply `lut3D(input, lutTexture3D, size, intensity)` at the end of the pipeline. Two LUTs blend by sampling both and `mix`ing with the timeline's `grade` weight (2 taps). This replaces the hard-coded saturation and tint, so the Designer owns the look without code changes. | ≈ 0.05 ms | r187 [`webgpu_postprocessing_3dlut`](https://threejs.org/examples/webgpu_postprocessing_3dlut.html), `examples/jsm/tsl/display/Lut3DNode.js`, `examples/jsm/loaders/LUTCubeLoader.js` |
| **b. Tone mapper: try AgX and Khronos PBR Neutral against ACES** | ACES Filmic pushes saturation and skews bright hues: overcast skies go cyan-white and greens lean toward yellow. **AgX** is deliberately less saturated and rolls off highlights gracefully, which suits a grey sky. **PBR Neutral** keeps albedo 1:1 up to its shoulder, so the Designer's ART_TARGETS albedos stay true, and the LUT adds the mood. Grade the LUT *after* choosing the tone mapper, because the LUT is tone-mapper specific. | 0 | [three.js forum: tone mapping overview](https://discourse.threejs.org/t/tone-mapping-overview/75204); [Khronos PBR Neutral announcement](https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733); [interactive tone-mapper comparison](https://modelviewer.dev/examples/tone-mapping). Note from the forum: AgX is less saturated by design, so a scene lit for ACES won't improve just by swapping; re-check the exposure. |
| c. Make the sky and IBL follow the grade | GRADES issue #13: the IBL is baked from constants, so a Dusk grade keeps bright overcast reflections. Re-bake the PMREM from the current `skyTop`/`skyHorizon` when the timeline crosses a grade key (not every frame). | One-off about 2–5 ms at a key, 0 otherwise (est.) | `PMREMGenerator.fromScene`/`fromEquirectangular` (already used in `sky.js`) |
| d. One exposure control | Drive `renderer.toneMappingExposure` only; remove `post.params.exposure`. | 0 | GRADES.md |

## G6. Grounding and ambient occlusion (proposed new gap)

This isn't on the Lead's list, but I believe it is the biggest single realism gap.
Nothing in the frame darkens contacts: trunk bases, under the log, rock-to-ground, inside the grass, the canopy underside. Overcast scenes are *all* ambient light, so the missing AO reads as a flat, "floating" world.

| Technique | What it does | Cost | Refs / r187 |
|---|---|---|---|
| **a. GTAO on the existing MRT** (recommended) | `post.js` already writes `normal` (packed view normal) and `depth` in the scene pass. Feed them to `ao(depth, normal, camera)` from `GTAONode.js` at `resolutionScale 0.5`, with `samples 8–12` and `radius 0.4–0.8 m`. **Multiply the lit colour by `mix(1, ao, 0.8)`.** In overcast nearly all light is ambient, so this approximates ambient-only AO well. Keep SSR on top of the AO'd colour. | 0.5–0.8 ms (est.) | Example [`webgpu_postprocessing_ao`](https://threejs.org/examples/webgpu_postprocessing_ao.html); `examples/jsm/tsl/display/GTAONode.js` |
| b. Physically correct variant (the example's way) | A depth + normal **prepass**, then `scenePass.contextNode = builtinAOContext(aoTexture)`, so the AO touches only ambient light. Correct under sun breaks, but **the prepass re-renders about 7 M triangles**. | 1.5–3 ms (est.) | Same example |
| c. Denoising | GTAO is noisy per frame. The example resolves it with **TRAA** (`traa()`); without TRAA, use `ssao()` (self-denoised, cheaper, softer) or blur the GTAO output. If the Lead adopts TRAA for leaves (G1c), GTAO comes for free. | +0.2–0.4 ms for TRAA (est.) | Example `webgpu_postprocessing_ao` (switchable GTAO/SSAO) |
| d. Contact shadows for sun breaks | A screen-space short-range shadow from the sun, for the "After rain" shots only. | 0.3 ms (est.) | Example [`webgpu_shadow_contact`](https://threejs.org/examples/webgpu_shadow_contact.html) |

## G7. Sky (candidate, lower priority)

From the clearing the sky shows in patches through the canopy, and in shots 01, 08 and 11. Today it is a 2-octave fractal cloud field (storyboard issue #9: flat and too bright at the horizon).
The cheapest fix is in the grade (G5c) and in **darker, lower cloud bases with more contrast** in the existing `backgroundNode` (≈ 0 ms).
A raymarched cloud volume (r187 `webgpu_volume_cloud`, `RaymarchingBox` + 3D noise) is too costly for the payoff while the canopy hides most of the sky. Revisit only for shot 01 and shot 11's crane above the canopy.

---

## Open items and follow-ups
- **Reconciled** with GAP_REVIEW (PR #14) on 2026-12-18. The link to `../storyboard/GAP_REVIEW.md` resolves once PR #14 merges.
- **Directional light in `VolumeNodeMaterial`** (G2b) needs a 15-minute spike before it is adopted.
- **AA decision (MSAA vs TRAA)** affects G1c and G6c. TRAA wins if it is adopted for both.
- Not reachable from this sandbox: `seblagarde.wordpress.com` and `discourse.threejs.org` (cited from search results).
