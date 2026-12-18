# Gap review: how far `main` is from the target look

**Designer · 2026-12-18 · `main` @ f3a0b80** (grass rework merged).

**Frames:** WebGL path, `q=high`, `&freeze&t=30`, storyboard weather (rain 0.5–1.0, wet 0.75–1.0).
These are **the shipped look, with no grade mock-up**, so they show what a visitor sees today.
The cams are 5 storyboard v2 shots (02, 03, 05, 07, 08) plus 2 free cams: "rim", from the clearing looking
out at the forest edge, `?cam=1,1.6,2,-40,7,-35`; and "aerial", the shot 13 end, `?cam=-8,32,38,0,0,0`.

**References** are in ART_TARGETS, the RESEARCH_01 pillars (P1–P8) and refs. The Researcher is
collecting photo references for the same gaps; the gap numbers below are the shared index (D1–D10 in [RESEARCH_03](../research/RESEARCH_03_gaps.md), PR #13).

| 02 hero | 03 stream | 05 puddle |
|---|---|---|
| ![](frames/gap_02.jpg) | ![](frames/gap_03.jpg) | ![](frames/gap_05.jpg) |
| **07 gust (backlit)** | **08 under the oak** | **free: rim** |
| ![](frames/gap_07.jpg) | ![](frames/gap_08.jpg) | ![](frames/gap_free_rim.jpg) |
| **free: aerial** | | |
| ![](frames/gap_free_aerial.jpg) | | |

## The short version

The scene is **evenly lit, evenly coloured and evenly spaced**. Every frame sits in the same mid-grey band,
with no dark anchor, no light source you can feel, and no density gradient from open clearing to deep forest.
Individual assets are now decent (grass, puddle beds, pebbles), but the **lighting, the forest mass and the
water** are what make photos of rainy forests look real, and those are still missing.
Gaps 1–3 are about 70% of the "far from perfect" feeling.

## Ranked gaps

| # | Gap | Area | Seen in | Impact | Effort | Owner | Roadmap |
|---|-----|------|---------|--------|--------|-------|---------|
| 1 | Flat, sourceless light; no value structure | lighting / grade | all | ★★★★★ | M | Lead | 3.3, 4.1, new |
| 2 | Thin forest: lollipop trees on bare hills | trees / composition | 02, 03, 07, rim, aerial | ★★★★★ | L | Lead | 2.6, 1.3, new |
| 3 | Crowns read as cards; no inner-crown dark; no understory | trees / foliage | 02, 08, rim, aerial | ★★★★ | M–L | Lead (+ Blender) | 2.8, new |
| 4 | Stream has no water | water | 03, 05 | ★★★★ | M | Lead | 2.2 |
| 5 | Stream bed reads as beach sand | ground | 02, 03, 05 | ★★★ | S–M | Lead | new (2.4 sibling) |
| 6 | Puddles: dark stains, not mirrors | water | 03, 05 | ★★★ | M | Lead + QA | 2.3 |
| 7 | Rain barely reads; no rain-fog layer | rain / atmosphere | all | ★★★ | S–M | Lead | 4.3, new |
| 8 | Too clean: no debris, fallen branches, edge clutter | ground | 02, 03, 05, rim | ★★★ | M | Lead (Blender) | 2.4, 2.7 |
| 9 | Flat, open composition: few scale and framing elements | composition | 02, 03, 07 | ★★ | S | Designer → Lead | new |
| 10 | The sky is a flat white card | lighting / sky | 02, 03, 07, 08 | ★★ | S | Lead | 3.3 |

---

### 1. Flat, sourceless light; no value structure (lighting / grade)
- **What's wrong.** Every frame is mid-grey from top to bottom. The darkest values (under the trees, in the trunks)
  are only about 25–30% sRGB, and the brightest non-sky values (sand) are about 55%. There are no deep shadows under the canopy,
  no ambient occlusion at contact points (rocks, log, fern bases, tree roots), and no sense of where the light comes from.
  Fog lifts everything evenly, so nothing reads as near and nothing as deep.
- **Target (P2, P8; refs 4, 8, 10).** In real overcast forest light the **canopy is the light shield**. Under the
  trees, values go to about 5–10% sRGB, the open clearing sits at 40–55%, and the sky is at 85–95%. There should be 3–4 distinct value
  planes in every wide shot. Contact shadows and AO should darken all bases. A hint of directional skylight from the
  open sky direction should show on rounded forms (rocks, trunks).
- **Fix.**
  1. **Ship the grade presets (3.3)** with contrast and lift/gamma/gain. Overcast contrast 1.1, blacks at 0.
  2. **SSAO or GTAO** in the post pipeline (three r187 has `ao()` / GTAONode in TSL), at about 0.5 resolution, intensity 0.8.
  3. **Canopy sky-occlusion:** darken diffuse and IBL under the crowns using the rain collision height map
     (it already exists). Ambient × 0.35 under a full canopy.
  4. Lower the hemisphere and ambient fill, and lower the IBL environment intensity to about 0.6 in Overcast, so the shadows go deeper.
- **Owner:** Lead. **Done when:** the area under the oak in shot 08 reads near-black next to the lit clearing, and wide shots show 3–4 value planes.

### 2. Thin forest: lollipop trees on bare hills (trees / composition)
- **What's wrong.** Past the clearing, trees stand **evenly spaced, one trunk wide, on pale bare ground** that rises
  into a bald rim. You can see straight through the forest to grey hills. From above (aerial), the canopy is open
  with ground visible everywhere. It reads as a park, not a forest.
- **Target (P2; ref 4, Schönberger; ART_TARGETS §3).** A **closed dark wall** at the clearing edge. The first rows are
  dense, with overlapping crowns, saplings and bushes filling the gaps up to 3 m. Beyond them, 2–4 fog-paled silhouette layers, and no
  ground visible past about 30 m. The aerial view should show a closed canopy, with the clearing as an obvious hole.
- **Fix.**
  1. Tree count 120 → **400–600**: the inner ring as real trees, the outer ring as **impostors** (1.3).
  2. An **understory layer**: 2–4 m saplings and shrubs (ez-tree small presets or bush cards), about 1 per 6 m² in the 14–35 m ring.
  3. Rim ground: dark albedo `0.03, 0.028, 0.022` past 35 m (2.6), plus distance fog +0.006 past 40 m.
- **Owner:** Lead. **Done when:** from the rim cam no sky or ground is visible below about 12° elevation, and from the aerial cam the canopy is ≥ 85% closed outside the clearing.

### 3. Crowns read as cards; no inner-crown dark; no understory (trees / foliage)
- **What's wrong.** Crowns are flat clusters of identical bright leaf cards, the same mid-green inside and out.
  The oak (08) shows bare, smooth, grey "rib" branches with leaves only at the tips, and the trunks are uniformly smooth.
  There is no moss or lichen on the trunks, no wet darkening on the windward side, and no ivy.
- **Target (P4, P6; refs 5, 10).** The inner crown is dark (about 0.3× the outer leaves), the outer leaves are lit, and they glow
  yellow-green where backlit. Branches should be hidden by foliage mass. Bark should be rough, with wet streaks, a moss band at the base (0–1.5 m)
  and on the north/windward side, and with lichen patches.
- **Fix.**
  1. Crown AO: darken leaves by distance-to-crown-surface, which ez-tree gives through the spherical normal (2.8).
  2. Leaf translucency + wet sheen (2.8).
  3. Denser-looking crowns at the **same triangle count**: cluster leaf cards (several leaves per card) instead of ×1.5–2 more cards, which the Researcher estimates at +0.35–0.7 M alpha-tested tris, ≈ +0.4–0.8 ms (RESEARCH_03). Lower the leaf start fraction so inner branches get leaves.
  4. Trunk moss and lichen: a world-up and base-height mask in the bark material, reusing the moss texture. Albedo per ART_TARGETS §4.
- **Owner:** Lead (+ Blender for bark detail). **Done when:** in shot 08 the branches are mostly hidden, the crown underside is dark, and the trunk base is mossy.

### 4. The stream has no water (water)
- **What's wrong.** The "stream" is a sand channel with darker patches. Nothing flows and nothing reflects the tree line.
- **Target (P3; refs 2, 14; ART_TARGETS §2).** A tea-dark ribbon with clear amber edges, mirror reflections, flow, foam at rocks and rain rings.
- **Fix:** ROADMAP **2.2** as specified in ART_TARGETS §2 (flow map, absorption, foam, SSR mask). It also unblocks SM3 (shot 04).
- **Owner:** Lead. **Done when:** shots 03 and 10 meet ART_TARGETS §2 "done".

### 5. The stream bed reads as beach sand (ground)
- **What's wrong.** The bed is a wide expanse of pale, uniform, regularly rippled sand (about 140/255 sRGB in shot 03,
  even at `wet 0.75`), with sharp, clean edges into the grass. It reads as a dry beach or desert, not a forest creek.
