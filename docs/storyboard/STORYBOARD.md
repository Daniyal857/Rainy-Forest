# Rainy Forest: cinematic flythrough storyboard (ROADMAP 6.1 + 6.3)

**Runtime:** 86 s, 11 shots, one continuous weather arc:
*drizzle → downpour → storm with lightning → clearing with sun breaks.*

**Story:** we drop out of the mist into a forest clearing and get close to the
small wet things (sand, puddles, moss). Then the wind picks up and the storm
arrives over the trees. Lightning hits, the storm moves off downstream, and
the clearing is left shining in thin sunlight. The camera pulls out to the title.

Key frames are in `frames/shotNN.jpg` (960×540, `q=high`, WebGL path). They were
rendered with this doc's weather values and a **mock-up of the grade presets**
from [`GRADES.md`](GRADES.md), applied at runtime by changing the existing
uniforms. Saturation and lift/gamma/gain are not uniforms yet, so the frames
show only the exposure, fog, sky, light and bloom part of each grade.

## Conventions (for the `?tour` camera rail, ROADMAP 6.2)

- **Cameras** use the `?cam=x,y,z,tx,ty,tz` format (world metres, y up). Each
  shot has a **start** and an **end** pose. Interpolate the position and the
  target separately, using the shot's easing. Do not slerp the orientation,
  because target interpolation keeps the subject framed.
- **Easing names:** `linear`, `inOutSine`, `inOutCubic`, `outCubic`, `inCubic`.
- **FOV** is the vertical `PerspectiveCamera.fov` in degrees. Lerp it when start ≠ end.
  The current default is 50.
- **Weather values** use the units of the existing URL params: `rain` 0–1,
  `wind` 0–1.5, `wet` 0–1, and `fog` as density 0–0.06 (default 0.012, **not** 0–1).
  Values ramp linearly across a shot unless a shot says otherwise. The exact
  keys are in the weather timeline below.
- **Rail mode must bypass OrbitControls limits.** `maxDistance = 45` and
  `maxPolarAngle = 0.53π` silently move the camera: shot 1 and shot 11 start
  more than 45 m from their target, and shot 7 looks upward. In tour mode,
  disable controls (or lift the limits) and drive `camera.position` plus
  `camera.lookAt(target)` directly. Keep the existing "stay above the ground"
  clamp (`heightAt + 0.6`), but make it soft (lerped) so it doesn't pop.
- **Lightning** must be scriptable: `lightning.enabled = false` during the tour,
  and `lightning.strike(t)` is called at the scripted times. The random
  scheduler stays off until the tour ends.
- Cuts are hard cuts unless marked **dissolve** (0.6 s cross-fade). A dip (`dip`)
  is a 0.4 s fade to black or to fog colour and back.

## Shot list

| # | Time | Dur | Shot | Showcases | Grade |
|---|------|-----|------|-----------|-------|
| 01 | 0:00 | 8 s | Descent through the mist | fog layers, tree line, rain veils | Overcast |
| 02 | 0:08 | 8 s | Into the clearing | hero trees, grass, ferns, depth | Overcast |
| 03 | 0:16 | 7 s | The stream bed | wet sand ripples, pebbles, rocks | Overcast |
| 04 | 0:23 | 7 s | Puddle macro | rain-ring ripples, SSR, splash crowns | Overcast |
| 05 | 0:30 | 7 s | Moss and the fallen log | moss, bark, fern, mushrooms | Overcast |
| 06 | 0:37 | 7 s | Gust through the grass | gust front rolling through grass, then trees | Overcast → Dusk |
| 07 | 0:44 | 6 s | Under the oak | tree sway, leaf flutter, dry patch under canopy | Dusk storm |
| 08 | 0:50 | 9 s | Lightning | flash on clouds and wet surfaces, thunder | Dusk storm |
| 09 | 0:59 | 9 s | The storm moves on | rain easing, fog lifting downstream | Dusk → After rain |
| 10 | 1:08 | 8 s | Puddle mirror | calm reflective puddles, drips, glints | After rain |
| 11 | 1:16 | 10 s | Pull-out and title | the whole clearing, title card | After rain |

---

### Shot 01: Descent through the mist (0:00–0:08, 8 s)
![shot01](frames/shot01.jpg)

- **Purpose:** establishing shot. Layered fog over the canopy, the stream showing
  through the trees, and drizzle veils against the distance.
