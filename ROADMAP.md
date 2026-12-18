# Rainy Forest — Roadmap

**Team:**
- **Lead**: the main build chat. Builds, reviews, assigns, merges on the owner's OK.
- **Designer**: storyboard, art targets, look reviews.
- **QA**: tests, performance, code review.
- **Researcher**: inspiration and technique research.

Working agreements are in [`docs/TEAM.md`](docs/TEAM.md).

**Pipeline for new ideas:**

```text
Researcher ─▶ Lead decides ─▶ Designer storyboards ─▶ Lead reviews ─▶ Lead builds ─▶ QA tests ─▶ Vercel preview ─▶ owner feedback
```

Status: ☑ done · ◐ in progress · ☐ open. Priority: P0 now, P1 next, P2 later.

---

## ☑ Done
- Rainy forest scene:
  - WebGPU/TSL pipeline, ez-tree forest, compute rain, SSR, bloom;
  - Blender rock/log/fern kit, Vercel deploys.
- Hex-tiled ground textures (no tiling repetition), clear puddles with dark deep beds, real-world leaf scale (PR #2).
- `?nopost` fix (PR #2, root-caused by QA).
- Storyboard: 11 shots, 86 s, weather timeline, 3 grade presets, landing UI spec, art targets (PR #3, Designer).
- QA harness (PR #4, QA):
  - `npm run test:compile|test:visual|test:perf`;
  - headless WebGPU capture;
  - `docs/PERF.md`, `docs/QA_REPORT.md`.

## M1 — Performance and foundations (◐ now)
Goal: 60 fps on "high" at 1080p on a mid-range GPU. The owner measured 28 fps before PR #2.

| # | Item | Pri | Owner | Status |
|---|------|-----|-------|--------|
| 1.0 | Quick wins (feat/quick-wins): low-poly pebbles (1.5 M → ~0.2 M tris), one upload per texture (moss was 4×), real shader pre-compile behind the loader, `?freeze` / `?t=` deterministic mode (7.4), `.glb` source out of `dist` | P0 | Lead | ◐ |
| 1.1 | GPU timing overlay per pass: scene, shadow, SSR, bloom, rain compute | P0 | Lead | ☐ |
| 1.2 | Grass: compute frustum + distance culling, indirect draw, density fade | P0 | Lead | ☐ |
| 1.3 | Trees: merge static bark draws, impostor LOD beyond ~40 m (240 meshes today) | P1 | Lead | ☐ |
| 1.4 | Terrain shader: branch-skip layers with weight < 0.02; pack textures (27 fetches → ~15) | P1 | Lead | ☐ |
| 1.5 | Shadows: drop fern/grass casters, cascades or a smaller map on high (ultra map = 128 MB) | P1 | Lead | ☐ |
| 1.6 | SSR at 0.4 res + temporal, only where metalness > 0 | P2 | Lead | ☐ |
| 1.7 | Adaptive quality (drop preset/resolution when under target for 3 s) and a dispose path on quality switch | P1 | Lead | ☐ |
| 1.8 | Bundle: move ez-tree's 4 MB base64 textures to files; KTX2/Basis textures | P1 | Lead | ☐ |
| 1.9 | Device-loss handling (WebGPU `device.lost` → reload prompt) | P2 | Lead | ☐ |
| 7.x | Fast CI test mode under 3 min, GitHub Action on PRs, perf re-measure on main, SSR on/off pixel check | P0 | QA | ☐ |

## M2 — Look pass from `docs/storyboard/ART_TARGETS.md`
| # | Item | Pri | Owner | Status |
|---|------|-----|-------|--------|
| 2.1 | Grass: curved blades, clumps, droop, colour variation, facing-masked specular (fix grey look) | P0 | Lead | ☐ |
| 2.2 | Stream water: flow map, tannin absorption, foam at rocks, rain rings | P0 | Lead | ☐ |
| 2.3 | Puddles: confirm SSR on both backends; meniscus edge; depth tint and refraction | P1 | Lead + QA | ☐ |
| 2.4 | Leaf litter: regenerate the texture with 5–12 cm leaves and twigs; wet litter colour | P1 | Lead | ☐ |
| 2.5 | Wet moss: roughness floor 0.6, no plastic sheen | P1 | Lead | ☐ |
| 2.6 | Far rim: dense tree line and darker ground past 35 m, extra distance fog | P1 | Lead | ☐ |
| 2.7 | Rocks: more poly on hero rocks, 3 new variants, better moss masks (Blender) | P1 | Lead | ☐ |
| 2.8 | Leaves: translucency, wet sheen, drips from tips; hierarchical wind (trunk → branch → leaf) | P1 | Lead | ☐ |
| 2.9 | Look review of each M2 item against the storyboard cams (sign-off) | P0 | Designer | ☐ |

## M3 — Cinematic experience
| # | Item | Pri | Owner | Status |
|---|------|-----|-------|--------|
| 3.1 | `?tour`: camera rail playing the storyboard; controls off during the tour | P0 | Lead | ☐ |
| 3.2 | Weather timeline (`sampleTimeline(t)`): drizzle → downpour → lightning → clearing | P0 | Lead | ☐ |
| 3.3 | Grade presets: Overcast, Dusk storm, After rain (new post uniforms) | P1 | Lead | ☐ |
| 3.4 | Landing UI: title card, controls hint, sound prompt, quality picker | P1 | Lead (spec: Designer) | ☐ |
| 3.5 | Storyboard v2 with the Researcher's signature moments | P1 | Designer | ☐ |
| 3.6 | Sound pass: positional drips, thunder timed to distance, stream audio | P2 | Lead | ☐ |

## M4 — Atmosphere
| # | Item | Pri | Owner | Status |
|---|------|-----|-------|--------|
| 4.1 | Height fog + light shafts through canopy gaps | P1 | Lead | ☐ |
| 4.2 | Lightning lights the clouds from inside, wet-surface flash | P2 | Lead | ☐ |
| 4.3 | Rain splashes on rocks and logs, less rain under the canopy, canopy drips | P1 | Lead | ☐ |
| 4.4 | Lens raindrops + depth of field in tour mode | P2 | Lead | ☐ |

## M5 — Ship quality
| # | Item | Pri | Owner | Status |
|---|------|-----|-------|--------|
| 5.1 | Browser matrix: Chrome/Edge WebGPU, Safari 26, Firefox WebGL fallback | P1 | QA | ☐ |
| 5.2 | Mobile: touch, auto "low", frame cap | P2 | Lead + QA | ☐ |
| 5.3 | Lighthouse / load-time budget; loader progress bar | P2 | QA | ☐ |

---

## Designer assignments (in order)
1. **Now:** look-review the quick-wins preview (pebbles, litter, puddles) from storyboard cams 03, 04 and 10. One-page verdict.
2. **After Researcher round 1:** Storyboard v2. Fold in the approved signature moments and look pillars, re-shoot frames, mark each shot's dependencies on M2–M4 items (3.5).
3. **During M2:** sign off each look item against `ART_TARGETS.md` with before/after frames (2.9).
4. **Before 3.4:** a static HTML/CSS mock of the landing UI in `docs/mockups/` (no engine code).
5. **During M3:** a review pass on the tour: timing, easing, grade per shot.

## Researcher assignments
1. **Round 1 (running):** visual inspiration + look pillars + signature moments; technique research for 2.1, 2.2, 2.3, 1.2, 1.3, 4.1, 4.3.
2. **Round 2:** a deep dive on whichever technique the Lead picks first (likely grass or stream water); give implementation-ready notes.
3. **Ongoing:** a short "what's new" scan of three.js / WebGPU releases and demos before each milestone.
