# Step 2 — Forest mass (gap D2)

Built against [GAP_REVIEW §2](#storyboard/GAP_REVIEW.md) and [RESEARCH_03 step 2](#research/RESEARCH_03_gaps.md).

## What changed
- **Impostor atlas, baked at load:** every ez-tree variant (15) is rendered from 3 angles, 60° apart, into one 2048×2304 atlas with ambient-only light, so the bake captures each variant's wet albedo (`src/impostors.js`).
- **Far ring:** about 650 impostor trees at 30–74 m. Each is a 3-plane star whose planes are drawn from both sides, so normals never flip. The trees are re-lit in the scene with up-biased crown normals, a dark base and inner crown, and a slow top sway. Rows get darker and cooler with distance (the "dark rim").
- **Understory:** about 700 bush and small-oak impostors (1.6–5 m) at 14–40 m, which fill the bottom 3 m between trunks. Autumn aspens are left out of the understory.
- **Fog:** +0.006/m extra density past 40 m, so the far rows step back into the rain.
- **Cost:** 2 instanced draws (about 16 k triangles in total). The real cost is alpha overdraw, which QA will measure. `?noimp` turns it off for comparison.

## Before / after
### rim (cam `8,1.7,8 → 30,3,25`)
![before](step2/rim_before.jpg)
![after](step2/rim_after.jpg)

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
