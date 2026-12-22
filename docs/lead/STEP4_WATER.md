# Step 4: Water (gaps D4, D5, D6)

Built against [GAP_REVIEW §5–6](#storyboard/GAP_REVIEW.md) and [RESEARCH_01 §B.3–B.4](#research/RESEARCH_01.md).

## What changed

### The stream has water (D4)

**How the water is built.** The water is a layer inside the terrain shader, the same way puddles work, not a separate transparent ribbon mesh. This gives:
- SSR and the wet bed for free;
- no transparency sorting;
- no extra draw call.

The surface sits 0.2 m above the bed centreline: `waterLevel(z) = heightAt(streamX(z), z) + 0.2` (`src/terrain.js`). The stream is 3–10 m wide.

**Depth and edge.** A per-vertex attribute holds the signed depth. The waterline follows the texture height map, so it hugs pebbles and ripples rather than the 0.5 m grid.

**Flow-mapped waves (Vlachos 2010).**
- The flow vector is baked per vertex: along the stream tangent, downhill on the water level (the bed dips toward the clearing).
- It is fastest on the centreline and where the level drops.
- Two noise phases run half a cycle apart and are crossfaded by a triangle wave. A noise offset on the phase hides the pulse.
- Rain rings ride on top.
- Only pixels in or near the water evaluate the wave noise (`If`).

**Tannin (Beer–Lambert).**
- `T = exp(−σ·d·2)` with σ = (0.9, 2.0, 4.0) m⁻¹. Blue is absorbed most.
- It mixes from the submerged bed toward dark tea, linear (0.02, 0.012, 0.005).
- Looking down you see the bed through amber water; at grazing angles it is a mirror.

**Shore foam.** Thin water at the edge gets dull, rough foam. The same advected noise breaks it up, so it drifts with the current.

**Pebbles.** Pebbles are no longer placed under water. They would poke through the surface, which is shaded at bed height.

### Creek bed, not beach (D5)

- Sand albedo ×0.65, and the sand ripple normals ×0.5.
- Silt patches: smooth, grey-brown, linear ≈ 0.05.
- Leaf drifts: the forest-floor texture, about 40%, in the low texels of the bed.

### Reflections (D6), first pass

- SSR is *added* on top of the material's own environment reflection, so on the stream it doubled the reflection: milky water with half-resolution blocks. On the stream, SSR now gets weight 0.3 (MRT `metalrough.r`). The environment map already carries a tree-line silhouette, which is the cheap version of the probe idea. Puddles keep 0.9.
- **Deferred:** a local cubemap probe captured in the clearing, so trunks reflect from off-screen. Also replacing the additive SSR with a blend in `post.js`. Both are follow-ups.

### Other

- `?ssr=0..1.5` sets the SSR weight from the URL (for reviews).
- `?dbg=water` shows the water mask (red), foam (green) and flow speed (blue).

## Before / after (WebGL `q=low`, `rain 0.75 · wet 0.85 · fog 0.012`, frozen at t = 2)

### Shot 03 (`?cam=4.5,1.3,8,3,0,-6`)
![before](step4/03_before.jpg)
![after](step4/03_after.jpg)

WebGPU `q=high`, after, with SSR on and with `?ssr=0`:

![after webgpu](step4/03_after_webgpu.jpg)
![after webgpu no ssr](step4/03_after_webgpu_nossr.jpg)

### Shot 09 (`?cam=3,3.5,-14,3,0.5,4`)
![before](step4/09_before.jpg)
![after](step4/09_after.jpg)
![after webgpu](step4/09_after_webgpu.jpg)

### Puddles (`?cam=2.2,1.15,6.5,3.6,0.2,-2`)
![before](step4/05_before.jpg)
![after](step4/05_after.jpg)

## Checks
- `test:compile`: 4/4 modes pass.
- Visual baselines: regenerated after #18 merges.

## Known limits
- The surface is shaded at bed height, so there is no parallax between the surface and the bed, and SSR traces from about 0.2 m low.
- Half-resolution SSR still shows some blocks on the stream on WebGL `q=low`.
- The stream level follows the bed, so it gently rises and falls along its length.

## Review round 1 (Designer)

**Blocker: dark squares on the water.** These were *not* the SSR resolve. Every rain splash and streak quad is a transparent quad, mostly empty, but all its fragments still wrote the normal/metalrough MRT attachments, which aren't blended. Each splash footprint therefore became a reflection-less dark square. This also affected the puddles from the start.
- Fix: `alphaTest 0.01` on the rain and splash materials, so the empty part is discarded and only droplet pixels write.
- SSR resolution and quality stay at 0.5 / 0.6: there's no need to pay for more.
- After: `step4/05_r2_webgpu.jpg` (puddles cam, the rock now reflects) and `step4/03_r2_webgpu.jpg`.

**Tweaks:**
- Stream SSR weight 0.3 → 0.5.
- Water roughness 0.03 + 0.08·rain, so a downpour roughens it.
- Foam colour (0.5, 0.52, 0.53) on a thinner shore band (0.03 m).
- Litter threshold −0.1.

![puddles r2](step4/05_r2_webgpu.jpg)
![03 r2](step4/03_r2_webgpu.jpg)

## Review round 1 (QA)

**Blocker: the flow reversed 35 times along the stream, with currents colliding in the clearing.**
- Cause: the water level follows the bed, so it isn't monotonic, and the flow sign came from its local slope.
- Fix: one downstream direction (−z) everywhere. Speed now comes from the level's drop toward −z: riffles run up to about 0.6 m/s and the pools where the level rises run about 0.16 m/s. The seams are gone.
- A fully monotonic level, i.e. a running minimum, would leave the upstream half of the stream dry because the bed rises again past the clearing. That needs the bed carved monotonic in `heightAt`, which is a follow-up.

**Minor:** the silt noise now runs only on sand-bed pixels.
