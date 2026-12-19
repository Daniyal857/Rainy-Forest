# Step 1 — Light, value & sky (gaps D1 + D10)

Built against the Designer's spec [TARGET_D1_D10](#storyboard/TARGET_D1_D10.md) and the Researcher's [RESEARCH_03](#research/RESEARCH_03_gaps.md).

## What changed
- **Contact shadows (SSAO)**: half-res screen-space AO with a depth-aware blur, radius 0.5 m. It grounds trunks, rocks, the log and grass roots. `?ao=0` turns it off.
- **Canopy sky-occlusion**: a top-down map of the tree crowns darkens indirect light under trees, down to ×0.35 (`src/canopy.js`). It applies to the terrain, grass and props. `?canopy=0` turns it off.
- **Ambient**: IBL 0.9 → 0.6 and hemisphere light 0.12 → 0.06, so the shade gets real darks.
- **Sky**: the zenith is darker than the horizon, a +6 % light band sits under the cloud deck, and the cloud bases are darker with brighter gaps (about 80 % cover).
- **Grade**: Neutral tone mapping replaces ACES (`?tm=aces` gives the old curve) and exposure is 1.1. Contrast is 1.10 around mid-grey with saturation 0.95, cool-green shadows, highlights 10 % less saturated, and a lighter vignette.

## Before / after (test cams, WebGL low, `freeze&t=2`)
Display brightness percentiles, p5 / p50 / p95 (target p5 ≤ 10):

| cam | before | after |
|---|---|---|
| clearing | 11 / 35 / 79 | 8 / 21 / 76 |
| puddles | 2 / 17 / 78 | 3 / 11 / 75 |
| stream | 16 / 36 / 69 | 13 / 29 / 59 |
| topdown | 7 / 19 / 44 | 7 / 17 / 33 |
| upstream | 4 / 31 / 60 | 3 / 23 / 49 |

### clearing
![before](step1/clearing_before.jpg)
![after](step1/clearing_after.jpg)

### stream
![before](step1/stream_before.jpg)
![after](step1/stream_after.jpg)

### upstream
![before](step1/upstream_before.jpg)
![after](step1/upstream_after.jpg)

### puddles
![before](step1/puddles_before.jpg)
![after](step1/puddles_after.jpg)

## Designer sign-off tweaks
Far fog/tree wall lighter (fog 0.34,0.37,0.41), upper sky lighter (zenith 0.46,0.49,0.54; cloud bases ×0.55), cloud gaps capped at ×1.05 (no clipping), grade saturation 1.0, outer leaves get sky light back (emissive term, crown shell only).

## Checks
- `test:compile`: 4/4 pass (WebGPU and WebGL, with and without post).
- Visual baselines regenerated.
- Perf: QA to measure (expected about +0.5 ms for SSAO).

## Not in this step
- Stream water, bed colour and puddles: step 4.
- Forest density and crowns: steps 2–3.
