# Rainy Forest: cinematic flythrough storyboard **v2** (ROADMAP 3.5, 3.1, 3.2)

**Runtime:** 90 s, 13 shots, one continuous weather arc:
*drizzle → downpour → storm with lightning → clearing with sun breaks.*

**What changed from v1 (86 s, 11 shots):**
- Folded in the 3 approved **signature moments** from
  [`docs/research/RESEARCH_01.md`](../research/RESEARCH_01.md) §A.3:
  - **SM1 "Lightning reveal"** replaces the old shot 08 (now shot 09, 10 s).
  - **SM2 "Through the mirror"** is a new shot 12, a transition from the puddle into the crane-out.
  - **SM3 "The leaf on the stream"** is a new shot 04, 8 s.
- Applied the 8 **look pillars** (§A.2). Every shot names the pillars it serves,
  and several cameras were re-aimed for them:
  - shot 07 now looks toward the bright sky so the grass is backlit (P6);
  - shot 08 frames the rain against the dark trunk and crown (P1).
- Trimmed shots 01, 02, 03, 05, 06, 10, 11 and 13 by 1–2 s each to stay at 90 s.
- Every shot lists its **dependencies** on ROADMAP M2–M4 items, so the Lead can see
  which shots are shootable today and which wait for features.
- Shots whose key idea needs a feature that doesn't exist yet have a **written
  frame description**. Where I could, I added a **blocking frame**: today's
  render at the final camera, so the framing is fixed even though the look isn't there yet.

**Story:** we drop out of the mist into a forest clearing and follow a single leaf
down the stream. We get close to the small wet things: puddles, moss, grass.
The wind arrives, then the storm. Lightning briefly reveals the whole forest in
one cold flash. The storm moves off, the clearing shines, and the camera sinks
into a puddle's reflection and comes out above the real canopy, ending on the title.

**Frames:** `frames/v2_shotNN*.jpg`, 960×540, `q=high`, rendered on `main` @ f2e0e2c
with `&webgl&freeze&t=30`, this doc's weather values, and the runtime grade mock-up
from [`GRADES.md`](GRADES.md) (exposure, fog, sky, sun and bloom only; no
saturation or lift/gamma/gain yet). v1 frames (`frames/shotNN.jpg`) stay for comparison.

## Look pillars → shots (RESEARCH_01 §A.2)

