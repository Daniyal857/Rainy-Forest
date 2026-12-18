# Research round 01: inspiration and techniques

Researcher · 2026-12-18 · based on `main` at `fbf5a8c` (three r187).
Read with: [`ROADMAP.md`](../../ROADMAP.md), [`STORYBOARD.md`](../storyboard/STORYBOARD.md),
[`ART_TARGETS.md`](../storyboard/ART_TARGETS.md), [`PERF.md`](../PERF.md), [`QA_REPORT.md`](../QA_REPORT.md).

**How to read this.** Track A is for the **Designer**: references, look pillars and
signature moments. Track B is for the **Lead**: one section per roadmap problem,
with 1–3 proven approaches, their cost, and how each maps to three r187 / TSL.
The ranked **Top 5** is at the end.

**Source notes.**
- Images are described in words only. Nothing was downloaded or committed.
- Every link was found with web search. Links marked † could not be opened from this
  sandbox: `seblagarde.wordpress.com` and `discourse.threejs.org` are outside the
  network allowlist. For those, the summary comes from search snippets and secondary
  write-ups, so check the details before relying on them.
- **Cost figures marked "est."** are my estimates for a mid-range GPU at 1080p, not
  measurements. Confirm them with the timing overlay (ROADMAP 1.1).
- I checked the three.js examples and addons below against the **r187 tag** of
  `mrdoob/three.js` (`examples/files.json` and the example sources).

---

## Track A: visual and mood inspiration (for the Designer)

### A.1 References