- **Target (refs 2, 14).** A forest creek bed is **darker and mixed**: wet sand at linear **0.08–0.14**, about 90–110 sRGB on screen,
  silt patches, gravel bars, pebble clusters, drifted leaves and twigs in the low spots, and mossy, root-laced banks
  with an undercut. The ripples should be fainter and irregular (current-driven, not wind dunes).
- **Fix.**
  1. Sand albedo × 0.6, plus a silt/gravel layer in the splat, driven by `streamDist` and flow.
  2. Ripple normal strength × 0.5, rotated to follow the flow tangent.
  3. Leaf/twig decals or litter in the low spots of the bed (reuse the forest texture at 30% coverage).
  4. Soften the sand–grass edge with a 0.5–1 m mixed band (moss, sparse grass, litter).
- **Owner:** Lead. **Done when:** in shot 03 the bed reads as part of the forest, not a separate beach.

### 6. Puddles: dark stains, not mirrors (water)
- **What's wrong.** The puddle beds are now dark, but nothing is reflected, so they read as wet stains or holes.
- **Target (P3; refs 3, 11).** Inverted trunks and a bright sky in every puddle, broken by rings.
- **Fix:** 2.3, confirm that SSR works on both backends (QA). Fall back to an env-map reflection with a **tree-line silhouette**
  baked into the env (it already exists in `sky.js`), so off-screen reflections still show trunks. Later, a planar reflector for SM2.
