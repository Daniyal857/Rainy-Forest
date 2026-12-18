# Art targets: grass, stream water, far rim, wet moss (+ puddles and litter review)

These are concrete targets for ROADMAP 3.1, 2.3, 1.3 (far rim) and the wet-moss fix.
Colours are **linear sRGB albedo** (what goes into `colorNode`, before lighting)
unless marked otherwise. "Specular" means F0 reflectance. For dielectrics,
`specularIntensity` 1.0 in `MeshPhysicalNodeMaterial` ≈ F0 0.04 (IOR 1.5).
"Done" is judged from the storyboard cameras in [`STORYBOARD.md`](STORYBOARD.md).

References are described in words only (nothing downloaded). The idea is
"what you'd find searching a photo library for…".

---

## 0. Review of PR #2 (`feat/litter-tiling-clear-puddles` @ 1081dfc)

### 0.1 Puddles: better, but not yet the intended look

| main (9811802) | PR #2 |
|---|---|
| ![](frames/shot04.jpg) | ![](frames/pr2_shot04.jpg) |
| ![](frames/shot10.jpg) | ![](frames/pr2_shot10.jpg) |

**Re-shoot on 4c9b5fc** (darker deep bed):

| 4c9b5fc shot 04 | 4c9b5fc shot 10 |
|---|---|
| ![](frames/pr2b_shot04.jpg) | ![](frames/pr2b_shot10.jpg) |

*Verdict:* the deep beds now read as dark, cool water with a see-through rim and
visible rain rings. That is a clear step toward the mirror look. The remaining gap
is the SSR tree/trunk structure in the near puddles (still not visible on the
WebGL path, and with QA). Notes below refer to 1081dfc.

- **Improved:** the brown mud tint is gone. The bed reads as cooler and
  see-through, the ripple rings are visible, and far puddles at grazing angles
  pick up the sky (the white slivers upstream in shot 10).
- **Not yet:** from the storyboard cameras (eye height 0.65–1.15 m, 3–6 m away, so
  about 75–80° incidence) the near puddles still read as **"clear water over sand"**,
  not **"mirror"**. Water F0 is 0.02, and at 75–80° Fresnel gives only about 0.2–0.35
  reflectance. Because the bed under it is light sand (linear ≈ 0.20–0.25 after the
  tint), the transmitted bed outshines the reflection.
- **Target:**
  1. **Darken the submerged bed** to linear **0.035–0.06** (wet silt/mud, slightly
     cool: `0.045, 0.048, 0.050`) with depth. The thin edge (< 1 cm) may keep the sand
     colour, fading to the dark bed over about 15–25 cm from the shoreline. This is
     the main lever: with a dark bed, the same reflectance reads as a mirror.
  2. **The reflection must carry structure.** Trunk and crown shapes from SSR should be
     recognisable in shots 04 and 10 (rippled by the rings, but trunks legible as
     vertical dark strokes). In the WebGL captures I can't see any SSR tree reflection
     in the near puddles. QA should confirm whether SSR is active on the WebGL path,
     or whether the puddle mask/metalness is too low there.
  3. **Surface roughness** 0.02–0.04 when calm (shot 10, `rain ≤ 0.05`) and 0.05–0.10
     under heavy rain (shot 04). Keep the ring normals; they read well.
  4. Meniscus/edge line (ROADMAP 2.1): a 1–2 cm darker band (×0.6 of the wet sand) at
     the shoreline.
- **Done when:** in shot 10 (After rain) the large puddle shows the tree line and
  bright sky inverted, clearly enough to make out individual trunks. In shot 04 you
  see dark tree reflections broken up by ring ripples, and the bed shows only within
  about 0.5 m of the camera and along the edges.

### 0.2 Leaf litter: still about 3–4× too large, and looks dry

| top-down, 1.5 m above ground (2.6 mm/px) | oblique |
|---|---|
| ![](frames/pr2_litter_top.jpg) | ![](frames/pr2_litter_oblique.jpg) |

**Measured.** `tools/make_textures.py` draws leaves 26–64 px long into a 1024 px
tile. The forest layer samples at `0.15` (tile = 6.67 m, so 6.5 mm/px).
That makes **leaves 17–42 cm long, 29 cm on average**. The top-down frame agrees: leaves
measure about 20–45 cm at 2.6 mm/px. The grass-soil reuse at `0.31` gives leaves of 8–20 cm.

**Target: leaves 5–12 cm long** (a beech/oak/birch mix; beech is 5–10 cm, oak 8–12 cm),
**with 8–9 cm on average**.