| # | Reference | What to steal | Serves |
|---|-----------|---------------|--------|
| 1 | **Rashomon** (Kurosawa, 1950; cinematographer Kazuo Miyagawa). The crew mixed **black ink into the rain** because clear water didn't register against the grey sky. [Mental Floss](https://www.mentalfloss.com/article/85306/11-classic-facts-about-rashomon), [Wikipedia](https://en.wikipedia.org/wiki/Rashomon) | **Rain is only visible through contrast.** Stage the rain against dark trunks and the dark canopy underside, and let veils carry it against the sky. A raindrop refracts a wide, mostly-sky view, so it reads *bright* against dark trunks and vanishes against bright sky. | Storyboard issue #10 (invisible drops), shots 07 and 08 |
| 2 | **Solaris** (Tarkovsky, 1972), the opening. Water weeds sway in a clear stream; a leaf drifts past; later a teacup fills in a sudden shower, and the rain stops as abruptly as it started. [Open Culture shot-by-shot](https://www.openculture.com/2020/06/andrei-tarkovskys-solaris-shot-by-shot-a-22-minute-breakdown-of-the-directors-filmmaking.html) | **Patience and small motion.** Long, low holds on flowing water and things carried by it. The flow shows up through what it carries, not only through the surface normals. | Shot 03 (stream bed), 2.3, signature moment 3 |
| 3 | **The Garden of Words** (Shinkai, 2013). CG rain over near-photoreal painted backgrounds of a pond, with hand-drawn and replicated ripples. [Wikipedia](https://en.wikipedia.org/wiki/The_Garden_of_Words), [Japan Media Arts](https://j-mediaarts.jp/en/award/single/the-garden-of-words) | **Saturated wet greens next to dark, mirror-like water.** Dense, overlapping ripple rings. Hazy light that is warm through the leaves and cool in the water. | Shots 04 and 10, "After rain" grade (5.5) |
| 4 | **Kilian Schönberger, "Cloud Forest"** (Bohemian Forest, mostly monochrome). [Colossal](https://www.thisiscolossal.com/2013/12/cloud-forest-kilian-schonberger/), [Smithsonian](https://www.smithsonianmag.com/arts-culture/kilian-schonbergers-stunning-landscapes-180950005/) | **Depth told in 3–4 value planes.** Black trunks in the foreground, mid-grey trunks behind, pale ghosts behind those, then white. No ground is visible in the distance. | Shot 01, 5.1, storyboard issue #5 (bald rim) |
| 5 | **Schönberger, Madeira Laurisilva** (fog and light in mossy laurel forest). [121clicks](https://121clicks.com/inspirations/from-fog-into-light-forestscapes-kilian-schonberger) | **Moss-wrapped, twisted trunks with soft back-light through fog.** Moss is *matte*: the shine is on the bark and the leaves, not on the moss. | Shots 05 and 07, the wet-moss fix (issue #6) |
| 6 | **Ghost of Tsushima: Procedural Grass** (GDC 2021, Eric Wohllaib). [GDC Vault](https://gdcvault.com/play/1027214/), [GodotGrass reimplementation](https://github.com/2Retr0/GodotGrass) | **Grass in clumps, with colour patches and visible gust waves**: a lighter tone rolls across the field as blades bend and show their undersides. | Shot 06, 3.1, 3.5 |
| 7 | **Ghost of Tsushima: "Blowing from the West"** (GDC 2021, Bill Rockenbeck: wind simulation that favours volume over accuracy). [GDC Vault](https://gdcvault.com/play/1027350/Blowing-from-the-West-Simulating) | **One wind field drives grass, trees, leaves and particles, so a gust reads as a single event** crossing the scene. | Shot 06, 3.5 |
| 8 | **Alan Wake 2** (Remedy, Northlight; a Pacific Northwest rain forest). [Remedy: How Northlight makes Alan Wake 2 shine](https://remedygames.com/article/how-northlight-makes-alan-wake-2-shine), [Remedy GDC 2024 talks](https://www.remedygames.com/article/explore-remedys-gdc2024-talks-on-creating-alan-wake-2) | **Layers upon layers of foliage. Fog, particles and water blend as one medium. Rain is masked under cover.** The darkness *under* the canopy is what sells the rain outside it. | Shots 01, 02, 07 (dry patch), 5.3 |
| 9 | **Red Dead Redemption 2: atmosphere** (SIGGRAPH 2019 Advances, Fabian Bauer). Rain fog forms under rain clouds, and lightning lights the clouds from inside. [Course page](https://advances.realtimerendering.com/s2019/index.htm), [attendee recap](https://carlos-lopez-garces.github.io/blog/misc/2019-08-02-siggraph-2019) | **Storm light lives in the clouds.** A strike first lights the cloud bases from inside, then a cold flash falls on wet ground. A darker band of rain fog hangs under the storm. | Shots 08 and 09, 5.2 |
| 10 | **Unity "Book of the Dead"** (2018, a photogrammetry conifer forest). [Unity blog: assets, trees, VFX](https://unity.com/blog/industry/book-of-the-dead-photogrammetry-assets-trees-vfx), [Unity blog: wind and optimisation](https://unity.com/blog/industry/book-of-the-dead-quixel-wind-scene-building-and-content-optimization-tricks) | **Sky occlusion on foliage**: the inner crown is dark and the outer leaves are lit. Dense forest-floor clutter, and wind on everything "so it feels alive". | Shots 02 and 05, 3.3, 3.5 |
| 11 | **ATI "ToyShop"** (Tatarchuk et al., 2005–06; a rainy night street). [SIGGRAPH 2006 slides](https://advances.realtimerendering.com/s2006/Tatarchuk-Rain.pdf), [course chapter](https://advances.realtimerendering.com/s2006/Chapter3-Artist-Directable_Real-Time_Rain_Rendering_in_City_Environments.pdf) | **Every rain cue in one scene**: splashes, drips, ripple simulation in puddles, droplets running down glass, and **vertically stretched reflections of bright lights** on wet ground. | Shot 04, 5.3, 5.4 |
| 12 | **"Heartfelt"** (Shadertoy, Martijn Steinrucken/BigWings, 2017) and **Codrops "Rain & Water Effect Experiments"** (Lucas Bebber, 2015). [Shadertoy ltffzl](https://www.shadertoy.com/view/ltffzl), [Codrops](https://tympanus.net/codrops/2015/11/04/rain-water-effect-experiments/) | **Drops on glass show an inverted, sharp image of the scene over a blurred background.** Drops merge and run in trails, and clear the fogged glass where they pass. | 5.4 (cinematic lens), signature moment 1 |
| 13 | **"False Earth"** (Codrops, April 2026; three.js + WebGPU, grass driven by compute and indirect draws). [Codrops](https://tympanus.net/codrops/2026/04/21/false-earth-from-webgl-limits-to-a-webgpu-driven-world/) | **Proof that this stack can run millions of interactive blades in the browser**, and the look of a wind-combed field at golden hour. | 1.2, 3.1, shot 06 |
| 14 | **Blackwater / tannin streams.** NASA Earth Observatory, "Stained Winyah Bay": coloured dissolved organic matter absorbs blue, so the water is clear but tea-coloured. [NASA](https://earthobservatory.nasa.gov/images/147517/stained-winyah-bay), [WorldAtlas](https://www.worldatlas.com/bodies-of-water/why-southern-rivers-run-the-color-of-tea.html) | **Shallow water is clear amber over the bed; deep water is near-black, which makes it a mirror.** The colour comes from absorption, not murk. | 2.3, 2.2, shots 03 and 09 |
| 15 | **three.js r187 examples: `webgpu_volume_lighting`, `webgpu_postprocessing_godrays`, `webgpu_fog_height`.** [volume lighting](https://threejs.org/examples/webgpu_volume_lighting.html), [godrays](https://threejs.org/examples/webgpu_postprocessing_godrays.html), [height fog](https://threejs.org/examples/webgpu_fog_height.html) | **The ceiling of what our renderer does out of the box**: raymarched shafts through occluders, and soft height fog. Use these to set expectations for the "sun breaks" shots. | 5.1, shots 09 and 10 |
| 16 | **My Neighbor Totoro: the bus-stop scene** (Miyazaki, 1988). Silence, then fat drips from the trees land on the umbrella one by one. [Wikipedia](https://en.wikipedia.org/wiki/My_Neighbor_Totoro) | **Sound design by sparseness.** After the rain stops, single heavy canopy drips (with a pause before each) carry the scene. That is the audio for shot 10. | Shot 10 audio, 5.3 (canopy drips) |

### A.2 Look pillars

1. **Rain is lit by contrast.** Streaks read bright against dark trunks and the dark underside of the canopy. Against the sky, rain is carried only by veils. Compose rain shots with a dark backdrop (refs 1, 11).
2. **Depth comes in fog planes.** Use 3–4 clear value steps from foreground to background. Trunks fade to pale silhouettes, and no bare ground shows past the mid-ground (refs 4, 5, 8).
3. **Dark water, bright sky.** Water reads as a mirror because what lies under it is dark (tannin, silt) and the sky above is bright. Shallow edges are clear amber, the deep middle is black glass (refs 3, 14).
4. **Wet means a highlight line, not a coat of gloss.** Specular sits on the crests: leaf tops, blade midlines, rock crowns, bark ridges. Moss stays matte, and porous ground darkens before it shines (ref 5; Track B.5).
5. **You can watch the wind travel.** A gust is one event. A lighter wave rolls across the grass as blades show their undersides, and the trees respond a beat later (refs 6, 7, 10).
6. **Backlit green glow.** Looking toward the bright sky, leaves, grass and ferns glow yellow-green from transmitted light, not black (refs 3, 10). This answers storyboard issues #3 and #12.
7. **Nothing is ever still.** Drips, rings, flutter, and leaves carried by the stream. Even the "calm" shot 10 has a pulse of single drips (refs 2, 16).
8. **Storm light lives in the clouds.** Lightning lights the cloud bases first, then the wet world flashes cold. After the rain, the sun comes back warm and low, through gaps in the canopy (refs 9, 15).

### A.3 Three signature moments

1. **"Lightning reveal" (shot 08, expands it).** Hold the frame *underexposed*, so the forest is almost black and only the rain veils and the puddle glints read. The strike lights the cloud bases from inside for 2 frames. Then the whole forest snaps into silhouette, and every puddle and the stream flash as white sheets (the cold sky reflected in the water). The image is held for about 150 ms and decays, with thunder after a delay set by the distance. Optional: drops on the lens catch the flash (5.4).
   *Needs:* exposure keys in the timeline, a flash that drives the sky, IBL and the SSR fallback (B.4), and lens drops (B.8). Most of this is timeline work over existing systems.
2. **"Through the mirror" (a shot 10 → 11 transition).** The camera sinks toward the hero puddle until the reflected canopy and sky fill the frame. One drop falls, and its rings ripple the inverted trees. Match-cut on the ripple to the crane rising **above** the real canopy (shot 11), so the reflection "becomes" the world.
   *Needs:* a planar reflector on the hero puddle only (B.4 option b), then a 0.4 s dissolve on the ring peak.
3. **"The leaf on the stream" (shot 03, or a new 6 s shot before 09).** A Solaris homage. A low camera tracks **one floating leaf** carried downstream. It slows in an eddy behind the hero rock, spins in the foam line, then speeds up through the narrows. It tells the viewer the stream really flows.
   *Needs:* the stream flow field (B.3). On the CPU, sample the *same* analytic flow that drives the water normals to move the leaf and the camera target, so the two stay in sync.

*Runner-up:* **"Mist breathes off the stream."** In the "After rain" shots, low noisy fog (0.3–0.8 m high) drifts downstream over the water and is lit by the first sun shafts (B.7, options a and b).

---

## Track B: technique research (for the Lead)

### B.1 Grass that doesn't look stiff (3.1)

The blade (`src/grass.js`) is now 5 segments with a `t²` bend, one blade per instance,
clump density from simplex noise, and a random facing.
What makes good grass look alive is mostly **structure** (clumps), **curvature**
and **view-dependent width**, not more triangles.

| Approach | What it is | Cost | three.js / TSL mapping |
|---|---|---|---|
| **a. Clumps from Voronoi cells** (Ghost of Tsushima: [GDC](https://gdcvault.com/play/1027214/); [GodotGrass](https://github.com/2Retr0/GodotGrass); [Unity Grass, Cain Rademan](https://cainrademan.github.io/Unity-Grass/)) | Each blade finds its nearest clump centre (a cellular cell). The clump gives a shared height, a colour seed, and a facing: blades lean *away* from the centre (fan out) or toward a shared direction. | ≈ 0 at runtime if done on the CPU at placement. | Placement is already on the CPU in `createGrass`. Compute the cell id and centre there and pack the clump id, lean direction and colour into `aPar`. A GPU version can use TSL `mx_worley_noise_*`. This fits ART_TARGETS §1 (5–15 blades per clump, fan 10–35°). |
| **b. A Bézier blade** (cubic or quadratic: base, mid control, tip; [Unity Grass](https://cainrademan.github.io/Unity-Grass/)) | The position along the blade is `B(t)` and the normal comes from `B'(t)`. Wind moves the **control points** (the tip moves most, the mid control less), so the blade curls instead of shearing. Per-blade stiffness scales the mid-control offset. The tip droop comes out naturally. | ALU only. Going from 5 to 7 segments (12 → 16 tris) adds about 30% vertex work, which is fine *after* culling (B.2). | Replace `disp`/`droop` in `bladeDisplacement` with a TSL `Fn` that evaluates `B(t)` and `B'(t)`. The normal for lighting is `cross(B'(t), side)`, which fixes the flat, grey look of edge-on blades. |
| **c. View-space thickening** (the Tsushima trick, reproduced in [GodotGrass](https://github.com/2Retr0/GodotGrass)) | When a blade is edge-on to the camera, push its vertices sideways in **view space** by about `(1 − |dot(facing, viewDir)|) × width`. Blades never collapse into 1-pixel sticks. | ≈ 0 | In `positionNode`, after computing the world position: `viewDir = normalize(cameraPosition − base)`, then offset along `cross(viewDir, up)`. This is the direct fix for storyboard issue #3 ("dark grey-blue sticks"). |

**Shading companion** (needed for the same issue): a back-lit transmission term toward the
*sky*, not only the sun, plus specular masked by facing (see B.9 and ART_TARGETS §1).
**Recommendation:** do a + c + the shading first. They are the cheapest and fix the "stick" read. Add b next.

### B.2 GPU culling and LOD for instanced grass (1.2)

Today it is one `InstancedMesh` with `frustumCulled = false`. All 240 k blades (2.16 M tris
on "high") are drawn even when they are behind the camera (PERF.md).

| Approach | What it is | Cost / gain | three.js mapping |
|---|---|---|---|
| **a. Tiled chunks with real bounds (do this first)** | Split the 62 m disc into tiles of about 8 × 8 m. Each tile is its own `InstancedMesh` (or one `BatchedMesh`) with a correct bounding box, so the built-in frustum culling works. **Sort the instances in each tile by a random key**, so lowering `geometry.instanceCount` for far tiles thins the grass uniformly (density LOD for free). | With FOV 50 at the default camera, roughly 60–75% of the tiles are off-screen (est.). It also adds about 60 draw calls, which is fine at 327 today. **Works on WebGL too.** | Pure JS. Set each tile's `instanceCount` per frame from its distance; the existing `keep` fade hides the transitions. Set `boundingBox`/`boundingSphere` manually to include the blade height and wind sway. Don't leave the default unit bounds: they make three.js cull the whole set when you look away ([pitfall write-up](https://app.cinevva.com/blog/2026-05-04-open-world-browser-part-19-imposters)). |
| **b. Compute cull and compaction plus an indirect draw (WebGPU)** ([False Earth](https://tympanus.net/codrops/2026/04/21/false-earth-from-webgl-limits-to-a-webgpu-driven-world/); [three.js grass plugin thread †](https://discourse.threejs.org/t/migrating-my-grass-system-to-webgpu-and-making-a-robust-grass-plugin/92893)) | A compute pass tests each blade against the frustum and a distance and LOD budget. Visible blades are written to a compacted index buffer with `atomicAdd`, and the count goes into the indirect draw arguments. The vertex shader reads `visible[instanceIndex]`. The False Earth recap reports about 20% of the instances surviving at a 75° FOV (secondary source, unverified). | One extra dispatch over 240 k items, ≈ 0.05–0.1 ms (est.). The vertex work drops roughly 4–5×. **WebGPU only**, so keep approach a as the WebGL path. | r187 has [`webgpu_struct_drawindirect`](https://threejs.org/examples/webgpu_struct_drawindirect.html): use `IndirectStorageBufferAttribute` + `geometry.setIndirect()`, `atomicStore`/`atomicAdd` in a TSL `Fn().compute()`, and `instancedArray` for the blade data. The compute-shader gotcha: use `.toVar()` + `.assign()` inside `If()`, not JS reassignment. |
| **c. Geometric LOD bands** (the "near blades / mid reduced / far cards" pattern; [AMD GPUOpen mesh-shader grass](https://gpuopen.com/learn/mesh_shaders/mesh_shaders-procedural_grass_rendering/)) | Near (< 12 m): 7 segments. Mid (12–30 m): 3 segments, and the blades get wider. Far (> 30 m): no blades; a grass-tinted terrain layer with a little noise takes over. | Cuts about 50% of the remaining vertex work (est.). | Two or three `InstancedMesh`es sharing one material, each with different blade geometry. The tile LOD from a or b decides which band a tile uses. |

### B.3 Stream water: flow, foam, tannin (2.3)

| Approach | What it is | Cost | TSL mapping |
|---|---|---|---|
| **a. Flow-mapped normals** (Alex Vlachos, "Water Flow in Portal 2", SIGGRAPH 2010: [slides](https://www.advances.realtimerendering.com/s2010/Vlachos-Waterflow(SIGGRAPH%202010%20Advanced%20RealTime%20Rendering%20Course).pdf); authoring: [Bronwen Grimes, GDC 2011](https://www.hlportal.de/files/GDC2011_BronwenGrimes_NonstandardTextures.pdf)) | Two samples of the normal map, each advected along the flow vector with phases half a cycle apart. A triangle-wave weight crossfades them, and a per-pixel noise offset on the phase hides the pulsing. Portal 2 also advected a *colour* map for drifting debris. | 4 normal taps + 1 noise tap ≈ 0.1–0.2 ms on a ribbon mesh (est.). | **The flow vector can be analytic, with no texture to paint.** Direction = the tangent of `streamX(z)`, i.e. `normalize(streamX'(z), −1)` (downstream is −z). Speed = a peak at the centreline (`1 − (streamDist / halfWidth)²`) scaled by the inverse of the local width (faster in narrows). Rocks are modelled as potential flow around a cylinder (deflect tangentially within 1.5 r; slow wake behind). Bake it once to a 256² RG texture if the ALU cost matters. **Reference code:** r187 `Water2Mesh` (`webgpu_water`) has the two-phase flow logic, but it also renders a reflector **and** a refractor (two extra scene renders), so copy its flow math into our own material instead of using the mesh. |
| **b. Foam where water meets rocks and the bank** (depth-fade or SDF foam; [UE distance-field foam thread](https://forums.unrealengine.com/t/distance-field-based-foam-for-water-shader/133034), [UE river shader thread](https://forums.unrealengine.com/t/wip-river-shader/42444), [Alexander Ameye's water notes](https://alexanderameye.github.io/notes/stylized-water-shader)) | Foam mask = proximity to the rock edge (SDF) and to the shoreline (water depth → 0), broken up by flow-advected noise and **stretched downstream** into a wake. The foam also roughens the surface and lifts the albedo. | 1–2 extra taps ≈ 0.05 ms (est.). | **No depth-buffer read is needed:** `heightAt` is analytic, so water depth = `waterLevel − terrainHeight` is known in the shader (it is already computed for puddles). The rock SDF is a few analytic circles from the props list. Put the foam in the same `Fn` as the flow so it uses the same phases. |
| **c. Tannin absorption (Beer–Lambert)** ([NASA Earth Observatory](https://earthobservatory.nasa.gov/images/147517/stained-winyah-bay), [USGS water colour](https://webarchive.library.unt.edu/web/20130216102408/http:/ga.water.usgs.gov/edu/color.html)) | The bed seen through the water is multiplied by `T = exp(−σ · d · 2)`, where `d` is the depth and the ×2 is the path in and back out. Use a wavelength-dependent `σ` with **blue absorbed most**. Starting point to tune: `σ ≈ (0.6, 1.4, 3.0) m⁻¹`. At 5 cm the water is clear amber; at 40 cm it is dark tea. In-scatter adds `(1 − T) × deepColor`, with a deep colour of about linear `(0.02, 0.012, 0.005)`. | ≈ 0 (ALU) | `mix(deepColor, bedColor, T)` on the refracted bed sample. **The same function serves the puddles (2.2):** dark deep water is what makes ART_TARGETS §0.1's "mirror" read work. Refraction: offset the bed lookup by `rippleNormal.xz × depth × 0.3`. |

**Recommendation:** a ribbon mesh along `streamX` (a few hundred tris) using a + b + c,
with the normal and the metalness/roughness fed to the existing SSR MRT like the puddles.
This is the cheapest high-impact water. Mind QA H1: assign `mrtNode` only inside the post pass.

### B.4 Puddle reflections: SSR vs planar vs probes (2.1, 2.2)

**Why the trunks are missing now.** From the storyboard cameras (eye height 0.65–1.15 m,
looking *down* at the puddle), a mirror ray reflects *upward*, toward the trunks and
crowns above the top of the frame. Screen-space rays leave the screen and miss, so you
get only sky/IBL or nothing. That is the textbook failure of SSR alone, and it
matches ART_TARGETS §0.1.

| Approach | What it is | Cost | Fit |
|---|---|---|---|
| **a. SSR + probe fallback (the industry default)** ([McGuire, GDC 2017: "screen-space ray cast + environment probes"](https://developer.download.nvidia.com/assets/gameworks/downloads/regular/GDC17/McGuire2017LightField-GDCSlides.pdf); Lagarde & Zanuttini, "Local image-based lighting with parallax-corrected cubemaps", SIGGRAPH 2012 [blog †](https://seblagarde.wordpress.com/2012/09/29/image-based-lighting-approaches-and-parallax-corrected-cubemap/); [c0de517e on parallax-corrected cubemaps](https://c0de517e.blogspot.com/2015/03/being-more-wrong-parallax-corrected.html); [Blender EEVEE: SSR first, cubemap on a miss](https://docs.blender.org/manual/en/2.82/render/eevee/light_probes/reflection_cubemaps.html)) | Keep SSR. Where a ray misses or exits the screen (SSR alpha/confidence ≈ 0), blend to a **local cubemap captured inside the clearing** about 1 m above the bed. That cubemap contains the trunks and the crown undersides. Parallax-correct it with a sphere or box proxy about 15 m across. | Runtime: one cube sample per puddle pixel, ≈ 0. Capture: 6 renders + PMREM, done **once** and again on a grade change, not per frame. | **Best value.** It fixes "no trunks in the puddles" at every camera. Use `CubeCamera` + `PMREMGenerator` (r187 examples: `webgpu_lightprobe_cubecamera`). **Caveat (QA H1/M1):** the cube camera renders without post MRT, so the `mrtNode` fix must land first. Blend in `post.js` with `mix(probe, ssrColor, ssrAlpha)` instead of adding them. |
| **b. Planar reflector** (r187 TSL `reflector()`: [`webgpu_reflection`](https://threejs.org/examples/webgpu_reflection.html), [`webgpu_reflection_roughness`](https://threejs.org/examples/webgpu_reflection_roughness.html), `webgpu_reflection_blurred`) | Renders the scene again from a camera mirrored across *one* plane. Exact, including off-screen content, so it is a perfect mirror for the "puddle mirror" look. | A whole extra scene render. At 0.5 resolution, skipping grass and rain via layers, about 25–40% of a frame (est.). One plane height only. | **Tour-only, hero puddle only.** Enable it for shots 04 and 10 and for signature moment 2, at the hero puddle's water height. The other puddles stay on approach a. ART_TARGETS' "trunks legible as vertical strokes" in shot 10 is easiest this way. |
| **c. Probes only** | Skip SSR on puddles and use the parallax-corrected probe alone. | Cheapest. | It looks right only for distant content. Rain rings and close objects (rocks, ferns at the edge) won't reflect. Use it as the "low" preset path (it also frees the SSR cost, 1.5). |

**Also in r187:** [`webgpu_postprocessing_ssr_denoise`](https://threejs.org/examples/webgpu_postprocessing_ssr_denoise.html)
(`temporalReproject` + `recurrentDenoise` + `sharpen`). That is exactly the
"0.4 resolution with a temporal accumulator" of ROADMAP 1.5, ready to copy.

**Edge and depth (2.1/2.2):** follow the Uncharted 4 puddle zones (Brinck et al., "The Technical Art of Uncharted 4", SIGGRAPH 2016: [slides](https://www.advances.realtimerendering.com/other/2016/naughty_dog/NaughtyDog_TechArt_Final.pdf)).
The **core** is flat (normal flattened toward up, mirror). The **saturated ring** has darkened albedo but keeps its normals and is not a mirror. Outside that is damp ground.
The meniscus line is the boundary between the core and the saturated ring: use `fwidth` on the puddle mask to keep it about 1–2 px wide and anti-aliased.

### B.5 Wet surfaces: porosity darkening and puddle build-up

`weather.js → wetSurface` already follows Lagarde's model: porous darkening plus a film that lowers roughness.
The proven *next* steps:

1. **Two-stage wetting by porosity** (Lagarde, "Water drop 3b: Physically based wet surfaces" [†](https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/); Jensen, Legakis & Dorsey, "Rendering of Wet Materials", EGWR 1999 [PDF](https://groups.csail.mit.edu/graphics/pubs/wet_materials_egwr99.pdf); the darkening comes from total internal reflection in the water-filled pores). A porous surface **soaks first**: it darkens with no film. The film appears only once the pores are saturated. A non-porous surface (rock face, leaf) gets the film straight away.
   *TSL:* `soak = saturate(w / max(porosity, ε))` drives the darkening, and `film = saturate((w − porosity·0.6) / 0.4)` drives the roughness. Add a per-material `filmCap` (moss 0.4, per storyboard issue #6). Cost ≈ 0.
2. **Exposure from the existing rain collision map** (the same idea as Alan Wake 2's tiled world-height buffer for rain occlusion; [Remedy](https://remedygames.com/article/how-northlight-makes-alan-wake-2-shine)). `rain.js` already renders a top-down height capture. Sample it in `wetSurface`: if `collisionHeight > surfaceY + 0.5`, the point is under canopy, so lower `exposure`. That gives the **dry patch under the oak** in shot 07 for one texture tap. Blur it (or use a mip) so the edge is soft. Canopy drips (B.8) then re-wet a few spots.
3. **Puddle build-up with hysteresis (2.4).** Keep a CPU-side `waterLevel` that integrates `rain − evaporation`, fills fast and drains slowly. Compare it with the existing per-vertex `puddle` attribute plus the height texel, as now. The 3-zone layout from B.4 follows automatically from `waterLevel − height`.
4. **Streaks on steep surfaces.** On rocks and bark where `normal.y < 0.5`, scroll world-space vertical noise downward (`positionWorld.y + time × speed`) to modulate the film. Water runs off rather than sheeting evenly. (ToyShop and the TLOU II wet vehicles use this idea: [Trevelyan portfolio](https://trevelyan.artstation.com/projects/rAAKvG).)

### B.6 Tree LOD and impostors (1.3)

| Approach | What it is | Cost | three.js mapping |
|---|---|---|---|
| **a. Octahedral impostors** (Ryan Brucks' Fortnite / UE approach; three.js lib **agargaro/octahedral-impostor** with a demo of 200 k trees on a 3 km terrain [†](https://discourse.threejs.org/t/a-forest-of-octahedral-impostors/85735); [Godot port for the algorithm](https://github.com/SIsilicon/Godot-Octahedral-Impostors)) | Bake each tree from N×N directions on an octahedron into an atlas of albedo + normal + depth. At runtime a single quad picks and blends the 3 nearest views and relights them with the normal map. | Bake: once per species/seed at load (or offline in `npm run assets`, 4.4). Runtime: 1 quad per tree with 3 taps × 2–3 maps. Overdraw is the main cost. | `InstancedMesh` of quads. Check the library's API and licence before adopting. **The bigger win is the far ring:** add 300–600 impostor trees between 45 and 90 m to fill storyboard issue #5 (the bald rim) for less than the cost of 10 real trees. |
| **b. Cross or cylindrical billboards** (8 side views, no top view) | Simpler bake with more popping. Fine for trees that are always seen side-on, **past fog density ≈ 0.6**. | Cheapest. | Good enough for the far ring if a is late. Pair it with fog (pillar 2). |
| **c. Merge the near trees** | `BatchedMesh` for bark (120 draws → 1–2) and for leaves, plus a shadow-only low-poly proxy. Use `THREE.LOD` (or a per-instance distance test) to hand off to a or b at about 40 m. | Removes about 230 draw calls including shadows (PERF.md). | Leaves stay alpha-tested. Turn on `alphaToCoverage` on the MSAA path to avoid shimmering at LOD distance. |

### B.7 Volumetric-looking fog and light shafts on a budget (5.1)

| Approach | What it is | Cost | TSL mapping |
|---|---|---|---|
| **a. Analytic height fog + sun phase + animated density** | The exponential height fog stays (`sky.js`). Add (1) an in-scatter lobe toward the sun with Henyey–Greenstein, `g ≈ 0.6` (fog glows when you look toward the sun, or toward the flash), and (2) a low-frequency 3D noise on the density, scrolled by the wind, for "rolling mist". | ≈ 0.05 ms (est.) | r187 ships `exponentialHeightFogFactor(density, height)` ([`webgpu_fog_height`](https://threejs.org/examples/webgpu_fog_height.html)) and `webgpu_custom_fog_scattering`. Keep `scene.fogNode = fog(color, factor)` and modulate the colour by the phase term. |
| **b. Screen-space god rays from the shadow map** (r187 `GodraysNode`, ported from **three-good-godrays**; [`webgpu_postprocessing_godrays`](https://threejs.org/examples/webgpu_postprocessing_godrays.html)) | Raymarches each pixel's view ray against the **directional light's shadow map** (24–120 steps), then a `bilateralBlur` and a composite with `depthAwareBlend`. It supports point and directional lights only, and needs a full shadow setup. **We already have the sun shadow map.** | ≈ 0.5–1.5 ms at half resolution and 32–48 steps (est.). Gate it by grade: on for "After rain" and Dusk, off in heavy rain. | `godrays(scenePassDepth, camera, sunLight)` in `post.js`. Shafts appear through real canopy gaps, so the Designer can place them via the tree layout. |
| **c. Froxel volumetrics** (Hillaire, "Physically Based and Unified Volumetric Rendering in Frostbite", SIGGRAPH 2015 [EA](https://www.ea.com/frostbite/news/physically-based-unified-volumetric-rendering-in-frostbite); Kovalovs, "Volumetric Effects of The Last of Us Part II", SIGGRAPH 2020 [archive](https://history.siggraph.org/learning/volumetric-effects-of-the-last-of-us-part-two-by-kovalovs); [three.js `webgpu_volume_lighting`](https://threejs.org/examples/webgpu_volume_lighting.html)) | A camera-frustum 3D grid (for example 160×90×64) filled in compute with density and shadowed in-scatter, then integrated front to back. Fog, rain veils and shafts all live in one medium (as in RDR2 and Alan Wake 2). | 1.5–3 ms (est.) and high complexity. | P2. WebGPU compute + `Storage3DTexture`. Only if a and b fall short. |
| **d. Light-shaft cards** (classic art trick) | Hand-placed additive cone meshes with depth fade and scrolling noise under the canopy gaps. | ≈ 0.1 ms | Tour-only polish for shots 09 and 10. |

**Recommendation:** a now. Then b for the "After rain" and Dusk grades (sun breaks, signature runner-up).

### B.8 Rain: splashes, drips, lens drops (5.3, 5.4)

- **Splashes on rocks and logs.** Already seeded from the collision map (`rain.js`, `splash` buffer). Add the **surface normal** to the collision capture (write `normal.y` into the G channel). Then orient the splash crowns by it, make them bigger and brighter on hard, non-porous surfaces, and spawn none on grass (grass gets the 3.2 bob instead). Ref: Tatarchuk 2006 [slides](https://advances.realtimerendering.com/s2006/Tatarchuk-Rain.pdf); fxguide on Remember Me's rain (Lagarde et al.) [fxguide](https://www.fxguide.com/?p=42356).
- **Canopy drips (under the trees).** In the existing rain compute pass, give a second, small pool (for example 2 k) of large, slow drops that spawn at the **canopy height** from the collision map wherever `collisionHeight > ground + 2 m`. They fall from rest (with gravity, not at terminal speed) and splash with large rings in puddles. Lower the regular rain density where the canopy is overhead (the map is already there). Cost ≈ 0. Sync some of them with the "drip" audio layer (ref 16).
- **Streaks that read (storyboard issue #10).** Per Garg & Nayar, "Photorealistic Rendering of Rain Streaks", SIGGRAPH 2006 ([SIGGRAPH archive](https://history.siggraph.org/?p=113590)), a drop shows a wide, inverted view of its surroundings, which is mostly sky. Shade the streaks with the **sky/IBL radiance** (from above, behind the viewer) rather than a flat colour. They will read bright against dark trunks and disappear against the sky (pillar 1). That is one env sample per streak vertex.
- **Lens drops (5.4, cinematic mode).** A screen-space post node based on Heartfelt ([Shadertoy](https://www.shadertoy.com/view/ltffzl); analysis: [greentec's breakdown](https://greentec.github.io/rain-drops-en)):
  - Lay a grid of cells. Each cell holds a hashed drop that sometimes slides down and leaves a trail. A height function gives each drop's normal.
  - Inside a drop, sample `scenePass` at `screenUV − dropNormal.xy × k`. Using a negative offset gives the **inverted** look (Codrops 2015).
  - Outside the drops, sample a blurred copy of the scene (reuse a bloom mip or `gaussianBlur`) to mimic out-of-focus water.
  - Accumulate drops only while the camera faces into the rain or looks up. Clear them over about 2 s after a whip-pan.
  - Cost ≈ 0.2–0.4 ms at full resolution (est.). Place it in `post.js` after SSR and before bloom, so the drops catch the lightning flash (signature 1). The drops must be anchored to the screen, not the world (a common bug: [UE forum](https://forums.unrealengine.com/t/water-on-camera-lense-effect/6964)).

### B.9 Leaf translucency and wet foliage sheen (3.4)

| Approach | What it is | Cost | three.js mapping |
|---|---|---|---|
| **a. Cheap translucency** (Barré-Brisebois & Bouchard, "Approximating Translucency for a Fast, Cheap and Convincing Subsurface Scattering Look", GDC 2011 [EA](https://ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look)) | Back-lighting = `pow(saturate(dot(V, −(L + N·distortion))), power) × scale`, multiplied by a thickness (or a constant for thin leaves) and a translucency **colour**, plus a small ambient term. | ≈ 0.05 ms (est.) | **r187 ships it as `MeshSSSNodeMaterial`** ([`webgpu_materials_sss`](https://threejs.org/examples/webgpu_materials_sss.html)) with `thicknessColorNode`, `thicknessDistortionNode`, `thicknessAmbientNode`, `thicknessAttenuationNode`, `thicknessPowerNode` and `thicknessScaleNode`. It works per light, so add our own **sky-direction term** (hemisphere luminance × `(1 − N·V)`) so it reads under overcast. That is the ART_TARGETS grass formula, and the same `Fn` works for leaves, grass and ferns (storyboard issue #12). |
| **b. Crytek-style vegetation shading** (GPU Gems 3, ch. 16, "Vegetation Procedural Animation and Shading in Crysis" [NVIDIA](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html)) | Two-sided leaves with a per-texel thickness/translucency map, a back-face diffuse term weighted by thickness, and edge/inner-crown AO. The same chapter covers hierarchical wind (trunk → branch → leaf), which is relevant to 3.5. | Low | Derive a thickness map from the ez-tree leaf albedo luminance (veins are thicker), or use a constant. |
| **c. Wet sheen as a second lobe** | Leaves keep a waxy base (roughness 0.5). Wetness adds a thin water film as **clearcoat**: `clearcoat = wet × exposure × topFacing`, `clearcoatRoughness ≈ 0.08–0.15`. Mask it to the upper faces (`faceDirection > 0` and `normalWorld.y > 0`), so leaves get *highlight lines on their tops* (pillar 4), not a uniform grey sheen. Optional: hashed micro-drop normals in leaf UV space, the same cell trick as the lens drops. | One extra specular lobe on about 0.7 M alpha-tested leaf tris: moderate, ≈ 0.2–0.4 ms (est.) | `MeshPhysicalNodeMaterial.clearcoatNode` / `clearcoatRoughnessNode` (`leafMaterial` in `trees.js` is already Physical). `exposure` comes from B.5 item 2, so inner-crown leaves stay drier. |

**Background, too heavy for us:** Habel, Kusternig & Wimmer, "Physically Based Real-Time Translucency for Leaves", EGSR 2007 ([TU Wien](https://www.cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT/)).

---

## Top 5 ideas (ranked by impact vs effort)

| Rank | Idea | Impact | Effort | For |
|---|---|---|---|---|
| **1** | **Grass in tiled chunks with real bounds and per-tile density LOD** (B.2a), then compute cull + indirect draw on WebGPU (B.2b). It removes the off-screen 60–75% of the largest triangle budget, on both backends. | High (perf, toward 60 fps) | Low (JS only) | Lead |
| **2** | **SSR with a local-cubemap fallback + Beer–Lambert dark water** (B.4a + B.3c on the puddles). Trunks appear in the puddles from every storyboard camera, and the dark beds turn reflectance into a "mirror". Needs the QA H1 `mrtNode` fix first. | High (shots 04 and 10, pillar 3) | Low–Med | Lead (Designer to sign off against ART_TARGETS §0.1) |
| **3** | **Grass clumps + view-space thickening + sky-facing translucency** (B.1a, B.1c, B.9a). Fixes the "grey-blue sticks" and gives the gust wave something to light up. | High (shot 06, pillars 5 and 6) | Med | Lead (targets from ART_TARGETS §1) |
| **4** | **Stream ribbon with an analytic flow map, rock foam and tannin absorption** (B.3a–c). It unlocks signature moment 3, "the leaf on the stream". | High (shots 03 and 09, 2.3 P0) | Med | Lead; Designer to storyboard the leaf shot |
| **5** | **Height fog with a sun-phase lobe and wind-scrolled density, then `GodraysNode` for the "After rain" and Dusk grades** (B.7a + b). It gives the fog planes of pillar 2 and the sun-break shafts of pillar 8. | Med–High (shots 01, 09, 10, 11) | Low (fog) / Med (god rays) | Lead; Designer to choose canopy gaps and grade gating |

**Next in line:** the impostor far ring (B.6a/b, fixes the bald rim) · contrast-aware rain
streaks shaded by the sky (B.8, cheap, fixes storyboard issue #10) · lens drops for
cinematic mode and the lightning reveal (B.8, signature moment 1).
