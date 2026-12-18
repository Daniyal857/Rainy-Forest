# Colour-grade presets (ROADMAP 5.5) and landing UI (ROADMAP 6.4)

## 1. Grade presets

There are three presets. **Overcast** is the current look, written down as numbers.
Every value maps to an existing uniform or property; the ones marked **(new)**
need a small uniform added in `post.js` (see §1.3).

Colours are **linear sRGB** (the same space as the `lin()` helper in `sky.js`),
except light colours, which are hex sRGB as passed to `THREE.Color`.

Preview frames (same camera, `?cam=-3,2,12,1,1,0`). They show only the existing
uniforms; saturation and lift/gamma/gain are not applied yet. "After rain" looks
less warm and less sunny than intended. The fixed IBL environment map
(§1.3 item 2) still supplies a grey overcast fill, which washes out the warm sun,
and the sky horizon goes nearly white under ACES. Expect the real preset to look
noticeably warmer once items 1 and 2 land.

| Overcast | Dusk storm | After rain |
|---|---|---|
| ![](frames/grade_overcast.jpg) | ![](frames/grade_dusk.jpg) | ![](frames/grade_after.jpg) |

### 1.1 Values

| Parameter | Where it lives | Overcast (current) | Dusk storm | After rain (sun breaks) |
|---|---|---|---|---|
| Tone-mapping exposure | `renderer.toneMappingExposure` | 0.95 | 0.80 | 1.00 |
| Post exposure | `post.params.exposure` | 1.00 | 0.95 | 1.05 |
| Saturation | **(new)** `post.params.saturation` (now hard-coded 0.97) | 0.97 | 0.82 | 1.08 |
| Tint (multiply) | **(new)** `post.params.tint` (now hard-coded `0.97, 1.0, 1.03`) | 0.97, 1.00, 1.03 | 0.92, 0.97, 1.08 | 1.04, 1.00, 0.94 |
| Lift (added, shadows) | **(new)** `post.params.lift` | 0, 0, 0 | 0.004, 0.006, 0.012 | 0.006, 0.005, 0.002 |
| Gamma (power, midtones) | **(new)** `post.params.gamma` | 1, 1, 1 | 1.06, 1.04, 0.98 | 0.96, 0.97, 1.00 |
| Gain (multiply, highlights) | **(new)** `post.params.gain` | 1, 1, 1 | 0.96, 0.98, 1.06 | 1.05, 1.02, 0.96 |
| Contrast (pivot 0.18) | **(new)** `post.params.contrast` | 1.00 | 1.12 | 1.04 |
| Vignette strength | **(new)** `post.params.vignette` (now 0.35) | 0.35 | 0.45 | 0.28 |
| Grain | **(new)** `post.params.grain` (now 0.012) | 0.012 | 0.016 | 0.010 |
| Bloom | `post.params.bloom` | 0.25 | 0.45 | 0.35 |
| Rain veils | `post.params.veil` | 1.0 | 1.5 | 0.0 |
| SSR | `post.params.ssr` | 1.0 | 1.0 | 1.2 |
| Fog colour | `atmosphere.fogColor` | 0.27, 0.30, 0.33 | 0.075, 0.085, 0.11 | 0.40, 0.40, 0.36 |
| Fog density (default) | `atmosphere.fogDensity` | 0.012 | 0.020 | 0.008 |
| Fog height falloff | `atmosphere.heightFalloff` | 0.12 | 0.10 | 0.18 |
| Sky top | `atmosphere.skyTop` | 0.528, 0.560, 0.600 | 0.110, 0.125, 0.170 | 0.42, 0.55, 0.75 |
| Sky horizon | `atmosphere.skyHorizon` | 0.779, 0.798, 0.817 | 0.300, 0.250, 0.250 | 1.05, 0.97, 0.85 |
| Sun ("key") intensity | `lights.sun.intensity` via `lightning.baseSun` | 1.5 | 0.5 | 3.5 |
| Sun colour | `lights.sun.color` via `lightning.sunColor` | `#e6e4dc` | `#9fb0d8` | `#ffe9c8` |
| Hemisphere intensity | `lights.hemi.intensity` via `lightning.baseHemi` | 0.12 | 0.06 | 0.16 |
| Environment intensity | `scene.environmentIntensity` | 0.90 | 0.40 | 1.00 |
| Lightning interval | `Lightning.update`: `9 + rand·18` s | 9–27 s | 6–14 s | off |

