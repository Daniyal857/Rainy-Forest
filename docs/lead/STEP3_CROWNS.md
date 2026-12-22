# Step 3 — Crowns and trunks (gap D3)

Built against [GAP_REVIEW §3](#storyboard/GAP_REVIEW.md) and [RESEARCH_03 step 3](#research/RESEARCH_03_gaps.md).

## What changed (`src/trees.js`)
- **Crown occlusion:** each leaf knows how deep inside its crown volume it sits (`shell`: 1 on the surface, 0 at the centre, from the leaf bounding box). Indirect light (`aoNode`) drops to 0.22× in the core, and the underside is darker too. The flat albedo darkening is reduced from 0.55–1 to 0.8–1, so the outer leaves keep their colour.
- **Sky light and translucency:**
  - The outer shell gets sky light (`atmosphere.skyIrradiance`).
  - Leaves seen against the sky glow yellow-green, increasing as the camera looks up through the crown. Deep-inside leaves don't glow.
  - Lightning flashes light them too.
- **Denser-looking crowns at the same triangle count:** leaf cards are 1.3× larger on trees (not bushes), which hides more of the bare "rib" branches.
- **Trunks:**
  - A moss band at the base (about 0–1.5 m on a 17 m tree), broken up by noise, on top of the existing windward/north moss streaks.
  - Pale grey-green lichen patches on the upper trunk and branches.
- **Impostors:** the alpha-edge dither from Step 2 is removed, because it speckled where crowns meet the sky (Designer follow-up). The 8–5 m near fade stays.

## Before / after
### 08, under the oak, looking up (`?cam=-6.2,1.2,-2.6,-9.5,6,-6`)
![before](step3/08up_before.jpg)
![after](step3/08up_after.jpg)

### 08, oak (`?cam=-6.2,1.2,-2.6,-9.5,1.8,-6`)
![before](step3/08_before.jpg)
![after](step3/08_after.jpg)

### 02
![before](step3/02_before.jpg)
![after](step3/02_after.jpg)

### clearing
![before](step3/clearing_before.jpg)
![after](step3/clearing_after.jpg)

## Checks
- `test:compile`: 4/4 pass.
- Visual baselines regenerated.
- No new geometry: the triangle count is unchanged, and the leaf cards are just bigger.

## Not in this step
- Cluster leaf cards (several leaves per card).
- Ivy.
- Bark detail from Blender.

## Review round 1 (Designer, QA)

- **QA:** approved; draw calls, triangles and GPU memory unchanged. Far-ring brightness and edge shimmer noted as non-blocking.
- **Designer blocker (shot 08):** understory impostors 5–8 m from the camera sat inside the dither dissolve and read as a near-black lattice.
  - Fix: the near-fade band moved from 8–5 m to 10–7 m, and the understory is kept clear within 8 m of the hero oak and 10.5 m of the shot 08 camera.
  - After: `step3/08_fix.jpg`.
- **Designer tweak (bare upper limbs in the look-up):** oak leaf cards 1.3× → 1.6×, and leaves start 0.15 further down each limb.
  - After: `step3/08up_fix.jpg`.
