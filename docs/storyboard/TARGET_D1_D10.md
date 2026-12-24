# Target spec for Step 1: D1 (light and value) + D10 (sky)

This is what the Lead builds against for GAP_REVIEW gaps 1 and 10. The frames to compare against are
`frames/gap_*.jpg` (main @ f3a0b80). Measure on the same 7 cams with `&webgl&freeze&t=30`
(5 storyboard cams plus "rim" and "aerial", as defined in [GAP_REVIEW.md](GAP_REVIEW.md)).

All values are **display sRGB %, 0–100, after tone mapping and grade**, as crop-averages or luminance-histogram percentiles of the screenshot. "Today" values marked *measured* come from the gap frames.
Measure them with a crop-average on the screenshot. That way the numbers stay valid whatever the lighting code does internally.

## 1. Global rules (Overcast)

| Rule | Target | Today (gap frames) |
|---|---|---|
| Darkest 5% of pixels (p5) | **≤ 10%** in 02, 03, 07; ≤ 6% in 08 | measured p5: 02 = 16, 03 = 18, 08 = 6, rim = 9 |
| Brightest non-sky surfaces (wet sand, glints) | 45–60% | ≈ 55% |
| Sky | horizon 85–90%, zenith 65–75%, **never above 95%** (no clipping behind the tree tops) | max 87–96%, flat (02 = 87, 03 = 92, 08 = 96) |
| Histogram span in every wide shot | p5 ≤ 10 → p95 ≈ 85, median 30–40 | 02: p5 16 / p50 38 / p95 78 · 03: 18 / 48 / 80 |
| Value planes in wide shots | **3–4 distinct steps**, foreground darkest, background lightest | 1–2 |
| Contact darkening (AO) at rock, log, fern, stump and trunk bases | 0.55–0.7× of the surrounding surface within 10–30 cm | none visible |

## 2. Value planes per cam (Overcast; Dusk ×0.6, After rain ×1.1 with warmer highs)

| Cam | Plane 1: dark anchor | Plane 2: subject | Plane 3: mid/far | Plane 4: sky |
|---|---|---|---|---|
| **02 hero** | oak trunk and crown underside, left: **6–10%**. Foreground ferns: 15–22% | grass bank 20–30%, wet sand 38–48% | tree wall across the clearing 30–40% (fog-lifted, trunks within 10% of the canopy) | 85–90% at the horizon, cloud bases visible at 60–70% |
| **03 stream** | left bank under the trees **8–12%** | wet bed 34–42% (after D5 ≈ 30–36%); puddle/water 8–15% with sky reflections 60–80% | tree wall 30–40% | 85–90% |
| **05 puddle** | deep puddle **5–10%** (except reflection highlights), moss rock shadow side 12–18% | wet sand 35–45%, moss cap 20–28% | far bank 30–38% | (barely in frame) |
| **07 backlit gust** | grass below the horizon line **15–22%**, tree trunks 10–15% | blade tips against the sky **45–60%** (backlit glow, P6) | tree wall 25–35% | 85–92% |
| **08 under the oak** | trunk **4–8%**, crown underside **6–12%** | outer lit leaves 22–32%, rain streaks against the trunk ≥ 35% | clearing beyond 45–55% | 88–92% through the gaps (never white) |
| **rim** (free) | first row of trunks and crowns **8–14%** | second layer ≈ 30% | third layer ≈ 50%, fourth layer ≈ 68% (fog planes, P2) | 85–88% |
| **aerial** (free) | canopy tops 15–25%, inner crown 8–12% | clearing floor 30–40% | far canopy fogged 55–70% | (horizon band) 85% |

**Done when** each plane's crop-average falls within its range on all 7 cams, and the dark-anchor plane is
at least **3.5× darker** than plane 3. Today only 08 and rim get close; 02 and 03 have no dark anchor at all (p5 16–18).

## 3. Light-path targets (what produces those values)