**Intent:**
- **Overcast:** soft, even, cool-neutral grey-green. Low contrast and lifted blacks. Readable detail everywhere.
- **Dusk storm:** heavy, bruised blue-violet, with a dim warm band low on the
  horizon (the last light under the storm). Crushed but not black shadows, cool
  highlights. Lightning is the main light event, so bloom is up.
- **After rain:** warm low sun breaking through, saturated wet greens, golden
  mist, blue sky up top. The glints on wet surfaces are the payoff, so SSR and bloom are up and the veils are off.

> When `post.params.*` grade uniforms are set, the sun's *base* values must be set on
> the `Lightning` instance (`baseSun`, `baseHemi`, `sunColor`). `Lightning.update()`
> overwrites `sun.intensity` and `sun.color` every frame.

### 1.2 Blending

Presets lerp per parameter: floats linearly, colours component-wise in linear
space. The weather timeline (STORYBOARD.md) uses a scalar `grade` ∈ [0, 2]
(0 = Overcast, 1 = Dusk storm, 2 = After rain). A GUI dropdown should snap to a
preset with a 2 s ease (`inOutSine`). URL param: `?grade=overcast|dusk|after`.

### 1.3 Code changes needed (for the Lead; not made in this PR)

1. **`post.js` grade uniforms.** Replace the hard-coded grade with:
   ```js
   // after exposure + veil:
   c = c.add(params.lift.mul(vec3(1).sub(c)));                 // lift (shadows)
   c = c.mul(params.gain);                                      // gain (highlights)
   c = c.max(0).pow(vec3(1).div(params.gamma));                 // gamma (midtones)
   c = c.div(0.18).pow(params.contrast).mul(0.18);              // contrast around mid-grey
   const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
   c = mix(vec3(l), c, params.saturation).mul(params.tint);
   // vignette: .mul(params.vignette) instead of 0.35; grain: .mul(params.grain)
   ```
   This runs before ACES (tone mapping is applied to the pipeline output), so the
   values above are tuned for scene-linear input. Keep contrast close to 1.
2. **Environment map follows the sky.** `scene.environment` is a DataTexture baked
   from the `SKY_TOP` and `SKY_HOR` constants, so it ignores the preset. Factor the
   bake into `bakeEnvironment(top, hor)` and rebuild it when the preset changes. It
   is 256×128 on the CPU, which is cheap enough to do on preset switch, though not
   per frame while blending. During a blend, approximate with `environmentIntensity`
   and rebake at the end.
3. **One exposure.** The GUI's `exposure` drives `renderer.toneMappingExposure`.
   Keep that for the user slider, and let presets drive `post.params.exposure`, so a
   user tweak survives preset changes.
4. **`Lightning`.** Add `minInterval` and `maxInterval` fields (preset-driven) and a
   `scripted` flag for the tour.
5. Expose `atmosphere`, `wind` and `lights` on `window.__forest`. The key frames in
   this PR were made by importing `/src/sky.js` into the page, which only works in dev.

---

## 2. Landing UI spec (ROADMAP 6.4)

**Goals:** a cinematic first impression, unmuting audio in one tap (browsers
need a gesture anyway), choosing quality before the heavy work starts, and
teaching the controls without a manual. It must not hide the scene longer than
needed.

### 2.1 States

```
 ┌──────────┐  click / key   ┌──────────────┐  assets+shaders ready  ┌───────────┐
 │ 0 SPLASH ├──────────────► │ 1 LOADING    ├──────────────────────► │ 2 READY   │
 │ (picker) │                │ (bar + tips) │                        │ (title)   │
 └──────────┘                └──────────────┘                        └─────┬─────┘
       ▲  ?q= given → skip 0                       "Enter" / "Watch film"  │
       │                                                                   ▼
       │                                          ┌──────────────┐   ┌───────────┐
       └──── "Settings" (gear) ───────────────────┤ 4 EXPLORE    │◄──┤ 3 TOUR    │
                                                  │ (hint, HUD)  │   │ (letterbox)│
                                                  └──────────────┘   └───────────┘
```