| Pillar | Shots that carry it |
|---|---|
| P1 Rain is lit by contrast (bright streaks against dark backdrops) | 02, 08, 09 |
| P2 Depth comes in fog planes (3–4 value steps, no bare far ground) | 01, 02, 10, 13 |
| P3 Dark water, bright sky (water is a mirror because it's dark below) | 03, 04, 05, 11, 12 |
| P4 Wet means a highlight line, not a coat of gloss (matte moss) | 05, 06 |
| P5 You can watch the wind travel (a gust is one event) | 07, 08 |
| P6 Backlit green glow (leaves, grass and ferns glow, never black) | 07, 08, 13 |
| P7 Nothing is ever still (drips, rings, flutter, the leaf) | 04, 11, 12 |
| P8 Storm light lives in the clouds; the sun returns warm and low | 09, 10, 11 |

## Conventions (for the `?tour` camera rail, ROADMAP 3.1)

- **Cameras** use the `?cam=x,y,z,tx,ty,tz` format (world metres, y up). Each
  shot has a **start** and an **end** pose. Interpolate position and target
  separately with the shot's easing; don't slerp orientation. Some shots add
  mid keys. Interpolate those with a Catmull-Rom spline through the keys, with
  easing applied to the overall shot time.
- **Easing names:** `linear`, `inOutSine`, `inOutCubic`, `outCubic`, `inCubic`.
- **FOV** is the vertical `PerspectiveCamera.fov` in degrees. Lerp it when start ≠ end.
- **Weather values** use the URL param units: `rain` 0–1, `wind` 0–1.5, `wet` 0–1,
  and `fog` as **real density** 0–0.06 (default 0.012). The exact keys are in the timeline below.
- **Camera limits:** per the Lead's decision, the tour drives the camera directly, with
  OrbitControls off, and `?cam` skips `maxDistance` and `maxPolarAngle`. The ground clamp stays
  (`heightAt + 0.6`, made soft) **except** in shots 04, 05 and 12, which need
  `heightAt + 0.2`. Allow a per-shot `minClearance` in the shot data.
- **Exposure** is now keyed per shot (SM1 needs it). It is an `exposure` key in the
  timeline, multiplied into `post.params.exposure` on top of the grade.
- **Lightning:** the random scheduler is off during the tour, and scripted
  `strike(t, distance)` happens at the timeline times. The `?freeze` rule (no random
  lightning unless `&lightning`) already matches this.
- Cuts are hard cuts unless marked **dissolve** (0.6 s) or **ripple-dissolve** (SM2, below).

## Shot list

**Ready** means it is shootable on `main` today with the right look. **Partial**
means it is shootable but the look depends on an M2 item. **Blocked** means the key
idea needs a missing feature, so the shot has a written frame description.

| # | Time | Dur | Shot | Pillars | Depends on (ROADMAP) | Status |
|---|------|-----|------|---------|----------------------|--------|
| 01 | 0:00 | 7 s | Descent through the mist | P2 | 2.6 far rim, 4.1 height fog | Partial |
| 02 | 0:07 | 6 s | Into the clearing | P1, P2 | 2.1 grass, 2.6 | Partial |
| 03 | 0:13 | 6 s | The stream bed | P3 | **2.2 stream water** | Partial |
| 04 | 0:19 | 8 s | **SM3 The leaf on the stream** | P3, P7 | **2.2 flow field + floating leaf**, 3.1 | **Blocked** |
| 05 | 0:27 | 6 s | Puddle macro | P3 | 2.3 SSR/puddles | Partial |
| 06 | 0:33 | 6 s | Moss and the fallen log | P4 | 2.5 wet moss, 2.7 | Partial |
| 07 | 0:39 | 7 s | Gust through the grass, backlit | P5, P6 | **2.1 grass**, 2.8 | Partial |
| 08 | 0:46 | 6 s | Under the oak: rain against the dark | P1, P5, P6 | 2.8 leaves, 4.3 canopy drips | Ready (look improves with 2.8) |
| 09 | 0:52 | 10 s | **SM1 Lightning reveal** | P1, P8 | **3.2 exposure keys**, **4.2 cloud lightning + wet flash**, 2.3 SSR, 4.4 lens drops (optional) | Partial |
| 10 | 1:02 | 8 s | The storm moves on | P2, P8 | 2.2, 3.3 grade blend, 4.1 | Partial |
| 11 | 1:10 | 6 s | Puddle mirror | P3, P7, P8 | 2.3, 3.3, 4.3 drips | Partial |
| 12 | 1:16 | 5 s | **SM2 Through the mirror** | P3, P7 | **2.3 + a planar reflector on the hero puddle**, 3.1 ripple-dissolve | **Blocked** |
| 13 | 1:21 | 9 s | Rise above the canopy, title | P2, P6 | 2.6, 1.3 impostors, 3.4 title card | Partial |

All shots also depend on **3.1** (`?tour`) and **3.2** (weather timeline).

---
### Shot 01: Descent through the mist (0:00–0:07, 7 s)
![](frames/v2_shot01.jpg)
- **Purpose:** establishing shot. Four fog planes over the canopy (P2), with the stream showing through.
- **Camera:** start `?cam=-26,34,52,0,0,0` → end `?cam=-14,9,24,0,1.5,0`, `inOutSine`, FOV 50.
- **Weather:** `rain 0.25, wind 0.35, wet 0.55, fog 0.022→0.018`. Overcast. Exposure fades in from black over 0–2 s.
- **v2 note:** silhouette values should step about 0.35 / 0.65 / 0.85 × fog colour at 25 / 50 / 75 m
  (ART_TARGETS §3). No bald rim may show (2.6).
- **Audio:** fade in from silence over 3 s: rain hiss and distant wind. **Transition:** continuous move into 02.

### Shot 02: Into the clearing (0:07–0:13, 6 s)
![](frames/v2_shot02.jpg)
- **Purpose:** the hero view. Drizzle streaks read against the dark oak crown on the left (P1), with fog planes behind (P2).
- **Camera:** start `?cam=-6,3,20,1,1,0` → end `?cam=-3,2,12,1,1,0`, `linear`, FOV 45.
- **Weather:** `rain 0.25→0.35, wind 0.35→0.45, wet 0.55→0.6, fog 0.018→0.015`. Overcast.
- **Audio:** the rain body rises, with one close drip at 0:10. **Transition:** hard cut.

### Shot 03: The stream bed (0:13–0:19, 6 s)
![](frames/v2_shot03.jpg)
- **Purpose:** wet sand, with the stream as dark water over the bed (P3). It sets up shot 04.
- **Camera:** start `?cam=4.5,1.3,8,3,0,-6` → end `?cam=4.5,1.1,2,3,0,-6`, `inOutSine`, FOV 50.
- **Weather:** `rain 0.35→0.5, wind 0.5, wet 0.6→0.75, fog 0.013`. Overcast.
- **Depends:** 2.2. Today the bed is sand with darker patches. Done means a tea-dark ribbon of water with clear amber edges.
- **Audio:** patter on the sand, plus the stream gurgle (3.6). **Transition:** match cut down to water level.

### Shot 04: SM3 "The leaf on the stream" (0:19–0:27, 8 s), **BLOCKED → written frame**
![blocking](frames/v2_shot04_blocking.jpg)
*Blocking frame: today's render at the start camera. No water or leaf yet.*

- **Purpose:** a Solaris homage, and proof the stream really flows (P3, P7). One floating leaf, about 8 cm long,
  dark tannin brown (`0.09, 0.055, 0.025` linear) with a wet highlight line, carried downstream.
- **Leaf path** (world xz; y = water surface + 0.005). The stream centre `streamX(z)` is about 5.6 at z=0,
  and the hero rock is at about (8.0, −2.5).
  | t in shot | leaf xz | what happens |
  |---|---|---|
  | 0.0 s | (5.9, 0.6) | drifts in at about 0.35 m/s, rotating slowly (≈ 20°/s) |
  | 3.0 s | (6.6, −1.6) | pulled toward the rock side by the bend |
  | 4.0–6.0 s | (7.0, −3.2) → (6.8, −3.4) | **caught in the eddy behind the hero rock**: slows to about 0.05 m/s and spins about 180° in the foam line |
  | 8.0 s | (5.4, −4.2) | released, accelerating through the narrows at about 0.5 m/s |
  Sample the **same analytic flow** that drives the water normals (RESEARCH B.3) to move the leaf on the CPU,
  so the leaf and the water always agree. The keyframes above are a fallback.
- **Camera:** a long-lens low track on the left bank that keeps the leaf at the left third.
  - start `?cam=3.6,0.55,2.2,5.9,0.05,0.5` → end `?cam=4.2,0.5,-1.2,5.6,0.05,-3.6`
  - target = leaf position (lerp 0.85 toward the leaf, plus 0.15 toward the path ahead), `linear`, FOV 32. `minClearance 0.2`.
- **Written frame (key moment at 5.0 s):** an eye-level close view across dark glassy water. The leaf sits
  just left of centre in the eddy, turning, with a thin foam line curling past it. Rain rings pock
  the surface, each catching a sliver of bright sky. Behind it, the wet mossy hero rock rises out of the water,
  its matte moss cap against the glossy wet stone. In the background the bank is out of focus (optional DOF, 4.4:
  focus 2.6 m, f/2.8). The water is near-black in the middle and amber where the sand shows through at the edges.
- **Weather:** `rain 0.5→0.65, wind 0.5, wet 0.75→0.85, fog 0.012`. Overcast.
- **Audio:** close stream burble (3.6), with soft rain on water. **Transition:** hard cut.

### Shot 05: Puddle macro (0:27–0:33, 6 s)
![](frames/v2_shot05.jpg)
- **Purpose:** rain rings and reflections (P3).
- **Camera:** start `?cam=2.6,0.7,4.2,3.4,0,0.5` → end `?cam=2.9,0.65,3.2,3.4,0,0.5`, `outCubic`, FOV 35, `minClearance 0.2`.
- **Weather:** `rain 0.65→0.8, wind 0.5, wet 0.85→0.9, fog 0.012`. Overcast, with bloom 0.35 for glints.
- **Depends:** 2.3. Trunk reflections must be legible (they are not visible on WebGL yet).
- **Audio:** close-up splashes. **Transition:** hard cut.

### Shot 06: Moss and the fallen log (0:33–0:39, 6 s)
![](frames/v2_shot06.jpg)
- **Purpose:** texture. Matte velvet moss against highlight lines on the bark ridges (P4).
- **Camera:** start `?cam=-7.36,1.0,5.41,-7.5,0.4,2.9` → end `?cam=-3.96,1.0,3.33,-5.5,0.4,1.7`, `inOutSine`, FOV 40.
- **Weather:** `rain 0.8→0.9, wind 0.5→0.6, wet 0.9→0.95, fog 0.012`. Overcast.
- **Depends:** 2.5. The moss is still glossy in the frame. 2.7 log/rock detail.
- **Audio:** rain on wood. **Transition:** hard cut on the gust.

### Shot 07: Gust through the grass, backlit (0:39–0:46, 7 s)
![](frames/v2_shot07.jpg)
- **Purpose:** the gust as one event (P5), and **backlit** grass glowing yellow-green against the
  bright sky (P6). The v1 camera looked down at the ground; v2 aims higher, into the sky.
- **Camera:** start `?cam=-8,0.9,12,0,1.6,4` → end `?cam=-5,1.1,12.5,2,1.8,3`, `linear`, FOV 45.
- **Weather:** `rain 0.9, wind 0.6→1.3` over the first 3 s, `gustSpeed 7`, `wet 1.0, fog 0.012→0.014`. Overcast blends to Dusk over the last 2 s.
- **Depends:** **2.1** (clumps, translucency, facing-masked specular). Today the blades are grey-blue against the sky,
  the opposite of P6. 2.8 for the trees answering a beat later.
- **Audio:** a wind swell that follows the gust. **Transition:** hard cut.

### Shot 08: Under the oak, rain against the dark (0:46–0:52, 6 s)
![](frames/v2_shot08.jpg)
*Frame at mid-tilt (target y ≈ 3.5).*
- **Purpose:** P1. Rain streaks read **bright against the dark trunk and the underside of the crown**. Sway and
  leaf flutter (P5), with the dry rain shadow at the trunk base.
- **Camera:** closer and lower than v1, so the trunk and crown fill the frame behind the rain.
  - start `?cam=-6.2,1.2,-2.6,-9.5,1.8,-6` → end `?cam=-6.2,1.2,-2.6,-9.5,6,-6`, a tilt up, `inOutCubic`, FOV 55.
- **Weather:** `rain 1.0, wind 1.2, wet 1.0, fog 0.016`. Dusk storm.
- **Depends:** 2.8 leaves (translucency, so the outer crown glows: P6). 4.3 canopy drips.
- **Audio:** heavy rain on leaves, plus a distant thunder roll at 0:50 with no flash. **Transition:** hard cut to black-ish (SM1 begins underexposed).

### Shot 09: SM1 "Lightning reveal" (0:52–1:02, 10 s)
| 0:52–0:54.5 (underexposed hold) | 0:54.5 (strike) |
|---|---|
| ![](frames/v2_shot09_dark.jpg) | ![](frames/v2_shot09_flash.jpg) |

*Partial: the dark hold and a global flash are renderable today. Cloud-internal lighting and the white-sheet puddles need 4.2 and 2.3.*
- **Purpose:** the climax (P1, P8). The forest is almost black and only the rain veils and puddle glints read.
  Then the storm light comes from **inside the clouds** before the world flashes cold.
- **Camera:** near-locked-off. Start `?cam=8,2,18,-2,3,-10` → end `?cam=7,2.2,16,-2,3,-10`, `linear`, FOV 40.
- **Beat sheet** (times are absolute):
  | t | event | exposure key | flash |
  |---|---|---|---|
  | 52.0 | cut in, underexposed hold | 0.45 (on top of Dusk) | 0 |
  | 54.50 | **cloud-base glow** from inside, 2 frames (sky only, via 4.2) | 0.45 | sky 0.8, world 0 |
  | 54.53 | **world flash**: forest in silhouette, every puddle and the stream go white (cold sky reflected) | 0.45 → 1.0 instant | 1.0 |
  | 54.68 | hold about 150 ms, then decay over 0.6 s (existing pulse shape) | → 0.45 | → 0 |
  | 54.95 | re-flicker | | 0.5 |
  | 55.3 | close thunder crack (distance 0.4) | | |
  | 58.5 | second, far strike: cloud glow only, no world flash | | sky 0.5 |
  | 60.8 | long far rumble | | |
  | 61.0–62.0 | exposure recovers to 0.8 ahead of shot 10 | 0.45 → 0.8 | |
- **Optional:** lens drops (4.4) catch the flash as bright inverted points.
- **Weather:** `rain 1.0, wind 1.1, wet 1.0, fog 0.02`. Dusk storm, bloom 0.45, veil 1.5.
- **Depends:** **3.2** (exposure + strike keys), **4.2** (cloud-internal glow, separate sky and world flash,
  wet-surface flash), 2.3 (the puddles reflect the flash), 4.4 optional.
- **Transition:** **dissolve** (0.6 s).

### Shot 10: The storm moves on (1:02–1:10, 8 s)
![](frames/v2_shot10.jpg)
- **Purpose:** release. The stream is a winding ribbon leading back to the clearing. It catches the sky
  as the grade warms (P8), and fog planes lift (P2).
- **Camera:** start `?cam=2,2.2,-22,3,0.5,4` → end `?cam=3,3.5,-14,3,0.5,4`, `inOutSine`, FOV 50.
- **Weather:** `rain 1.0→0.3, wind 1.0→0.5, wet 1.0, fog 0.02→0.012`. The grade blends Dusk → After rain.
- **Runner-up moment (optional, 4.1):** "mist breathes off the stream". Low fog 0.3–0.8 m high drifts downstream, lit by the first shafts.
- **Audio:** the hiss fades and the wind settles. **Transition:** hard cut.

### Shot 11: Puddle mirror (1:10–1:16, 6 s)
![](frames/v2_shot11.jpg)
- **Purpose:** payoff. The puddles are calm mirrors and the sand is still dark and wet. Warm, low sun (P8). A pulse of single drips (P7).
- **Camera:** start `?cam=2.2,1.15,6.5,3.6,0.2,-2` → end `?cam=2.0,0.8,5.5,3.6,0.2,-2`, `outCubic`, FOV 45.
- **Weather:** `rain 0.03, wind 0.25, wet 0.9, fog 0.008`. After rain.
- **Audio:** **Totoro rule (RESEARCH ref 16):** single heavy canopy drips with pauses (1.2–2.5 s apart), and nothing else under them. **Transition:** continuous into 12.

### Shot 12: SM2 "Through the mirror" (1:16–1:21, 5 s), **BLOCKED → written frame**
![blocking](frames/v2_shot12_blocking.jpg)
*Blocking frame: today's render near the end camera. The puddle doesn't show a planar reflection yet.*

- **Purpose:** the transition that makes the reflection "become" the world (P3, P7).
- **Camera:** continues from 11. It sinks and tilts down toward the hero puddle until the reflection fills the frame.
  - start `?cam=2.0,0.8,5.5,3.6,0.2,-2` → mid (2.5 s) `?cam=2.8,0.45,2.6,3.4,0,0.4` → end `?cam=3.1,0.24,1.5,3.35,0,0.5`
  - `inOutCubic`, FOV 45 → 38, `minClearance 0.2`.
- **Written frame (at 3.6 s):** the frame is almost all water: an inverted world. Dark trunks hang
  downward into a bright warm sky, the canopy edge is lit gold at the rim, and a few drifting cloud shapes
  pass below them. The bottom edge of the frame still shows a sliver of wet sand and the shoreline meniscus,
  so we know it's a puddle. At **3.6 s a single drop** lands dead centre. A clean ring expands, and the
  inverted trees wobble along it.
- **Ripple-dissolve:** at the **ring peak (4.4 s)**, run a 0.4 s dissolve into shot 13's start frame, which looks
  **up** at the real canopy from below. Optionally, flip the dissolve mask radially from the ring centre so the
  new image grows out of the ring.
- **Depends:** **2.3** plus a **planar reflector** (`ReflectorNode`) on the hero puddle only (RESEARCH B.4 option b),
  a scripted single drop with a ring (a spawn hook in rain/puddle rings), and the 3.1 transition type.
- **Weather:** `rain 0.0` (scripted drop only), `wind 0.2, wet 0.9, fog 0.008`. After rain.
- **Audio:** one drop "plip", reverb-tailed, then silence for 0.5 s.

### Shot 13: Rise above the canopy, title (1:21–1:30, 9 s)
![](frames/v2_shot13.jpg)
*Frame at the end key.*
- **Purpose:** the outro. The camera rises from **below** the crowns, looking up (matching the inverted reflection),
  then breaks through to the top view of the whole clearing. Backlit leaves glow (P6), with fog planes beyond (P2).
- **Camera:** three keys.
  - start `?cam=-1.5,1.6,6,-1,12,-2` (looking up, matching the 12 dissolve)
  - mid (3.5 s) `?cam=-3,10,14,0,6,0`
  - end `?cam=-8,32,38,0,0,0`
  - `inOutCubic`, FOV 50.
- **Weather:** `rain 0.03, wind 0.2, wet 0.85, fog 0.008→0.012`. After rain.
- **Title:** the title card fades in at 1:25. At 1:30, hand control to the user (see GRADES.md §2, the landing UI).

---

## Weather timeline v2 (ROADMAP 3.2)

> **Units:** `fog` is the real `atmosphere.fogDensity` (0–0.06, default 0.012). Do not rescale it.
> `grade` 0 = Overcast, 1 = Dusk storm, 2 = After rain (lerp all grade parameters).
> **`exposure`** is new: a multiplier on `post.params.exposure`, 1.0 = neutral.

| t (s) | rain | wind | wet | fog | gustSpeed | grade | exposure | event |
|------:|-----:|-----:|----:|----:|----------:|------:|---------:|-------|
| 0    | 0.25 | 0.35 | 0.55 | 0.022 | 5 | 0 | 0 → 1 (0–2 s) | fade in |
| 7    | 0.25 | 0.35 | 0.55 | 0.018 | 5 | 0 | 1 | |
| 13   | 0.35 | 0.45 | 0.60 | 0.015 | 5 | 0 | 1 | |
| 19   | 0.50 | 0.50 | 0.75 | 0.013 | 5 | 0 | 1 | SM3 leaf starts (shot 04) |
| 27   | 0.65 | 0.50 | 0.85 | 0.012 | 5 | 0 | 1 | |
| 33   | 0.80 | 0.50 | 0.90 | 0.012 | 5 | 0 | 1 | |
| 39   | 0.90 | 0.60 | 0.95 | 0.012 | 7 | 0 | 1 | gust front |
| 42   | 0.90 | 1.30 | 1.00 | 0.013 | 7 | 0 | 1 | |
| 44   | 0.95 | 1.25 | 1.00 | 0.014 | 6 | 0.3 | 1 | |
| 46   | 1.00 | 1.20 | 1.00 | 0.016 | 5 | 1 | 1 | |
| 50   | 1.00 | 1.15 | 1.00 | 0.018 | 5 | 1 | 1 | distant thunder, no flash |
| 52   | 1.00 | 1.10 | 1.00 | 0.020 | 5 | 1 | 0.45 | SM1 hold |
| 54.5 | 1.00 | 1.10 | 1.00 | 0.020 | 5 | 1 | 0.45 | **strike d=0.4** (sky glow 2 frames → world flash; see the shot 09 beats) |
| 58.5 | 1.00 | 1.10 | 1.00 | 0.020 | 5 | 1 | 0.45 | far strike, cloud glow only, d=0.85 |
| 61   | 1.00 | 1.05 | 1.00 | 0.020 | 5 | 1 | 0.45 → 0.8 | |
| 62   | 1.00 | 1.00 | 1.00 | 0.020 | 5 | 1 | 0.8 → 1 | |
| 66   | 0.70 | 0.80 | 1.00 | 0.017 | 5 | 1.4 | 1 | far rumble |
| 70   | 0.30 | 0.50 | 1.00 | 0.012 | 5 | 2 | 1 | |
| 73   | 0.03 | 0.25 | 0.92 | 0.008 | 4 | 2 | 1 | single-drip audio pulse |
| 76   | 0.00 | 0.20 | 0.90 | 0.008 | 4 | 2 | 1 | SM2: scripted drop at 79.6, ripple-dissolve at 80.4 |
| 81   | 0.03 | 0.20 | 0.85 | 0.008 | 4 | 2 | 1 | |
| 90   | 0.03 | 0.20 | 0.85 | 0.012 | 4 | 2 | 1 | tour ends, user takes control |

Implementation notes carried over from v1: the tour sets `wet` explicitly (`autoWet` off).
Below `rain 0.1`, set veils to 0. Blend sky and fog colours too, not only post.

---

## Build order suggestion (from the dependencies above)

1. **Shootable now with 3.1 + 3.2:** 01, 02, 05, 06, 08, 10, 11, 13, plus 09 with a global flash. That is a complete
   80 s cut without the SM shots (drop 04 and 12, and extend 03 and 11 by 4 s each).
2. **After 2.1 (grass):** shot 07 meets P6.
3. **After 2.2 (stream):** shots 03 and 10 look right, and **SM3 (04)** becomes possible.
4. **After 4.2 (cloud lightning):** **SM1 (09)** gets the full beat.
5. **After 2.3 + planar reflector:** **SM2 (12)**.

---

## Visual issues spotted (v1 list, with v2 status)

Status at f2e0e2c: **#1 puddles**: improved (PR #2); SSR trunk reflections still open (2.3). **#2 litter scale**: fixed at 0.45 (6.5–13 cm); wet colour open (2.4). **#3 grass**: open (2.1). **#4 stream**: open (2.2). **#5 rim**: open (2.6). **#6 moss**: open (2.5). **#8 rocks**: pebbles fixed (PR #6), hero rocks open (2.7). **#13/14 grade code**: open (3.3). **#15 cam clamp**: decided (tour and ?cam bypass). Others are unchanged.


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
