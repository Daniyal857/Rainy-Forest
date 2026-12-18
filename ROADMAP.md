# Rainy Forest — Improvement Roadmap

Owners: **Lead** (main build chat), **Designer** (storyboard, art direction, shot list),
**QA** (code review, performance, visual regression, testing).
Priority: **P0** = next PR, **P1** = soon, **P2** = nice to have.
Status: ☐ open · ◐ in progress · ☑ done

## 0. Done in this round
- ☑ Leaf-litter tiling: hex-tile stochastic sampling (random rotation + offset per hex cell, height-weighted blend, gradient-correct mips). Applied to all ground layers; sand keeps ±20° rotation so its wind ripples stay coherent.
- ☑ Clear puddles: a saturated, cool submerged bed that you can see through, a mirror water surface with rain-ring normals, and the water normal fed to SSR for crisp reflections. This replaces the muddy brown tint.

## 1. Performance (target: 60 fps on "high", 1080p, mid-range GPU)
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 1.1 | Add a GPU timing overlay (`renderer.info`, timestamp queries) per pass: scene, SSR, bloom, rain compute | P0 | QA |
| 1.2 | Grass: distance-based LOD and density fade, frustum and distance culling in compute (indirect draw) | P0 | Lead |
| 1.3 | Trees: merge static bark into a few draw calls; build impostors and billboard LOD for trees past ~40 m | P1 | Lead |
| 1.4 | Terrain: the 4 layers × 3 hex taps × 3 textures make 36 fetches. Pack albedo and height in one texture and normal and rough in another (24 fetches), and skip layers with weight < 0.02 | P1 | Lead |
| 1.5 | SSR: run only where metalness > 0 (stencil or early-out); try 0.4 resolution with a temporal accumulator | P1 | Lead |
| 1.6 | Shadow map: cascaded or stable-fit; lower the size on "high" if the timing overlay shows it is the bottleneck | P2 | Lead |
| 1.7 | Adaptive quality: drop preset or resolution scale when fps stays under target for 3 s | P1 | Lead |

## 2. Ground, water and wetness
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 2.1 | Puddle edges: a thin dark meniscus line plus a sharper but anti-aliased shoreline | P1 | Lead |
| 2.2 | Puddle depth from the height map: deeper water is darker and more tinted, with refraction offset of the bed by the ripple normal | P1 | Lead |
| 2.3 | Stream: real flowing water surface (flow map, foam at rocks, normal scrolling), not just wet sand | P0 | Lead |
| 2.4 | Wetness accumulates over time: puddles fill and drain when rain is toggled | P2 | Lead |
| 2.5 | Sand: footprints/drip pits, small debris decals (twigs, pine needles) | P2 | Designer → Lead |
| 2.6 | Leaf-litter texture: higher-res Blender bake with 3–4 leaf species and twigs; height map tuned for the hex blend | P1 | Lead |

## 3. Vegetation
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 3.1 | Grass: curved blades (more segments), per-blade bend and stiffness, clumping, colour variation and dead tips. It currently looks stiff | P0 | Lead |
| 3.2 | Grass interaction: rain-drop impacts make blades bob (from the rain collision buffer) | P2 | Lead |
| 3.3 | Trees: more species variety and seeds; ground-cover bushes; fallen branches | P1 | Designer → Lead |
| 3.4 | Leaves: translucency (back-lit) plus wet sheen; drip particles from leaf tips | P1 | Lead |
| 3.5 | Wind: hierarchical sway (trunk → branch → leaf) with a gust front visibly travelling across grass | P1 | Lead |

## 4. Props and Blender assets
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 4.1 | Rocks: higher-poly low mesh (the current 576 faces read as faceted), 3 more variants, better moss-on-top masks | P0 | Lead |
| 4.2 | Logs and stumps: bark detail, fungus shelves, cut-end rings with moisture | P1 | Lead |
| 4.3 | Ferns: unrolling fiddleheads; a few more frond variants | P2 | Lead |
| 4.4 | Asset pipeline: one `npm run assets` that runs Blender headless and regenerates `models/` and `textures/` | P1 | Lead / QA |

## 5. Atmosphere, lighting and post
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 5.1 | Volumetric-looking fog: height fog plus light shafts through canopy gaps | P1 | Lead |
| 5.2 | Lightning: lights the clouds from inside, delayed thunder by distance, brief wet-surface flash | P2 | Lead |
| 5.3 | Rain: splash particles on rocks and logs; drips under the canopy (less rain directly under trees) | P1 | Lead |
| 5.4 | Camera lens: optional raindrops on lens and depth of field for "cinematic" mode | P2 | Designer → Lead |
| 5.5 | Colour grade presets: "Overcast", "Dusk storm", "After rain (sun breaks)" | P1 | Designer |

## 6. Experience and storyboard (Designer)
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 6.1 | Storyboard a 60–90 s cinematic flythrough (shot list, timings, camera paths) | P0 | Designer |
| 6.2 | Camera rail system + `?tour` URL param to play the storyboard | P1 | Lead |
| 6.3 | Weather timeline: drizzle → downpour → lightning → clearing | P1 | Designer → Lead |
| 6.4 | Landing UI: title card, controls hint, audio-unmute prompt, quality picker | P1 | Designer |
| 6.5 | Mobile: touch orbit, "low" auto-select, battery-friendly frame cap | P2 | Lead / QA |

## 7. Quality, testing and CI (QA)
| # | Item | Pri | Owner |
|---|------|-----|-------|
| 7.1 | Visual-regression suite: fixed cameras + seeds → screenshots diffed against `docs/baseline/` (Playwright, WebGL path in CI) | P0 | QA |
| 7.2 | Shader compile check: boot WebGPU headless, fail on WGSL / TSL errors | P0 | QA |
| 7.3 | GitHub Action: build + lint + regression on each PR; post screenshots to the PR | P1 | QA |
| 7.4 | Deterministic mode (`?seed=&freeze`) so wind, rain and time are reproducible for tests | P0 | Lead |
| 7.5 | Code review pass: dispose GPU resources, resize handling, memory on quality switch | P1 | QA |
| 7.6 | Check `?nopost`: terrain and rocks looked missing in a headless WebGL run; confirm if real | P1 | QA |
| 7.7 | Perf budget doc: draw calls, triangles, texture memory per preset; Lighthouse/bundle-size check | P1 | QA |
| 7.8 | Browser matrix: Chrome/Edge WebGPU, Safari 26 WebGPU, Firefox WebGL fallback | P1 | QA |

## Proposed order of work
1. **Next PR (P0):** 7.4 deterministic mode → 7.1/7.2 tests (QA) → 1.1 timing overlay → 1.2 grass LOD + 3.1 grass look → 4.1 rocks → 2.3 stream water.
2. In parallel, the Designer delivers 6.1 (storyboard) and 5.5 (grade presets) to drive later art work.
3. Then P1 items, chosen from QA's perf numbers.
