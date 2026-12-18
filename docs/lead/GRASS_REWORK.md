# Grass rework (ROADMAP 1.2 + 2.1): Lead build notes

Built from [Researcher round 02](../research/RESEARCH_02_grass.md).

| | before (main) | after |
|---|---|---|
| triangles, preset high (`npm run test:perf`, WebGPU) | 6.00 M | **4.38 M** (−27%) |
| draw calls | 327 | 380 (≈148 grass tiles, only visible ones drawn) |
| blades drawn at the default camera | 240 k (all, every frame) | **114 k** of 240 k |

## What changed
- **Tiles:** blades sit in clumps, bucketed into 10 m tiles with real bounds. Off-screen tiles are frustum-culled. Each tile draws a distance-based prefix of its seed-sorted blades, and the shader fades blades at the same density curve, so nothing pops. This works on WebGPU and WebGL.
- **Near/far bands:** 7-segment blades within 15 m, 3-segment beyond.
- **Shape:** a length-preserving Bézier bend; wind is coherent per clump with per-blade stiffness; dead and long blades droop; edge-on blades widen toward the camera.
- **Colour:** linear ART_TARGETS values. The old sRGB `color(0x13200a)` came out near black. Hue and value now vary per clump and per 4–5 m patch, about 12% of blades are dead tips, and back faces are lighter and yellower.
- **Grey-sheen fix:** specular is masked for edge-on views, and the root AO moved into `aoNode`, so it also darkens the sky reflection.
- **Translucency:** a sky back-light term that also flashes with lightning.
- **Terrain:** the grass-soil layer is tinted toward the mid-blade green, so gaps between clumps read as grass.

## Before / after (clearing baseline cam, WebGL, `?freeze&t=2`)
Before:

![before](grass_before_clearing.jpg)

After:

![after](grass_after_clearing.jpg)

## Open for review
- **Designer:** look sign-off at storyboard shots 05, 06 and 07, the backlit and gust shots. The colour and density knobs are listed in `src/grass.js`.
- **QA:** check for popping at the 15 m band switch and the tile edges; a perf re-measure on main after merge.
- **Phase 2** (WebGPU compute cull + drawIndirect) is deferred until the GPU timing overlay (1.1) shows the grass is still a top cost.
