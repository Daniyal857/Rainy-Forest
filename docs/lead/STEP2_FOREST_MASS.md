# Step 2 — Forest mass (gap D2)

Built against [GAP_REVIEW §2](#storyboard/GAP_REVIEW.md) and [RESEARCH_03 step 2](#research/RESEARCH_03_gaps.md).

## What changed
- **Impostor atlas, baked at load:** every ez-tree variant (15) is rendered from 3 angles, 60° apart, into one 2048×2304 atlas with ambient-only light, so the bake captures each variant's wet albedo (`src/impostors.js`).
- **Far ring:** 650 impostor trees at 34–74 m. Each is a 3-plane star whose planes are drawn from both sides, so normals never flip. The trees are re-lit in the scene with up-biased crown normals, a dark base and inner crown, and a slow top sway. Rows get darker and cooler with distance (the "dark rim", ×0.55). Seen from above (elevation over ~35°), each star dissolves into a horizontal crown card baked from a top view.
- **Understory:** 1000 bush and small-oak impostors (2.2–5 m) at 14–40 m, which fill the bottom 3 m between trunks. Autumn aspens are left out of the understory.
- **Fog:** +0.003/m extra density past 40 m, so the far rows step back into the rain.
- **Cost:** 2 instanced draws (about 16 k triangles in total). The real cost is alpha overdraw, which QA will measure. `?noimp` turns it off for comparison.

## Designer tweaks + fixes (round 2)
- Rim factor 0.72 → 0.55, rim fog 0.006 → 0.003, understory 1000 at spacing 1.0 m and 2.2–4 m tall, alpha test 0.5, far ring from 34 m, and a top crown card for aerial views.
- **Bug fixed:** the first version sampled the atlas v-flipped, so every impostor was upside down. This was hard to see at distance but obvious up close. Debug views:  (one of each variant in front of the camera), .
- **Bug fixed:** placement spacing was effectively doubled, so only 181 far trees and 375 understory were actually placed (not 650 and 700). Now 650 and 1000.

## Round 3 (Designer blocker)
- Impostors dissolve out between 8 and 5 m from the camera, with a screen-space dither, so none can fill the frame as a flat blob (shot 02 had one about 1.5 m from the camera). A small alpha dither also softens alpha-test stair-steps.

![shot 02](step2/shot02_after.jpg)

## Before / after
### rim (cam `8,1.7,8 → 30,3,25`)
![before](step2/rim_before.jpg)
![after](step2/rim_after.jpg)

### aerial (cam )
![after](step2/aerial_after.jpg)

### clearing
![before](step2/clearing_before.jpg)
![after](step2/clearing_after.jpg)

### upstream
![before](step2/upstream_before.jpg)
![after](step2/upstream_after.jpg)

### stream
![before](step2/stream_before.jpg)
![after](step2/stream_after.jpg)

## Checks
- `test:compile`: 4/4 pass. Shader programs rose 185 → 234, because the bake compiles the tree materials for a second lighting setup (load-time only).
- WebGPU and WebGL renders match.
- Visual baselines regenerated.

## Known limits
- Impostors closer than about 12 m read flat, and their alpha edges can dither. Octahedral impostors are the upgrade if the Designer flags it.
- Crowns (D3) are step 3.