**State 0, Splash / quality picker** (shown only when there is no `?q=`)
- A full-bleed dark radial gradient (the current `#loader` style: `#3a434c → #15191d`).
- The centre column is `min(420px, 86vw)` wide:
  - The title **RAINY FOREST**: weight 300, letter-spacing 0.35em, 15 px, `#c5ced6` (the current h1).
  - Subtitle: *"A real-time storm in a forest clearing."* 13 px, `#9aa6b0`.
  - **Quality picker.** A segmented control with 3 pills, **Low · High · Ultra**, and the
    auto-detected one preselected. A line under the selected pill says what it means:
    - Low: "Phones and laptops · 60k grass · 30k drops"
    - High: "Most desktops · 240k grass · 90k drops"
    - Ultra: "Fast GPUs · 420k grass · 140k drops"
  - A **Sound** toggle row: 🔈 / 🔊 "Rain and thunder sound", **on** by default.
    The click on Start is the user gesture that lets `AudioContext` start.
  - Primary button: **Start** (Enter key). Secondary text link: *"Watch the 90 s film"* (starts in Tour once ready).
  - Footer, 11 px, dim: "WebGPU" or "WebGL 2 fallback" (the detected backend) · "three.js r187".
- **Copy rule:** no jargon on the splash. "Ultra" is the only non-obvious word, and the line under it explains it.

**State 1, Loading**
- Keep the current progress bar and status text (they are good). Under the bar, show
  one rotating tip every 4 s (fade 300 ms):
  - "Drag to look around. Scroll to move closer."
  - "Gusts roll across the grass before they reach the trees."
  - "Under the trees you stay dry: the rain collides with the canopy."
  - "Press L for lightning."
- If the backend is the WebGL fallback, show a one-line dim note: "Your browser is using the WebGL 2 fallback; it may run slower."

**State 2, Ready / title card** (1.2 s fade from the loader, as now)
- The scene is visible behind a bottom-third gradient (`transparent → #000a`).
- Bottom-left block (left 32 px, bottom 40 px):
  - **RAINY FOREST**, 28 px, weight 300, letter-spacing 0.3em.
  - "Real-time WebGPU · three.js" at 12 px, dim.
- Bottom-right: two buttons, **Explore** (primary) and **Watch film** (secondary).
- The camera auto-orbits slowly (current behaviour) while this card is up.
  Any drag also counts as Explore.

**State 3, Tour**
- Letterbox bars (2.39:1) slide in over 600 ms. The GUI and HUD are hidden.
- Small text bottom-left with the shot caption (optional, off by default): "Puddle reflections · screen-space".
- Esc or any click ends the tour and goes to Explore from the current pose.
- At the end of the tour: the title card shows over the final shot (11), then the Explore state.

**State 4, Explore**
- The **controls hint** shows for 6 s and fades out on the first interaction:
  a centred-bottom pill with icons: "🖱 drag to orbit · scroll to zoom · right-drag to pan".
  On touch: "☝ drag to orbit · pinch to zoom". It replaces the third line of the current HUD.
- The HUD stays bottom-left (as now) at reduced opacity, 0.6.
- **Audio-unmute prompt.** If sound is off (user chose off, or autoplay was blocked),
  show a small pill top-right, "🔈 Tap for rain sound", that pulses once at
  +3 s and then stays static. It replaces the current `#sound` button position
  and style (same pill), and becomes "🔊" (icon only) once on.
- The lil-gui panel starts **closed** on all sizes (the title "Rainy Forest ▸"), so
  the first view is clean.
- **Keyboard:** `L` strike, `T` tour, `G` cycle grade, `H` hide UI, `M` mute.

### 2.2 Responsive and accessibility

- Below 700 px wide: buttons stack full width, the title is 22 px, and the quality picker shows the label only (no detail line until tapped).
- All buttons are at least 44 px tall. Visible focus ring: `2px #8fb3c9`.
- Text contrast: body text `#e8ecef` on a `#000a` gradient meets 4.5:1. Avoid dim text below `#9aa6b0` on the loader gradient.
- `prefers-reduced-motion`: no auto-orbit, no tip rotation, and the tour asks before playing.
- Sound never starts without a gesture. The Start click is the gesture.

### 2.3 URL behaviour

- `?q=` skips the splash and goes straight to Loading.
- `?tour` skips the title card and plays the film after loading (Start or a click is still needed for sound).
- `?nogui` hides all landing UI (used for screenshots and regression).