- **Quick fix:** forest layer scale **0.15 → 0.50**. Leaves become 5.2–12.8 cm, with
  8.9 cm on average, and the tile becomes 2.0 m. Hex tiling should hide the repetition at
  2 m, but check the top-down view (`?cam=-8,14,10,-8,0,0`) for a visible hex rhythm.
- **Better fix (2.6):** regenerate the texture with leaves **9–22 px** long and about 4× the count
  (≈ 3600, plus about 600 small fragments of 3–6 px), so you can keep scale 0.15 and its large,
  non-repeating tile. At 2048 px the leaves would be 18–44 px.
- **Grass-soil layer:** `0.31 → 0.6` (leaves 4–10 cm). They should be smaller and sparser than in the litter.
- **Colour and wetness.** The litter reads as pale, dry olive-yellow even with `wet 0.9`.
  Target wet leaf litter linear **0.04–0.12** (dark tannin brown: `0.09, 0.055, 0.025`
  with occasional fresher `0.12, 0.09, 0.03`), dry **0.15–0.30**. Lower the albedo
  of the yellow/olive leaf colours by about 35% in the texture generator, and add more
  near-black gaps between leaves (soil `0.025, 0.02, 0.015`). Leaves should get a wet
  film (roughness 0.35–0.5 when soaked, with highlights on leaf tops only), not a
  uniform sheen.

---

## 1. Grass (ROADMAP 3.1)

**Reference:** "wet meadow grass close-up overcast", "rain-soaked lawn edge, uncut",
"dew on grass blades backlit". Uncut meadow grass in clumps 15–40 cm tall. Each
clump fans out from its base; blades curve and droop at the tip. The colour runs
from near-black olive at the root to fresh mid-green and some yellow-straw tips.
In overcast light the field reads as **soft, light green**, and backlit blades
glow yellow-green. Wet blades get thin bright highlights along the leaf midline, not an overall grey sheen.

**Why it reads as grey-blue sticks now:** the albedo is very dark (root 0.007,
then ×0.35 fake AO, mid 0.05–0.10) while `specularIntensity 0.3` at roughness
0.5 reflects the bright grey sky. Specular dominates a dark diffuse, so the blade
goes grey-blue at grazing angles. Blades are also straight, evenly spread and
uniformly thin.

| Property | Target |
|---|---|
| Root albedo (0–15% of the height) | `0.015, 0.025, 0.006` (keep it dark; it grounds the clump) |
| Mid-blade albedo | `0.06–0.10, 0.12–0.18, 0.02–0.035`, average `0.08, 0.15, 0.03` |
| Tip albedo (fresh) | `0.14, 0.22, 0.04` |
| Dry/dead tips (8–15% of blades, the top 20–40% of the blade) | `0.28, 0.22, 0.09` |
| Fake root AO | ×0.55 at the root, not ×0.35 |
| Translucency/transmission | back-lit colour `0.20, 0.30, 0.04` × (1 − N·V) × (L·−V), strength 0.25–0.4. It must stay visible under overcast (use the sky/hemisphere direction, not only the sun) |
| Roughness | dry 0.55–0.7, wet 0.35–0.45 (water film along the midline) |
| Specular | F0 0.02–0.03 (`specularIntensity` ≈ 0.5–0.7 is fine **if** the albedo above is used). Mask specular by the facing ratio, so that edge-on blades don't flash grey |
| Shape | 3–5 segments, a tip droop of 10–25% of the length, width tapering from 100% to 0% over the top 30% |
| Clumping | 5–15 blades per clump, with clumps 8–20 cm wide. Height varies by 0.6–1.4× per clump, and blades within a clump fan out 10–35° from vertical |
| Colour variation | per clump ±15% value, ±8° hue (some yellow-green and some blue-green), with low-frequency patches about 3–6 m wide |
| Density (`high`) | no visible ground between blades beyond 4 m. Under 1.5 m, gaps between clumps are fine (moss and soil showing) |

**Done when:**
- **Shot 06** (`?cam=-8,1.0,12,0,0.6,6`): the field reads green, not grey, at every
  point in the frame. A gust front visibly lightens or darkens a band of grass (the
  blades tilt to show their lighter backs) as it rolls toward the camera.
- **Shot 05** foreground: individual blades curve, there are clumps with soil between,
  and no blade reads as a black or blue-grey spike.
- **Shot 02**: the bank left of the stream reads as a soft continuous meadow,
  with no "comb" of evenly spaced sticks against the sand.

---

## 2. Stream water (ROADMAP 2.3)

