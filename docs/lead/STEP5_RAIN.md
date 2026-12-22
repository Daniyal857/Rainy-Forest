# Step 5: Rain readability (gap D7)

Built against [GAP_REVIEW §7](#storyboard/GAP_REVIEW.md) and [RESEARCH_03 G4/G2a](#research/RESEARCH_03_gaps.md).

## What changed

**Streaks lit by the sky (G4a).** A falling drop is a tiny wide-angle lens that mostly shows the sky (Garg & Nayar 2006).
- The streak colour is now the sky's radiance (`atmosphere.skyIrradiance` × 1.15) instead of a flat grey, and opacity goes 0.32 → 0.42.
- The streaks are additive, so they read bright on trunks and dark crowns and almost vanish against the sky.
- The grade and the lightning flash drive them automatically.

**Canopy drips.**
- **Problem:** drops died on the top surface of the crowns, so the ground under every tree was dry. Shot 08 had no streaks in front of the trunk.
- **New capture:** a second, ground-only top-down capture (layer 2: terrain, rocks, log, stumps; 512²) is taken next to the canopy capture.
- **Drips:** 25% of the drops fall through the crowns to the ground, where they read as drips and splash at the trunk base.

**Rain fog with moving curtains (G2a).**
- Past 20 m, heavy rain thickens the air: `+0.006/m × rain`.
- Slow bands modulate it by ±45%. They run across the wind direction and drift downwind, so rain curtains hang and move in front of the far trees.
- It is analytic in `scene.fogNode`, with no noise taps.

**Veils.** The screen-space veil layer is ×1.5.

**Deferred:**
- The 0.3 m ground-mist band: it needs the terrain height in the fog node.
- Material-aware splashes (G4c).
- Drawing the rain after the MRT pass, so droplet pixels don't punch tiny SSR holes (QA #19 note).

## Before / after (WebGPU `q=high`, `rain 0.85 · wet 0.9 · fog 0.012`, frozen at t = 30)

### Shot 08 (`?cam=-6.2,1.2,-2.6,-9.5,3.5,-6`)
![before](step5/08_before.jpg)
![after](step5/08_after.jpg)

### Shot 02 (`?cam=-3,2,12,1,1,0`)
![before](step5/02_before.jpg)
![after](step5/02_after.jpg)

Note: the 02 "after" frame was taken before the drips were added. The curtains and fog are the change there.

## Review round 1 (Designer)

**Shot 08 (streaks over the trunk too sparse):** drips 25% → 40%, streak opacity 0.42 → 0.55, sky ×1.15 → ×1.4.

**Shot 02 (curtains didn't read, ≤ 1/255 change):**
- **Root cause:** the bands were evaluated at each surface point. The tree wall spans 30–70 m of depth, so every pixel column averaged over several bands. The bands are now sampled on a sheet 30 m out along each view ray, which keeps them coherent per column.
- **Bands:** ~15 m wavelength, drifting downwind at ~1.3 m/s, modulation ±95%.
- **Fog and veils:** rain fog 0.006 → 0.015/m, veils 0.12.
- **Measured column-mean change in the far-wall band, t = 30 vs 36:** up to 8.6/255, against the Designer's target of ≥ 8.

![08 r2](step5/08_r2.jpg)
![02 t30](step5/02_r2_t30.jpg)
![02 t36](step5/02_r2_t36.jpg)

## Final round

- **Designer: APPROVE.**
  - Shot 08: streaks now read across the shrub wall, the lower crown and the trunk.
  - Curtains: these belong to the downpour shots. On the shot 10 camera at rain 1.0 (`?cam=3,3.5,-14,3,0.5,4`), the column-mean change between t = 30 and t = 36 is up to 9.8/255. In the shot 02 drizzle (rain 0.35) they stay subtle, which is intended.
- **QA: APPROVE.**
  - No change in draw calls or triangles; GPU memory +3 MB for the ground capture.
  - Drift phase now integrated on the CPU (no jump when the wind changes).
  - `normalize` guard added.
