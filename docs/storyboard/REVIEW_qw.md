# Look review: PR #6 `feat/quick-wins` (34de846)

These frames were rendered with the WebGL path, `q=high`, `&freeze&t=20`, and the storyboard weather and Overcast grade values.
The "main" column is `origin/main` (fbf5a8c, which already includes PR #2) at the same cameras, rendered with `&t=20` and without freeze.

| Cam | main (before) | quick-wins |
|---|---|---|
| 03 stream bed | ![](frames/qw_main_shot03.jpg) | ![](frames/qw_shot03.jpg) |
| 04 puddle macro | ![](frames/qw_main_shot04.jpg) | ![](frames/qw_shot04.jpg) |
| 10 puddle mirror | ![](frames/qw_main_shot10.jpg) | ![](frames/qw_shot10.jpg) |
| litter, top-down at 1.5 m (2.6 mm/px) / oblique | ![](frames/qw_litter_top.jpg) | ![](frames/qw_litter_oblique.jpg) |

## Verdicts

| Item | Verdict | Notes |
|---|---|---|
| Low-poly pebbles (80-tri icospheres) | **OK, with one tweak** | There is no silhouette loss at the cam 03/04/10 distances, and pebbles read the same as before. Tweak: pebbles still use the mossy rock material, so in the bed they show as **green blobs**. Stream-bed pebbles should be bare stone: moss amount 0 for pebbles within 3 m of the stream, albedo dry `0.12, 0.11, 0.095`, wet `0.05, 0.047, 0.042` (linear), wet roughness 0.25. |
| Grass soil sharing the forest-floor taps | **OK** | Shot 03 and 10 banks match main pixel for pixel to the eye, because grass covers the soil. Watch out for one thing: with identical taps, the grass→forest boundary now has the same leaf pattern on both sides. It is invisible from the storyboard cams, but it may show from the top-down cam. |
| Litter scale 0.45 (PR #2) | **OK on scale, tweak on colour** | Measured leaves are about 25–50 px at 2.6 mm/px, so **6.5–13 cm**. That is on target. It still reads pale and dry at `wet 0.9`: wet litter should be linear 0.04–0.12 (`0.09, 0.055, 0.025`), as in ART_TARGETS §0.2. This is already scheduled with 3.1. |
| Puddles (PR #2 + 4c9b5fc) | **OK** | Shot 04/10 are unchanged from main. They have a dark, cool bed, a see-through rim and rings. Still open: SSR tree reflections (with QA). |
| Overall regressions | **None** found in look. | |

## Test-harness finding (not a look regression)

`?freeze&t=20` makes the `Lightning` scheduler fire at once, because `next = 6 + rand·8 < t`. Under freeze the
flash then lasts about 60 *rendered* frames instead of about 1 s. In SwiftShader at about 1–2 fps, that is tens of
seconds of washed-out, foggy frames. The first quick-wins shot 03 capture, and a re-capture 40 s later, were
both hit (the haze in the table above). Shot 04 after that is clean. **Suggestion:** under `?freeze`, set
`lightning.next = t + 9` at start, or disable random lightning entirely unless `&lightning` is passed.
Otherwise QA baselines at `t > 6` are nondeterministic in brightness unless `Math.random` is seeded.