**Reference:** "shallow forest creek over sand, overcast", "tea-coloured woodland
stream", "rain on a slow shallow brook". A slow, shallow (5–25 cm) sandy creek.
The water is clear but tea-tinted from tannins, so it gets amber-brown with
depth. The surface is a dark mirror of the tree line, broken by small V-wakes
behind pebbles and rocks, foam flecks and bubble lines in the deeper channel, and rain
rings everywhere. There is a bright sky reflection where the surface faces away from the trees.

| Property | Target |
|---|---|
| Channel | a ribbon along `streamX(z)`, 1.2–2.5 m wide (wider at bends), sitting 2–6 cm above the deepest bed point so the edges are thin and transparent |
| Depth | 0 at the edge → 15–25 cm in the thalweg (outer bank of each bend) |
| Absorption (per metre, linear) | σa ≈ `2.0, 3.0, 5.5` (tannin: blue goes first). At 20 cm, transmittance ≈ `0.67, 0.55, 0.33` |
| Bed seen through the water | wet sand darkened ×0.5 under the absorption above. At 20 cm depth it lands around `0.06, 0.045, 0.025` |
| Scattering/turbidity | a slight milky lift `0.01, 0.012, 0.012` × depth, mostly visible in the downpour |
| Surface specular | F0 0.02 (IOR 1.33) |
| Surface roughness | 0.03–0.06 calm, 0.08–0.14 in the downpour (rings plus wind chop). Never above 0.2 |
| Flow | flow map along the tangent of `streamX`, at 0.15–0.35 m/s (faster on the inside of the bends and at narrows). Two normal layers 180° out of phase (standard flow-map blend), with tiles of 0.6 m and 1.7 m |
| Foam | albedo `0.55, 0.57, 0.58`, roughness 0.6, specular 0.02. Only in streaks 0.3–1.5 m long downstream of rocks and pebbles, and a 2–4 cm line at the banks. Coverage under 10% of the surface |
| Wakes at rocks | a V-ripple of 1–2 cm amplitude in the normal map, 0.5–1.0 m downstream |
| Rain on the surface | the same ring layers as the puddles (`rainRipples`), but advected with the flow |
| SSR | yes, at the same mask as the puddles. The surface writes metalness 0.9 into MRT like the puddles |

**Done when:**
- **Shot 03** (`?cam=4.5,1.3,8,3,0,-6`): there is visible moving water in the bed. It
  reads as darker than the sand, with a reflection of the far tree line, flow
  direction readable from the foam streaks, and the sand ripples visible under the
  shallow edges.
- **Shot 09** (`?cam=3,3.5,-14,3,0.5,4`): the stream is a continuous winding ribbon
  leading the eye up to the clearing. It catches the brighter sky (Dusk → After rain) and
  shows the grade change in its reflection first.
- **Shot 08** (lightning): the flash lights up the stream surface as a bright ribbon for the length of the strike.

---

## 3. Far rim / tree line (ROADMAP 1.3 and the "bald rim" issue)

**Reference:** "misty conifer forest edge, rain", "layers of fog between tree rows,
overcast". From a clearing, the edge of a mature forest reads as a **solid
dark wall** with ragged crowns. Trunks are visible only in the first 1–2 rows.
Beyond that, aerial perspective makes 2–4 layers of silhouette, each lighter and
bluer. You never see bare ground "behind" the forest.

**Now:** past about 45 m, the bowl rises into pale, bare ground visible between evenly
spaced trunks, so the tree line looks thin ("lollipops on a hill"). See shots 02, 03, 08 and 10.

| Property | Target |
|---|---|
| Rim ground albedo (r > 35 m) | dark forest floor `0.03, 0.028, 0.022`, the same as the `ground` colour in the `sky.js` env bake. Fade to it from the clearing between r = 25 and 40 m |
| Rim ground roughness | 0.85–0.95 (no wet sheen at distance; it reads as pale haze otherwise) |
| Canopy coverage | from any storyboard camera, the band between the horizon and about 12° above it must be ≥ 90% covered by tree silhouettes. No sky or ground gaps wider than about 1.5° (≈ 1.5 m at 60 m) |
| Tree density | first row (r 16–30 m): as now. r 30–75 m: about 1 tree per 25–40 m², as impostors or billboards. Crown-to-crown overlap is fine and desired |
| Far canopy colour | `0.045, 0.055, 0.045` (the `trees` colour of the env bake) for impostors before fog. Fog then lifts them |
| Fog layering targets (Overcast) | at 25 m: silhouette luminance ≈ 0.35 × fog colour. At 50 m: ≈ 0.65×. At 75 m: ≈ 0.85×. That gives 3 clearly separated value steps. The current density 0.012 gives about 0.26 / 0.45 / 0.6 of the fog, which is a bit too clear at 50–75 m. Either add a distance-only fog term (+0.006 beyond 40 m) or raise the density for the rim only |
| Trunks in rows 2+ | barely visible, at value within 10% of the canopy |
| Environment map | the env tree line (0.5 rad ± 0.25) matches what the clearing sees. Keep it, and make the visible rim match the env bake (puddles reflect the env, so a bald rim in view but a forest in reflections looks wrong) |