- **Owner:** Lead + QA. **Done when:** shot 11 shows legible inverted trunks.

### 7. Rain barely reads; no rain-fog layer (rain / atmosphere)
- **What's wrong.** At rain 0.8–1.0, the streaks are faint and thin, and almost invisible against the bright sky and pale sand.
  There are no visible splashes on rocks, logs or leaves, and no drip lines from the canopy. The fog is uniform,
  with no denser rain curtain in the distance and no ground mist.
- **Target (P1; refs 1, 8, 9).** Rain reads as **bright streaks against dark backdrops** (trunks, crown undersides). Distant rain
  curtains should visibly hang in front of the rim, with splash mist at ground level (0–0.3 m) in heavy rain and drips falling off the crowns.
- **Fix.**
  1. Streak brightness by backdrop: the streaks render inside the scene pass, so they can't sample the scene colour. Instead, light them by **sky radiance along the view direction**, which is physically right (a drop refracts the sky). It gives bright-on-dark trunks and invisible-on-sky (RESEARCH_03).
  2. Veil intensity × 1.5 beyond 20 m, with a low-frequency curtain modulation (moving dark/light bands).
  3. Ground splash mist: a low height-fog band of 0.3 m that scales with rain (4.1).
  4. Canopy drips and splashes on props (4.3).
- **Owner:** Lead. **Done when:** shot 08 shows bright streaks against the trunk, and shot 02 shows moving rain curtains in front of the far trees.

### 8. Too clean: no debris, fallen branches or edge clutter (ground)
- **What's wrong.** The ground is a clean blend of 4 textures. There are no fallen branches, twigs, scattered leaves on the grass,
  stones in the grass or exposed roots, and only one log and a few stumps. The transitions are sharp, clean lines.
- **Target (refs 10, 2).** A real forest floor is **cluttered at every scale**: branches 0.5–3 m, twigs, leaf drifts against
  obstacles, exposed roots at the tree bases, saplings and seedlings.
- **Fix.**
  1. A Blender kit with 6 fallen branches, 3 root flares and 2 small logs (2.7).
  2. Scatter rules: branches 1 per 15 m² in the forest zone, 1 per 40 m² in the grass. Root flares at every tree base. Leaf drifts on the uphill side of props.
  3. Litter texture regeneration (2.4).
- **Owner:** Lead (Blender). **Done when:** no 5 × 5 m patch in the frames is free of clutter, except open sand and water.

### 9. Flat, open composition: few scale and framing elements (composition)
- **What's wrong.** The clearing is a wide, gently undulating bowl. The hero shots lack a **foreground frame** (02 has ferns, but
  03, 05 and 07 open straight onto empty middle distance), and few elements give scale (only the stumps and the log).
- **Target.** Each storyboard shot needs a dark foreground element (a trunk edge, fern or branch), a lit mid-ground subject and a fog-paled background.
- **Fix (no new tech):**
  1. Add a **second fallen log** across the stream near z ≈ −6, as a bridge (a composition anchor for shots 03, 04 and 10).
  2. A **boulder cluster** of 3 hero rocks at the stream bend.
  3. A dead snag (a bare standing trunk) at the clearing edge, silhouetted in 02 and 07.
  4. I will update the storyboard cams to frame through these once they are placed.
- **Owner:** Designer (positions) → Lead (placement). **Done when:** each of shots 02, 03, 05 and 07 has a foreground frame.

### 10. The sky is a flat white card (lighting / sky)
- **What's wrong.** The sky is near-white and uniform, with no visible cloud structure. It clips against the tree tops, and in the
  Overcast state there's no darker storm band.
- **Target (P8; ref 9).** A textured overcast: visible cloud bases, darker toward the zenith and the storm side, with a horizon at about 85% and not clipped.
- **Fix:** grade presets (3.3) plus a stronger cloud contrast in `sky.js` (cloud mix 0.62 → 0.45 darkening, and noise contrast ×1.5), with sky horizon radiance × 0.85.
- **Owner:** Lead. **Done when:** cloud shapes are visible in shots 02 and 07, and the tree tops don't sit on pure white.

---

## Suggested order

1. **Gap 1 (light/grade) + gap 10 (sky)**: the biggest change for the least work. Everything else is judged under the new light.
2. **Gap 2 (forest mass)** + gap 3 (crowns): turns the park into a forest.
3. **Gap 4 + 6 (water)** + gap 5 (bed): the core of the storyboard.
4. **Gap 7 (rain)**, gap 8 (clutter), gap 9 (composition anchors).

I'll re-shoot these 7 cams after each step, as a running before/after for the owner.