- **Camera:** a crane that descends and moves forward over the trees toward the clearing.
  - start `?cam=-26,34,52,0,0,0`
  - end `?cam=-14,9,24,0,1.5,0` (see `frames/shot01_end.jpg`)
  - easing `inOutSine`, FOV 50 → 50. The target rises 0 → 1.5, so the tilt eases from looking down to the horizon.
- **Weather:** `rain=0.25 wind=0.35 wet=0.55 fog=0.018`. Fog density eases 0.022 → 0.018 during the shot, so the scene "clears" as we arrive.
- **Mood / grade:** Overcast, soft and grey-green, with 2 s of exposure fade-in from black.
- **Audio:** fade in from silence over 3 s: soft rain hiss and distant wind. This assumes sound was unlocked by the Start click (GRADES.md → landing UI). If it wasn't, the film plays silently and shows the unmute pill.
- **Transition:** continuous move into 02 (a dissolve if the rail can't make the two moves seamless).

### Shot 02: Into the clearing (0:08–0:16, 8 s)
![shot02](frames/shot02.jpg)

- **Purpose:** the "hero" view, close to the app's default camera: the oak on the left,
  the stream curving through the middle and a fern in the foreground. Depth from fog.
- **Camera:** a slow dolly forward at standing height.
  - start `?cam=-6,3,20,1,1,0`
  - end `?cam=-3,2,12,1,1,0`
  - easing `linear` (it continues the crane's speed), FOV 45.
- **Weather:** `rain 0.25→0.35, wind 0.35→0.45, wet 0.55→0.6, fog 0.018→0.015`.
- **Mood / grade:** Overcast.
- **Audio:** the rain body rises a little. One close drip at 0:12.
- **Transition:** hard cut on a gust.

### Shot 03: The stream bed (0:16–0:23, 7 s)
![shot03](frames/shot03.jpg)

- **Purpose:** wet sand. The ripple texture, darkened porous sand, pebbles, the hero rock
  and the first puddles in the bed.
- **Camera:** a low track along the stream, downstream (−z), looking ahead.
  - start `?cam=4.5,1.3,8,3,0,-6`
  - end `?cam=4.5,1.1,2,3,0,-6`
  - easing `inOutSine`, FOV 50.
- **Weather:** `rain 0.35→0.55, wind 0.5, wet 0.6→0.75, fog 0.013`.
- **Mood / grade:** Overcast. The sand should read as darkening as wetness rises within the shot.
- **Audio:** the rain gets heavier and drops patter on the sand (the drip layer gets denser).
- **Transition:** match cut down to puddle level.

### Shot 04: Puddle macro (0:23–0:30, 7 s)
![shot04](frames/shot04.jpg)

- **Purpose:** the signature detail: rain rings on puddles, SSR reflections of the
  trees and splash crowns.
- **Camera:** a very low, slow push-in toward the puddle by the hero rock.
  - start `?cam=2.6,0.7,4.2,3.4,0,0.5`
  - end `?cam=2.9,0.65,3.2,3.4,0,0.5`
  - easing `outCubic`, FOV 35 (longer lens for compression). Optional DOF (ROADMAP 5.4): focus 2.5 m, f/2.8.
- **Weather:** `rain 0.55→0.8, wind 0.5, wet 0.75→0.9, fog 0.012`.
- **Mood / grade:** Overcast. Bloom can rise to 0.35 for glints on the ripples.
- **Audio:** close-up splash detail. Pan the drips toward the puddle.
- **Transition:** hard cut.

### Shot 05: Moss and the fallen log (0:30–0:37, 7 s)
![shot05](frames/shot05.jpg)

- **Purpose:** texture richness: the moss bed, the bark on the log, ferns, mushrooms and grass blades in the foreground.
- **Camera:** a slider move parallel to the log, 2.2 m off its axis.
  - start `?cam=-7.36,1.0,5.41,-7.5,0.4,2.9`
  - end `?cam=-3.96,1.0,3.33,-5.5,0.4,1.7`
  - easing `inOutSine`, FOV 40.
- **Weather:** `rain 0.8→0.9, wind 0.5→0.6, wet 0.9→0.95, fog 0.012`.
- **Mood / grade:** Overcast, with greens a bit richer. In the GRADES model this is local saturation, not a separate preset.
- **Audio:** rain on wood: a mid-frequency patter (new layer, optional).
- **Transition:** hard cut when the gust hits the grass.

### Shot 06: Gust through the grass (0:37–0:44, 7 s)
![shot06](frames/shot06.jpg)

- **Purpose:** the shared wind field. A gust front rolls visibly across the grass
  toward the camera and then reaches the trees behind.
- **Camera:** a low lateral truck, grass height to knee height, then a slight rise.
  - start `?cam=-8,1.0,12,0,0.6,6`
  - end `?cam=-5,1.2,12.5,2,0.8,5`
  - easing `linear`, FOV 45.
- **Weather:** `rain 0.9, wind 0.6→1.3` (ramp over the first 3 s), `wet 1.0, fog 0.012→0.014`.
  Set `gustSpeed` to 7 for this shot so the front is easy to read.
- **Mood / grade:** Overcast blends into Dusk storm over the last 2 s (the sky darkens as the front arrives).
- **Audio:** a big wind swell that follows the gust, plus a leaf rustle.
- **Transition:** hard cut.

### Shot 07: Under the oak (0:44–0:50, 6 s)
![shot07](frames/shot07.jpg)

- **Purpose:** tree motion (trunk bend, branch sway, leaf flutter) and the dry
  rain shadow under the canopy. Mushrooms at the base of the trunk.
- **Camera:** a tilt up from the trunk base into the crown, with the position fixed.
  - start `?cam=-7,1.4,-3.5,-9.5,2,-6`
  - end `?cam=-7,1.4,-3.5,-9.5,10,-6`
  - easing `inOutCubic`, FOV 60 (wide, for the scale of the crown).
- **Weather:** `rain 1.0, wind 1.2, wet 1.0, fog 0.016`.
- **Mood / grade:** Dusk storm: dark, cool and moody. The crown silhouettes against the brighter cloud.
- **Audio:** a creaking trunk (optional), heavy rain on leaves, and the first distant thunder roll at 0:48 (no flash; it is far away).
- **Transition:** hard cut on the flash.

### Shot 08: Lightning (0:50–0:59, 9 s)
![shot08](frames/shot08.jpg)

- **Purpose:** the climax. The lightning lights the cloud bases, a cold flash
  falls across wet sand and puddles, and thunder follows.
- **Camera:** a near-locked-off wide view from the south bank, looking upstream. Only a slow drift (adds tension).
  - start `?cam=8,2,18,-2,3,-10`
  - end `?cam=7,2.2,16,-2,3,-10`
  - easing `linear`, FOV 40.
- **Weather:** `rain 1.0, wind 1.1, wet 1.0, fog 0.02`.
  **Scripted strikes:** `strike()` at **0:52.0** (close, distance 0.4) and **0:56.5** (far, distance 0.8).
- **Mood / grade:** Dusk storm. Bloom 0.45 so the flash blooms, and veil 1.5.
- **Audio:** a crack and thunder from the close strike 0.3 s after it, and a long rumble from the far one.
- **Transition:** **dissolve** (0.6 s).

### Shot 09: The storm moves on (0:59–1:08, 9 s)
![shot09](frames/shot09.jpg)

- **Purpose:** release. A view down the length of the stream as the rain thins and the fog lifts.
- **Camera:** a rising crane, back down the stream looking up toward the clearing.
  - start `?cam=2,2.2,-22,3,0.5,4`
  - end `?cam=3,3.5,-14,3,0.5,4`
  - easing `inOutSine`, FOV 50.
- **Weather:** `rain 1.0→0.3, wind 1.0→0.5, wet 1.0, fog 0.02→0.012`.
- **Mood / grade:** blend Dusk storm → After rain over the full 9 s. The sun's intensity ramps last.
- **Audio:** the rain hiss fades out, wind settles, and one last far rumble at 1:02.
- **Transition:** hard cut.

### Shot 10: Puddle mirror (1:08–1:16, 8 s)
![shot10](frames/shot10.jpg)

- **Purpose:** payoff. The puddles are now calm mirrors (only occasional drip rings),
  the sand is still dark and wet, and the sun glints off the water.
- **Camera:** the "puddles" camera, pushing down and in slowly.
  - start `?cam=2.2,1.15,6.5,3.6,0.2,-2`
  - end `?cam=2.0,0.8,5.5,3.6,0.2,-2`
  - easing `outCubic`, FOV 45.
- **Weather:** `rain 0.03, wind 0.25, wet 0.9, fog 0.008`.
- **Mood / grade:** After rain: warm, slightly lifted, sun breaks.
- **Audio:** sparse drips from the canopy and birdsong (optional new layer). The stillness is the point.
- **Transition:** hard cut.

### Shot 11: Pull-out and title (1:16–1:26, 10 s)
![shot11](frames/shot11.jpg)

- **Purpose:** the outro. The camera rises out of the clearing to above the canopy and shows the whole scene.
- **Camera:** a long crane up and back.
  - start `?cam=-4.5,2.6,15.5,0,1,0` (the app's default view)
  - end `?cam=-8,32,38,0,0,0`
  - easing `inOutCubic`, FOV 50.
- **Weather:** `rain 0.03, wind 0.2, wet 0.85, fog 0.008→0.012`.
- **Mood / grade:** After rain.
- **Audio:** the ambience settles and holds. No music.
- **Transition:** the title card (see the GRADES.md landing UI, "tour end" state) fades in at 1:20.
  At 1:26, **hand control to the user**: OrbitControls are re-enabled from the end pose
  (clamped back into range over 1.5 s), and the random lightning scheduler comes back on.

---

## Weather timeline (ROADMAP 6.3)

The tour plays this timeline. Outside the tour, the same keys can drive a
free-running **weather cycle** (`?cycle`, looping, with the time scaled ×4
so a full cycle takes about 6 min).

The keys are (time, value) pairs, linearly interpolated. `grade` is a blend weight
between presets: 0 = Overcast, 1 = Dusk storm, 2 = After rain. It lerps every
grade parameter between neighbouring presets.

> **Units:** `fog` is the real `atmosphere.fogDensity` (exponential height-fog density, range
> 0–0.06, default 0.012), the same as the `?fog=` URL param. It is **not** normalised to 0–1, so
> don't rescale it. `wind` is 0–1.5 and `rain` and `wet` are 0–1.

| t (s) | rain | wind | wet | fog | gustSpeed | grade | event |
|------:|-----:|-----:|----:|----:|----------:|------:|-------|
| 0     | 0.25 | 0.35 | 0.55 | 0.022 | 5 | 0 (Overcast) | exposure fades in from black (0–2 s) |
| 8     | 0.25 | 0.35 | 0.55 | 0.018 | 5 | 0 | |
| 16    | 0.35 | 0.45 | 0.60 | 0.015 | 5 | 0 | |
| 23    | 0.55 | 0.50 | 0.75 | 0.013 | 5 | 0 | |
| 30    | 0.80 | 0.50 | 0.90 | 0.012 | 5 | 0 | |
| 37    | 0.90 | 0.60 | 0.95 | 0.012 | 7 | 0 | gust front |
| 40    | 0.90 | 1.30 | 1.00 | 0.013 | 7 | 0 | |
| 42    | 0.95 | 1.25 | 1.00 | 0.014 | 6 | 0 | |
| 44    | 1.00 | 1.20 | 1.00 | 0.016 | 5 | 1 (Dusk) | |
| 48    | 1.00 | 1.15 | 1.00 | 0.018 | 5 | 1 | distant thunder only (`ambience.thunder(1.0)`) |
| 52    | 1.00 | 1.10 | 1.00 | 0.020 | 5 | 1 | **strike, distance 0.4** |
| 56.5  | 1.00 | 1.10 | 1.00 | 0.020 | 5 | 1 | **strike, distance 0.8** |
| 59    | 1.00 | 1.00 | 1.00 | 0.020 | 5 | 1 | |
| 62    | 0.75 | 0.85 | 1.00 | 0.018 | 5 | 1.3 | far rumble (`ambience.thunder(1.0)`) |
| 68    | 0.30 | 0.50 | 1.00 | 0.012 | 5 | 2 (After rain) | |
| 72    | 0.03 | 0.25 | 0.92 | 0.008 | 4 | 2 | |
| 86    | 0.03 | 0.20 | 0.85 | 0.012 | 4 | 2 | tour ends, user takes control |

Notes for implementation:
- **Wetness:** the tour sets `wet` explicitly (`ui.autoWet = false`). The existing
  auto-wet lag (soak 0.08, dry 0.025) is too slow for an 86 s film, because the
  sand would barely dry. In the free-running `?cycle`, keep `autoWet` and let the
  physics lag happen.
- **Rain particles vs. veils:** below `rain 0.1`, set `post.params.veil` to 0
  (After rain does this). Otherwise faint veils remain over distant trees in sunshine.
- **Grade blend:** blend every grade parameter (including sky and fog colours),
  not only post. The grade change has to read in the sky first.
- **Sun direction for "After rain":** optional. Lowering the sun (for example
  `sun offset (-40, 22, -10)` instead of `(-30, 50, -18)`) gives longer shadows
  and a stronger "sun breaks" feeling. This is a code change in `main.js`, so it
  is left to the Lead.
- A `weather.js` module is the natural home: `export const timeline = [...]` and
  `sampleTimeline(t)`, returning `{rain, wind, wet, fog, gustSpeed, grade}`.

---

## Visual issues spotted

I found these while scouting (WebGL path at `q=low` and `q=high`, `main` at 9811802).
They are ordered by how much they hurt the shots above.

1. **Puddles read as muddy brown smudges**, not water (shots 03, 04, 10). They show
   no visible sky or tree reflection in the WebGL path. **Update:** PR #2 (1081dfc) removes the mud
   tint and makes the bed see-through. It is better, but it doesn't read as a mirror yet from
   the storyboard cams; see [ART_TARGETS.md §0.1](ART_TARGETS.md). Shots 04 and 10 depend on it.
2. **Leaf-litter texture is far too large and tiles visibly.** The individual
   leaves are about 30–40 cm long, flat and cartoon-like, and the hex repetition shows
   in low shots (scout views at the oak base and the west grass). Recommend
   roughly a 3× smaller texel scale for the forest layer, plus darker and more varied
   albedo. **Update:** measured on PR #2, the leaves
   are 17–42 cm (scale 0.15). The target is 5–12 cm, so the scale should be ≈ 0.50, or the texture
   regenerated with smaller leaves; see [ART_TARGETS.md §0.2](ART_TARGETS.md).
3. **Grass blades read as dark grey-blue sticks** from many angles, especially at
   `q=low` where they are sparse isolated spikes. They need a green transmission or
   backface term, a lighter tip colour, curvature and clumping (ROADMAP 3.1). Shot 06
   depends on it.
4. **The stream has no water**: just sand with darker patches (ROADMAP 2.3). Shots 03
   and 09 would benefit most.
5. **Bald rim beyond the forest.** Past about 45 m the terrain bowl rises into bare,
   pale ground visible between the trunks, so the tree line looks thin and
   "lollipop-like" (evenly spaced trunks against bare ground). Fix ideas: denser
   distant trees or impostors (1.3), darker forest-floor albedo on the rim, or
   more fog with height falloff in the distance. Visible in shots 02, 03, 08 and 10.
6. **Wet moss is too glossy and too uniform.** Next to the log it looks like
   wet plastic, with pale whitish specular patches. Moss should stay rough even when
   wet (porosity is high, but the water soaks in rather than forming a film), so
   recommend a film cap of about 0.4 for moss in `wetSurface`.
7. **The fallen log is a uniform green cylinder.** It has no end caps visible from
   the side, the moss is uniform, and it lacks a broken end or bark breakup (4.2). It
   is the hero of shot 05.
8. **Rocks are faceted, with a flat green moss cap** (4.1). The silhouette faceting
   shows clearly at shot 03 and 04 distances.
9. **The sky is flat and too bright at the horizon** for a storm. Cloud structure is
   barely visible, and in Overcast the horizon is close to white. The Dusk storm preset
   helps, but the cloud deck needs more contrast and lower, darker bases.
10. **Raindrops are almost invisible in stills and slow frames.** Streaks are
    thin and low-contrast against the bright sky. That is fine in motion, but the 3D
    drops could be about 1.5× brighter against dark backgrounds (trees). Veils carry
    the effect at distance.
11. **Bright white blown-out patches on wet sand** at grazing angles (high wide
    views over the bed). They look like specular from the overcast sky with too
    low a roughness. Clamp the film roughness to at least 0.08.
12. **Ferns are very dark** with no translucency. They read as black silhouettes
    against the grass.
13. **Engine note:** the grade's saturation, tint, lift/gamma/gain and vignette are
    hard-coded in `post.js`. The IBL environment map is baked from constants in
    `sky.js`, so it doesn't follow `skyTop` or `skyHorizon`. A Dusk grade therefore
    still has bright overcast reflections and ambient light. See GRADES.md → "Code changes
    needed".
14. **Engine note:** the GUI `exposure` slider drives `renderer.toneMappingExposure`,
    while the `post.params.exposure` uniform is unused by the GUI. There are two
    exposure controls; presets should use one (see GRADES.md).
15. **Engine note:** OrbitControls limits (`maxDistance 45`, `maxPolarAngle 0.53π`)
    clamp `?cam=` poses silently. A `?cam=` URL beyond 45 m from its target renders a
    different view than it asks for, which also matters for QA's regression cameras.
