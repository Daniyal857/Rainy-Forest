# Look sign-off: PR #11 grass rework (`feat/grass-rework` @ 0e7a710)

Judged against [ART_TARGETS §1](ART_TARGETS.md#1-grass-roadmap-31) and Storyboard v2 shots.

**Setup:**
- WebGL path, `q=high`, `&freeze&t=30`, Overcast grade mock-up, storyboard weather.
- "Before" is `main` @ 9bb6e2d at the same cams.

**Shot numbering is v2:** 05 puddle macro (bank grass), 06 moss and log (foreground blades),
07 the backlit gust. "Gust (v1 cam)" is the old down-looking gust camera, kept for the
back-face check. "Meadow" is a mid-distance view, `?cam=-12,2.5,20,0,0.3,6`.

| Cam | before (main) | after (PR #11) |
|---|---|---|
| 06 moss and log, near blades | ![](frames/grass_main_shot06.jpg) | ![](frames/grass_new_shot06.jpg) |
| 07 backlit gust | ![](frames/grass_main_shot07.jpg) | ![](frames/grass_new_shot07.jpg) |
| Gust, v1 cam `-8,1.0,12 → 0,0.6,6` | ![](frames/grass_main_gust_v1.jpg) | ![](frames/grass_new_gust_v1.jpg) |
| Meadow, mid-distance | ![](frames/grass_main_meadow.jpg) | ![](frames/grass_new_meadow.jpg) |
| 05 puddle macro (bank) | ![](frames/grass_main_shot05.jpg) | ![](frames/grass_new_shot05.jpg) |

## Verdicts

| Item | Verdict | Notes / numbers |
|---|---|---|
| **Colour** | **OK, with one small tweak** | The grey-blue sticks are gone: blades read green at every cam, and the grey-sheen fix works. The field is a little uniform and dark mid-green, and the tips barely lift. **Tweak:** `tip` `0.14, 0.22, 0.04` → **`0.17, 0.25, 0.05`**, and start the tip blend at **t 0.45** instead of 0.55, so the top third reads lighter. Keep root and mid as they are. |
| **Density / coverage** | **OK** | Meadow and gust cams: no bald ground in the grass zone at any distance. Mid-distance coverage is better than before. Shot 06 has large moss gaps between tufts. That is consistent with ART_TARGETS ("under 1.5 m, gaps between clumps are fine") and P4 (matte moss shows). **Optional:** moss-zone clump weight `w[1] * 0.07` → **0.12**, for a few more tufts along the log. |
| **Clump read** | **Tweak** | Clumps read clearly (5–15 blades), a big win. Near the camera (shot 06), though, they splay into flat **star/agave shapes**: the outward fan looks like 45–60° from vertical, against a target of 10–35°. **Tweak:** the outward-lean blend in `restA` (`outA` weight **0.7 → 0.45**), and/or cap the rest bend from vertical at **≤ 35°** (dead blades excepted). |
| **Droop** | **OK** | The tips bend naturally, and dead and long blades droop more. There is no rigid-stick look left. Recheck after the fan tweak, because a lower lean also reduces the flat look of the droop. |
| **Backlit glow (07)** | **Regress vs target, tweak** | There is no visible yellow-green glow against the sky. The blades read dark green, much like the front-lit ones. At the current values the emissive term adds about 0.02 against a lit albedo of about 0.08, too little to read. **Tweak:** translucency strength **0.3 → 0.9**, tint `0.20, 0.30, 0.04` → **`0.26, 0.36, 0.05`**, and keep the back-face ×1.4. Done means that in shot 07 the top 40% of blades against the sky reads as lighter than the blades below the horizon line. |
| **Gust-band back faces** | **Tweak (inconclusive in stills)** | At `wind 1.3` I can't see a lighter band in a still at either gust cam. A band needs the travelling front in frame, so a still can't prove it. The back-face lift ×(1.3, 1.25, 1.0) is too subtle to read even where the blades are flipped. **Tweak:** **×(1.55, 1.45, 1.05)**. Verify in motion, or with 2 freeze frames ~1 s apart (`t=30`, `t=31`) at the gust cam. |
| **Terrain `gAlb` tint** | **OK** | The gaps between clumps read as grassy soil, not litter, and the tint matches the blades. No change. |
| **Shot 05 bank** | **OK** | The bank grass is thinner at the sand edge than before. That is more natural, with no regression. |

## Sign-off

**Approve with tweaks.** Colour, coverage, droop and the soil tint meet ART_TARGETS §1.
Before shot 07 can be called done (P6 backlit glow), it needs the **translucency, clump fan and back-face** numbers
above. I'll re-shoot 06, 07 and the gust cam after the tweak commit.

---

## Re-shoot after the tweaks (`feat/grass-rework` @ f8d3ad5)

| Cam | 0e7a710 (first review) | f8d3ad5 (tweaks) |
|---|---|---|
| 06 moss and log | ![](frames/grass_new_shot06.jpg) | ![](frames/grass_f8d_shot06.jpg) |
| 07 backlit gust | ![](frames/grass_new_shot07.jpg) | ![](frames/grass_f8d_shot07.jpg) |

Gust cam, two freeze frames 1 s apart:

| `t=30` | `t=31` |
|---|---|
| ![](frames/grass_f8d_gust_t30.jpg) | ![](frames/grass_f8d_gust_t31.jpg) |

| Item | Verdict | Notes |
|---|---|---|
| Colour / tips | **OK** | The top third now lifts to a light yellow-green, and the field has value variation instead of a flat dark mid-green. |
| Clump fan | **OK** | The 35° cap works: clumps stand up as tufts, and the star/agave shapes are gone (shot 06). |
| Backlit glow (07) | **OK, meets P6** | Blades against the sky read clearly lighter and yellower than the ones below the horizon line. |
| Gust back faces | **OK** | Lighter undersides now read across the field, and the t30 → t31 pair shows the pattern shifting. The band is best judged in motion on the preview. |
| Moss-zone tufts | **OK** | There are a few more tufts along the log, and the moss still dominates (P4). |
| **Minor, non-blocking** | **Nit** | A few flipped blades go **near-white/silvery** (shot 06, right clump; some at the gust cam): back-face lift plus emissive pushes them past the yellow-green. If you touch it again, use back-face multiplier **×(1.5, 1.45, 0.85)** (less blue) and back-face emissive **×1.4 → ×1.2**. |

**Final verdict: signed off.** PR #11 meets ART_TARGETS §1 at storyboard shots 05, 06 and 07. The nit above is optional.