**Done when:**
- **Shots 02, 08 and 10:** the horizon is a continuous ragged wall of crowns in 2–3
  fog layers. No bare pale ground is visible above the near bank. The sky meets the
  canopy, not terrain.
- **Shot 01 / shot 11** (aerial): beyond the clearing the forest is a closed
  canopy fading into fog. The bowl rim shows no bare patches.

---

## 4. Wet moss

**Reference:** "wet cushion moss on forest floor, overcast", "Polytrichum / sheet moss
after rain", "moss on fallen log in rain, macro". Wet moss gets **darker and more
saturated** (deep emerald to olive) but stays **velvety and matte**. Water soaks
into the cushion instead of forming a film. Specular appears only as tiny scattered
sparkles (droplets on leaf tips), never as broad smooth highlights.

**Now:** with porosity 0.75, `wetSurface` drops roughness to about 0.27 at full
wetness, so the moss bed and the log moss look like glossy plastic with pale broad
specular patches (shot 05).

| Property | Target |
|---|---|
| Dry albedo | `0.07–0.10, 0.11–0.15, 0.025–0.04`, average `0.085, 0.13, 0.03` |
| Wet albedo | `0.035–0.055, 0.07–0.10, 0.012–0.022`, average `0.045, 0.085, 0.017`. Wetting darkens it by about 45% and saturates it by about 20%; the current darken curve is fine |
| Roughness dry | 0.85–0.95 |
| Roughness wet | **0.6–0.75** (floor 0.6). In `wetSurface`, add a per-material `filmCap`. For moss, `film` ≤ 0.25 |
| Specular | F0 0.02–0.03, with no broad highlight. Optional sparkle: hashed glints in about 0.5% of texels, roughness 0.15, only where `wet > 0.7` |
| Normal detail | strong micro normal (cushion bumps 2–5 mm), plus a soft macro "pillow" shape from the height channel. The bumps should shadow each other (AO 0.6–0.8 in the crevices) |
| Sheen/fuzz (optional) | `sheen 0.3`, sheen colour `0.10, 0.16, 0.05`, sheen roughness 0.6. This gives the velvet rim at grazing angles |
| Rock and log moss caps | the same targets. Moss coverage on rocks should follow the up-facing normal with a noisy, ragged edge (not a flat green cap: issue 8) |

**Done when:**
- **Shot 05** (`?cam=-7.36,1.0,5.41,-7.5,0.4,2.9`): the moss bed reads as deep green
  velvet. No pale grey specular patches anywhere in the frame (currently visible at the
  bottom left). The highlights are pin-point sparkles at most.
- **Shot 03 / 04:** the moss cap on the hero rock reads matte against the glossy wet
  sand and the mirror puddle. That contrast in sheen is what makes "wet" legible.

---

## Summary of numbers for quick reference

| Material | Albedo (linear, avg) | Roughness | F0 |
|---|---|---|---|
| Grass mid-blade | 0.08, 0.15, 0.03 | 0.55–0.7 dry / 0.35–0.45 wet | 0.02–0.03, facing-masked |
| Stream bed at 20 cm | ≈ 0.06, 0.045, 0.025 | (surface) 0.03–0.14 | 0.02 |
| Puddle bed | 0.045, 0.048, 0.050 | (surface) 0.02–0.10 | 0.02 |
| Foam | 0.55, 0.57, 0.58 | 0.6 | 0.02 |
| Rim ground | 0.03, 0.028, 0.022 | 0.85–0.95 | 0.04 |
| Far canopy (impostor) | 0.045, 0.055, 0.045 | 0.8 | 0.03 |
| Moss dry / wet | 0.085, 0.13, 0.03 / 0.045, 0.085, 0.017 | 0.85–0.95 / 0.6–0.75 | 0.02–0.03 |
| Leaf litter wet | 0.09, 0.055, 0.025 | 0.35–0.5 (leaf tops) | 0.04 |
