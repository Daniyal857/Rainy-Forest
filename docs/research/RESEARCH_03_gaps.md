# Research round 03: best quality-per-ms techniques for the top gaps

Researcher · 2026-12-18 · based on `main` at `f3a0b80` (grass rework merged), three **0.187.0**.
Companion to the Designer's GAP_REVIEW. This document is the *how*; the gap ranking is the Designer's.
Earlier rounds: [RESEARCH_01](RESEARCH_01.md) (broad survey), [RESEARCH_02_grass](RESEARCH_02_grass.md) (grass, now shipped).

**Method.**
- For each gap I list 2–4 techniques, ordered by **quality per millisecond**. Each has links, an estimated cost, and the r187 entry point.
- **r187 claims** were checked in `node_modules/three` or in the r187 example sources on GitHub (`examples/<name>.html` at tag `r187`).
- **"est." costs** are my estimates for a mid-range GPU at 1080p, not measurements. Confirm them with the timing overlay (ROADMAP 1.1).
- **Gap list.** These are the Lead's five likely gaps, plus two candidates I'd add: **G6, grounding / ambient occlusion**, and **G7, sky**. I messaged the Designer to align, but their GAP_REVIEW hadn't reached me when I wrote this. If their ranking differs, the per-gap sections still stand; only the table order changes.

---

## Summary: what to build first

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
- **Re-rank against the Designer's GAP_REVIEW** once it arrives. The techniques above are independent of the order.
- **Directional light in `VolumeNodeMaterial`** (G2b) needs a 15-minute spike before it is adopted.
- **AA decision (MSAA vs TRAA)** affects G1c and G6c. TRAA wins if it is adopted for both.
- Not reachable from this sandbox: `seblagarde.wordpress.com` and `discourse.threejs.org` (cited from search results).