| Knob | Target |
|---|---|
| GTAO (post, MRT normal/depth) | radius **0.5 m**, intensity **0.8**, half resolution with a bilateral upsample. Multiply into indirect/ambient only, not into emissive or sky |
| Canopy sky-occlusion (from the rain collision height map) | under a full canopy, ambient/IBL **× 0.35**. At a crown edge, ramp over 2–3 m. Grass and terrain get it through `aoNode`, and so do props and trunks |
| IBL `environmentIntensity` (Overcast) | **0.6** (now 0.9) |
| Hemisphere fill | **0.06** (now 0.12) |
| Sun ("key" skylight direction) | keep intensity 1.5. It gives the soft directional read on rounded forms. Its shadows should be soft (radius ≥ 4) |
| Fog | the density stays as it is per the timeline. Fog colour ≈ the horizon sky × 0.45 (currently 0.27, 0.30, 0.33 linear, which is OK) so that fog planes step toward the sky value |

## 4. Sky (D10), Overcast

Linear radiance before tone mapping (used for the sky, the fog tint reference and the IBL bake):

| Element | Target | Now |
|---|---|---|
| Horizon (0–8° elevation) | **0.66, 0.68, 0.70** (≈ current × 0.85) | 0.78, 0.80, 0.82 |
| Zenith | **0.40, 0.43, 0.48** (≈ 0.6× the horizon, a slight blue cast) | 0.53, 0.56, 0.60 |
| Gradient | smoothstep 0 → 0.55 in elevation, as now. Add a 3–8° brighter band at the horizon (+6%) | no band |
| Cloud-base darkening | cloud mix factor **0.62 → 0.45** (bases ≈ 0.45× base) | 0.62 |
| Cloud contrast | noise smoothstep **0.42 → 0.78** (was 0.35 → 0.85) and ×1.5 noise contrast, so shapes have defined lobes | soft blur |
| Coverage | 75–85% cloud, with brighter gaps at 1.1–1.15× base (no blue sky in Overcast) | ~60%, low contrast |
| Cloud scale | individual cloud masses ≈ 1/6 of frame width at 30° elevation | similar, keep |
| Display check | horizon 85–90%, zenith 65–75%, cloud bases visibly darker than the gaps (Δ ≥ 12 points) in shots 02 and 07 | ≈ 87–96%, flat |

Dusk storm and After rain keep their GRADES.md sky colours. Apply the same cloud contrast changes
(Dusk bases 0.35×; After rain gaps up to 1.4× with a warm tint).

## 5. Grade / LUT direction

- **Tone mapper:** trial **Khronos PBR Neutral** (`NeutralToneMapping`) against ACES. ACES shifts saturated greens toward
  yellow and compresses the highlights we need for the sky gradient. If Neutral wins, raise exposure by about +0.15 to compensate.
  Use AgX only if Neutral clips the sky.
- **Overcast grade** (post uniforms per GRADES §1.3): contrast **1.10** (pivot 0.18), lift **0**, gamma 1,
  saturation **0.95**, tint 0.97 / 1.00 / 1.03. Shadows cool-green (gain toward 0.98, 1.0, 1.02 below 0.1 luminance).
  Highlights slightly desaturated (−10% saturation above 0.7).
- **LUT (optional, later):** a 32³ LUT baked from the above, so the three presets can blend in one texture lookup.
- **Vignette** 0.35 → **0.25**: the new value structure does the framing.

## 6. Acceptance procedure (for the Designer sign-off)

1. Render the 7 cams on the branch with `&webgl&freeze&t=30`, Overcast, the storyboard weather.
2. Crop-average each plane region (the regions are as listed above; I'll provide the crop boxes on request) and check them against §2.
3. Check the global rules in §1 with a luminance histogram per frame.
4. Visual check: the sky shows cloud bases in shots 02 and 07, the area under the oak (08) reads near-black, and the rim cam shows 3–4 fog planes.
