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
