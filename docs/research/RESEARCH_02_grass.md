# Research round 02: grass deep dive (implementation-ready)

Researcher · 2026-12-18 · for the Lead's next build (M1 item 1.2, then roadmap 3.1).
Baseline: `src/grass.js` is identical on `main` (`fbf5a8c`) and `feat/quick-wins` (`34de846`).
Engine: three **0.187.0**. Every API claim below was checked against `node_modules/three/src`,
and the file and line are given so you can jump straight there.
Art targets: [`ART_TARGETS.md` §1](../storyboard/ART_TARGETS.md). Background: [RESEARCH_01 §B.1, §B.2, §B.9](RESEARCH_01.md).

**Summary**
1. **Ship the tiles first** (§1). They work on both backends and need no shader changes beyond reading attributes by name. Expect about 3× fewer grass triangles drawn on "high" (est.).
2. **The "grey" fix is two node assignments** (§3.2): `aoNode` and a facing-masked `specularIntensityNode`. In r187 both reach the *indirect* (IBL sky) specular, and that specular is what turns the field grey.
3. **Blade:** a quadratic Bézier with a length-preserving bend, clumps placed on the CPU, and view-space widening (§2).
4. **Translucency:** `MeshSSSNodeMaterial` only scatters **direct** lights. Under overcast skies we need our own sky-driven back-light term (§3.3).
5. **The compute cull with `drawIndexedIndirect` is a WebGPU-only phase 2** (§1.3), and has a known r187 recipe.

---

## 1. Culling and LOD

### 1.0 What the engine does today (r187 facts)

| Fact | Where |
|---|---|
| A plain `Mesh` (our grass is a `BufferGeometry`, not an `InstancedBufferGeometry`) draws **`object.count`** instances. `Mesh.count` defaults to 1, and `count === 0` skips the draw entirely. | `src/renderers/common/RenderObject.js:689-701`, `src/objects/Mesh.js:104` |
| Frustum culling uses `geometry.boundingSphere` × `matrixWorld`. If the sphere is null it is computed from `position`, which for us is a unit blade. That is why `frustumCulled = false` was needed. | `src/math/Frustum.js` `intersectsObject`, `src/objects/Mesh.js:234`, `src/renderers/common/StandardDrawingPipeline.js:146` |
| `InstancedBufferAttribute` gets instance step mode on both backends. | WebGPU: `src/renderers/webgpu/utils/WebGPUAttributeUtils.js:368`. WebGL: `src/renderers/webgl-fallback/utils/WebGLVertexArrayUtils.js:330` (`vertexAttribDivisor`) |
| `drawIndexed` always uses `firstInstance = 0`, so you can't draw "instances 1000–1999 of one buffer" from separate meshes. **Each tile needs its own instanced attributes.** | `src/renderers/webgpu/WebGPUBackend.js:2197` |
| `geometry.setIndirect(attr, byteOffset)` makes WebGPU call `drawIndexedIndirect`. **The WebGL backend ignores `geometry.indirect`** (no reference in its draw path) and draws `object.count` instances. | `src/core/BufferGeometry.js:253`, `WebGPUBackend.js:2181-2191`, `IndirectStorageBufferAttribute.js` ("WebGPU backend only") |
| A storage buffer read in the **vertex** stage is downgraded to `read` access automatically. Atomics are not allowed in the vertex stage. | `src/renderers/webgpu/nodes/WGSLNodeBuilder.js:1315-1343` |

### 1.1 Tile layout and bounds (phase 1, both backends)

- **Grid:** 10 × 10 m cells over the 124 m square around the 62 m disc gives 13 × 13 = 169 cells.
  After the disc mask and the stream/forest density mask, expect about **90–120 non-empty tiles**. That is fewer draw calls than 8 m tiles (about 200) and still culls well. Drop empty tiles.
- **Per tile:** one `Mesh` sharing **one material** and the blade index/position/uv buffers. It has its **own** `InstancedBufferAttribute`s (`iPos`, `iPar`, `iClump`; see §2.3 for the layout).
  Read them in TSL with `attribute('iPos', 'vec4')` rather than `instancedBufferAttribute(attr)`. The latter binds *one* attribute object into the node graph, so it can't be shared across tiles.
  Sharing the material means sharing the pipeline. Compile cost is unchanged.
- **Bounds:** compute from the tile's actual blades. Use `min/max x,z`, `min y` = lowest base, and `max y` = highest base + tallest blade.
  Add a **margin of 0.6 m in x, z and y** for wind sway and droop (the maximum horizontal tip travel is about `h·sin(θmax)` ≈ 0.55 m for the tallest blade).
  Set `geometry.boundingBox` and `geometry.boundingSphere` by hand. Keep `mesh.matrixWorld` as identity, since the positions are world-space. Then `frustumCulled = true`.
- **Instance order inside a tile:** **sort by the blade's random `seed` (ascending)**. Every prefix `[0, k)` is then a uniform random subsample, so `mesh.count = k` thins the tile evenly. This is the density LOD, and it costs nothing on the GPU.

### 1.2 Per-tile density LOD (both backends)

The CPU sets a per-tile upper bound each frame, and the shader fades the individual blades smoothly beneath it, so nothing pops.

```
density(d) = clamp piecewise-linear:  d ≤ 12 m → 1.0 ;  30 m → 0.35 ;  55 m → 0.12 ;  ≥ 70 m → 0
CPU  (per frame, ~110 tiles, trivial):
     dNear = distance(camera, closest point of the tile AABB)          // conservative
     tile.mesh.count = ceil(tile.n * density(dNear))                     // 0 ⇒ draw skipped
     tile.mesh.geometry = dNear < 15 ? tile.geoNear : tile.geoFar        // geometric LOD, §2.1
GPU  (vertex, per blade):
     dens   = density(distance(camera, base))                           // same function in TSL
     fade   = smoothstep(dens, dens - 0.08, seed)                        // 1 → 0 as seed nears the threshold
     width *= fade * inversesqrt(max(dens, 0.12))                        // survivors widen to keep coverage
```

- This replaces today's `keep = smoothstep(70, 38, camDist + seed·28)` and `width·(1 + camDist/22)`.
  The new version is equivalent in spirit, and the CPU count is now consistent with the shader.
- The `inversesqrt` widening keeps the covered area roughly constant. ART_TARGETS asks for "no visible ground beyond 4 m".
  Beyond about 30 m, the **terrain's grass layer should match the mid-blade albedo** (`0.08, 0.15, 0.03`), so thinning reads as distance rather than bald patches.
- **Expected gain (est., "high", default camera, FOV 50):** about 35–45% of the tiles are in the frustum. Density LOD then roughly halves what remains, so about **20–30% of the 240 k blades are drawn**.
  Even with 13-triangle near blades, that is about **0.6–0.8 M triangles instead of 2.16 M**. Draw calls go from 1 to about 40–60 visible tiles, which is fine at 327 total today.

### 1.3 Phase 2 (WebGPU only): compute cull + `drawIndexedIndirect`

Use it when the timing overlay (1.1) shows grass vertex work still dominating, or for the "ultra" preset (420 k).
The recipe is copied from **`webgpu_struct_drawindirect`** (r187 examples; the HTML is not shipped in the npm package, so see
[GitHub r187](https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_struct_drawindirect.html)).

```js
// Data: all blades in storage, one copy (tiles not needed on this path)
const blades  = instancedArray(n, 'vec4');  // iPos  (x,y,z,angle)
const params  = instancedArray(n, 'vec4');  // iPar  (h,w,lean,seed)
const clumps  = instancedArray(n, 'vec4');  // iClump
const visNear = instancedArray(n, 'uint');  // compacted indices, near band
const visFar  = instancedArray(n, 'uint');  // compacted indices, far band

// Indexed draw args are 5 × u32: indexCount, instanceCount, firstIndex, baseVertex, firstInstance.
// (The example uses non-indexed draws and a 5-field struct; for drawIndexedIndirect the 5 fields mean this.)
const args = new THREE.IndirectStorageBufferAttribute(new Uint32Array(10), 5);   // 2 draws × 5
const Args = struct({ indexCount:'uint', instanceCount:{type:'uint', atomic:true},
                      firstIndex:'uint', baseVertex:'uint', firstInstance:'uint' }, 'DrawArgs');
const argsBuf = storage(args, Args, 2);
geoNear.setIndirect(args, 0);   geoFar.setIndirect(args, 20);    // byte offsets

const reset = Fn(() => {
  const a = argsBuf.element(0), b = argsBuf.element(1);
  a.get('indexCount').assign(uint(NEAR_INDEX_COUNT)); atomicStore(a.get('instanceCount'), uint(0));
  b.get('indexCount').assign(uint(FAR_INDEX_COUNT));  atomicStore(b.get('instanceCount'), uint(0));
  // firstIndex / baseVertex / firstInstance stay 0
})().compute(1);

const cull = Fn(() => {
  const i = instanceIndex;
  const p = blades.element(i), q = params.element(i);
  const d = p.xyz.sub(cameraPos).length();                     // uniform(camera.position)
  const visible = sphereInFrustum(p.xyz.add(vec3(0, q.x.mul(0.5), 0)), q.x.add(0.6), frustumPlanes) // 6 × vec4 uniforms
                  .and(q.w.lessThan(densityTSL(d)));
  If(visible, () => {
    If(d.lessThan(15), () => {
      const slot = atomicAdd(argsBuf.element(0).get('instanceCount'), uint(1));
      visNear.element(slot).assign(i);
    }).Else(() => {
      const slot = atomicAdd(argsBuf.element(1).get('instanceCount'), uint(1));
      visFar.element(slot).assign(i);
    });
  });
})().compute(n);           // workgroup 64 by default

// per frame, BEFORE rendering (avoids a 1-frame cull lag when the camera moves):
renderer.compute([reset, cull]);      // Renderer.compute accepts Node | Array<Node>
// vertex (near material):  const id = visNear.element(instanceIndex); const p = blades.element(id); …
```

- **Frustum planes:** do `frustum.setFromProjectionMatrix(camera.projectionMatrix × camera.matrixWorldInverse)` each frame on the CPU and upload them to 6 `uniform(vec4)`. The sphere test is `dot(plane.xyz, c) + plane.w > -r` for all 6 planes.
- **Cost (est.):** one dispatch over 240 k items at about 30 ALU each is ≈ 0.05–0.1 ms on a mid-range GPU. The atomics contend on two counters. If that ever shows up in profiles, do a per-workgroup prefix sum (`workgroupArray` + one atomic per workgroup).
- **Keep the tile path for WebGL** (`renderer.backend.isWebGPUBackend === false`). Rain already shows that compute itself runs on the WebGL fallback, but **indirect draw does not**.
- **Order:** the vertex shader indexes `visNear[instanceIndex]`, so the instance order is arbitrary each frame. Nothing in the material may depend on the instance order, and it doesn't.
- **Shadows:** grass doesn't cast (`castShadow = false`), so there is no second cull for the shadow camera.

---

## 2. Blade shape and motion

### 2.1 Geometry and segments

| Band | Segments | Triangles | Used for |
|---|---|---|---|
| near (< 15 m) | 7 | 13 | Curvature that reads in shots 05 and 06 |
| far (≥ 15 m) | 3 | 5 | Same material; the curve is sampled coarsely |

Today's `bladeGeometry()` (5 segments, 9 triangles) already has the right topology: `uv.y = t` and `uv.x = across`. Make `SEGMENTS` a parameter and build two geometries.
The vertex shader is shared because it is written in `t` and `across` only.
**Taper:** keep the full width until `t = 0.7`, then go linearly to 0 at the tip (ART_TARGETS: "100% → 0% over the top 30%"). That is `widthAt(t) = w · min(1, (1 − t) / 0.3)`, replacing today's `1 − 0.7t`.

### 2.2 A length-preserving quadratic Bézier (replaces `t²` + `droop`)

The blade lives in its own vertical plane, spanned by `up` and the horizontal **bend direction** `b`.

```
θrest  = clumpFan (10–35°, from §2.3) + per-blade lean
θwind  = wind.strength · (0.06 + 0.6·gust(clumpCentre)) / stiffness       // stiffness 0.6–1.4 per blade
       + flutter(clumpPhase + seed·0.7, 2.7) · wind.strength · 0.08
b      = normalize( mix(restDir, windDir, saturate(θwind / (θrest + θwind + 1e-3))) )
θ      = min(θrest + θwind, 1.35 rad)                                    // ≈ 77°; past this the tip droops
P2 (tip)     = h · ( up·cos θ + b·sin θ )
P1 (control) = h · ( up·0.62  + b·sin θ · 0.33 )                         // control stays high ⇒ the tip arcs over
B(t)  = 2t(1−t)·P1 + t²·P2                 B′(t) = 2(1−2t)·P1 + 2t·P2
L     ≈ (2·(|P1| + |P2−P1|) + |P2|) / 3    // arc-length estimate of the control polygon
B(t) *= h / L                                // length preserved: blades don't stretch in gusts
```

- **Droop for free.** Once `cos θ < 0.62` the tip falls below the control point, and the blade arcs over.
  For the 8–15% dead blades, and long blades (`h > 0.35 m`), add `+0.25 rad` to `θrest`. That gives the "tip droop of 10–25% of the length" from ART_TARGETS.
- **Clump-coherent motion (Tsushima).** Sample the gust and flutter phase at the **clump centre**, not at the blade, so a clump moves as one unit. Per-blade stiffness only shifts the amplitude.
  Sample the gust once per blade in the vertex shader (it already is, `g = varying(gust(base.xz))`).
- **Gust band "lighter backs" (shot 06).** When `θwind` is large, `b ≈ windDir` and the blade's back face turns toward a camera downwind of it.
  In the fragment shader, `faceDirection < 0` selects the **back albedo** (×1.25, shifted 6° toward yellow) and adds translucency (§3.3). The gust front then shows as a lighter band, as the Designer asked.
- **Tangent and normal:** `T = normalize(B′(t))`, `N0 = normalize(cross(T, side))`, where `side = (−sin a, 0, cos a)`.
  At rest, `cross(up, side) = facing`, so the sign is right. Keep today's rounded normal, `N = normalize(N0 + side·across·1.6)`, then lean it toward up by 0.35 (today 0.45), and send it to view space as now.

### 2.3 Clumps (CPU placement, replaces the rejection loop)

```
for each clump centre c from a jittered grid, spacing 0.30 m:
    p = densityMask(c)                         // today's p: splat × clump noise × stream mask × avoid[]
    if rand() > p: continue
    k  = round(lerp(5, 15, rand()))            // blades per clump
    r  = lerp(0.04, 0.10, rand())              // clump radius ⇒ 8–20 cm wide
    hC = lerp(0.6, 1.4, rand()) · patch(c)     // patch = low-frequency simplex, 3–6 m
    colourSeed = rand()                         // shared hue/value jitter
    restDir0  = random horizontal unit
    for j < k:
        x = c + gaussian2(r·0.5)
        out = normalize(x − c)                  // fan out from the centre
        fan = lerp(10°, 35°, rand())
        emit blade: base x, facing = atan2(out) + (rand()−0.5)·40°,
                    restDir = normalize(out·0.7 + restDir0·0.3), θrest = fan,
                    h = hC · lerp(0.8, 1.2, rand()) · tallBase, stiffness = lerp(0.6, 1.4, rand()),
                    seed = rand(), dead = rand() < 0.12
```

**Per-blade attributes (3 × vec4, 48 B per blade, 11.5 MB at 240 k):**

| Attr | x | y | z | w |
|---|---|---|---|---|
| `iPos` | base x | base y | base z | facing angle |
| `iPar` | height h | width w | θrest (rad) | seed |
| `iClump` | restDir angle | stiffness | clump colour seed | packed: `dead (0/1) + clumpPhase·0.5` |

`clumpPhase` can simply be `hash(clumpIndex)`. The gust is sampled at the blade base (clumps are under 20 cm, so this is visually the same as the centre). That saves storing the centre.
**The count stays the same.** `count` still means blades: the loop stops at `count`.
**Why not GPU Worley?** TSL's `mx_worley_noise_float` (`src/nodes/materialx/MaterialXNoise.js:1002`) returns the *distance* to the cell feature, not its id or centre. A clump needs a shared id, and placement is on the CPU already.

### 2.4 View-space thickening (the Tsushima trick)

Edge-on blades collapse to sub-pixel lines that pick up only specular, which is the "grey-blue sticks" problem.
Swing the width axis toward the camera's horizontal perpendicular as the blade turns edge-on:

```
Vh    = normalize( (cameraPosition − base).xz )                 // horizontal view dir
edge  = 1 − abs(dot(facing.xz, Vh))                            // 0 face-on … 1 edge-on
sideV = vec3(−Vh.y, 0, Vh.x) · sign(dot(side.xz, vec2(−Vh.y, Vh.x)))   // keep winding stable
sideW = normalize( mix(side, sideV, edge · 0.6) )               // 0.6: keep some real orientation
position += sideW · across · widthAt(t)
```

It costs about 10 ALU. The normal still comes from the true `side` (§2.2), so lighting stays physical and only the silhouette is widened.
Reference: [GodotGrass](https://github.com/2Retr0/GodotGrass) (implements the trick from the Tsushima GDC talk); [GDC Vault](https://gdcvault.com/play/1027214/).

---

## 3. Shading

### 3.1 Albedo and colour variation (ART_TARGETS §1, in linear values)

Write the values as **linear `vec3(...)`**, not `color(0x…)`. `color(hex)` is converted from sRGB, which is why today's `c0 = 0x13200a` lands at about linear `0.007, 0.014, 0.003`, darker than the target.

| Zone | Linear albedo |
|---|---|
| root (t < 0.15) | `0.015, 0.025, 0.006` |
| mid (blend) | `0.06–0.10, 0.12–0.18, 0.02–0.035`, average `0.08, 0.15, 0.03` |
| fresh tip | `0.14, 0.22, 0.04` |
| dead tip (12% of blades, top 20–40%) | `0.28, 0.22, 0.09` |
| back face | front × 1.25, hue −6° (toward yellow) |

```
base    = mix(root, mid, smoothstep(0.0, 0.35, t)) → mix(·, tip, smoothstep(0.55, 1.0, t))
clumpV  = 1 + (clumpColourSeed − 0.5) · 0.30                   // ±15 % value
clumpH  = (clumpColourSeed2 − 0.5) · 16°                        // ±8° hue (yellow-green ↔ blue-green)
patch   = simplex(base.xz / 4.5) → ±8 % value, ±4° hue           // 3–6 m patches; CPU or mx_noise_float
albedo  = hueShift(base, clumpH + patchH) · clumpV · patchV
albedo  = dead ? mix(albedo, deadTip, smoothstep(0.6, 0.8, t)) : albedo
```

A cheap hue shift that stays in gamut: rotate around the grey axis with Rodrigues (3 dot products), or just `mix` toward `vec3(0.10, 0.15, 0.02)` (yellow-green) or `vec3(0.05, 0.15, 0.06)` (blue-green). Either is fine at ±8°.

### 3.2 Why it reads grey, and the two-line fix

From the r187 source:
- `specularF90 = mix(specularIntensity, 1, metalness)` and `specularColor = F0 × specularIntensity` (`src/materials/nodes/MeshPhysicalNodeMaterial.js:405-407`). **For a dielectric, `specularIntensity` scales the grazing (F90) reflectance too.**
- `aoNode` multiplies indirect **diffuse** and, through a roughness-aware specular-occlusion term, **indirect specular** (`src/nodes/functions/PhysicalLightingModel.js:904-928`).

Today the ×0.35 root AO is baked into the **albedo**, so it never reaches the specular. The overcast IBL (sky ≈ linear 0.66–0.82 × `environmentIntensity` 0.9) therefore reflects at grazing angles with F90 = 0.3 over a 0.05 albedo. The specular wins, and the field goes grey-blue. The fix:

```js
const NdotV = normalView.dot(positionViewDirection).abs();            // view-space, per fragment
mat.specularIntensityNode = mix(0.5, 0.7, wet.film)                    // F0 ≈ 0.02–0.03 per ART_TARGETS
    .mul(smoothstep(0.05, 0.45, NdotV))                                // facing mask: edge-on ⇒ no sky sheen
    .mul(mix(0.35, 1.0, wet.film.mul(midline)));                       // wet: highlight line on the midline only
// midline = 1 − smoothstep(0.08, 0.35, abs(across))
mat.aoNode = mix(0.55, 1.0, t.pow(0.6))                               // root AO, now reaching the specular too
    .mul(fieldOcclusion);                                              // optional: 0.7 deep in dense clumps
// …and remove the ×0.35 from the albedo (ART_TARGETS: fake root AO ×0.55, via aoNode)
mat.roughnessNode = mix(0.62, 0.40, wet.film);                         // dry 0.55–0.7, wet 0.35–0.45
```

### 3.3 Translucency: `MeshSSSNodeMaterial` vs a custom sky term

**Source facts** (`src/materials/nodes/MeshSSSNodeMaterial.js`): the scatter is added in `SSSLightingModel.direct()` only, so it applies **once per direct light**, multiplied by that light's (shadowed) colour.
`thicknessAmbientNode` is *inside* that product, so it is not real ambient. The hemisphere light and the IBL never contribute.

Our scene is lit mostly by the overcast **IBL** (`scene.environmentIntensity = 0.9`) plus a hemisphere light of 0.12. The sun (1.5) is shadowed under the trees.
**So `MeshSSSNodeMaterial` alone gives no glow in Overcast, and almost none in shadow.**

| Option | Overcast | Sun breaks | Cost | Verdict |
|---|---|---|---|---|
| **A. Custom sky back-light** in `emissiveNode` | ✅ | ✅ (add a sun term) | ≈ 15 ALU | **Use this.** It is what ART_TARGETS specifies |
| **B. `MeshSSSNodeMaterial`** | ❌ | ✅ sun only, correctly shadowed | free | An add-on for "After rain" if A's sun term looks flat |
| C. Wrap lighting (`(N·L + w)/(1 + w)`) | ❌ (direct only) | partly | free | No: it brightens the front instead of transmitting |

**Option A (thin-sheet transmission).** The back face receives the irradiance of the hemisphere behind the blade, and a fraction τ leaves through the front:

```
Nf      = N · faceDirection                         // normal toward the viewer (world space)
backUp  = saturate(0.5 − 0.5·Nf.y)                  // how much the back side faces the sky
Eback   = mix(groundIrr, skyIrr, backUp)             // skyIrr ≈ mix(atmosphere.skyHorizon, skyTop, 0.5)·envIntensity
                                                     // groundIrr ≈ linear(0.025, 0.024, 0.016) (hemi ground)
view    = pow(1 − abs(Nf·V), 1.5)·0.5 + 0.5          // stronger at glancing, never 0
sunT    = pow(saturate(dot(−V, L_sun)), 4) · sunColor · sunShadow · 0.6   // only if the shadow node is reachable; else drop it
trans   = transColor(0.20, 0.30, 0.04) · (Eback·view + sunT) · strength(0.30) · t.pow(0.7) · exposure
mat.emissiveNode = trans · (backFace ? 1.4 : 1.0)    // back faces in a gust glow more
```

- Use `atmosphere.skyTop` / `skyHorizon` from `sky.js`. Grades (and the Dusk preset) then darken the glow automatically.
- **`exposure`** is today `1`. Later it comes from the rain collision height map (RESEARCH_01 §B.5 item 2), so grass under the oak glows less.
- The current `emissiveNode = albedo·(0.6,0.8,0.3)·t·0.06` is a constant glow with no direction. Option A replaces it.
- Lightning: multiply `skyIrr` by `1 + weather.flash·2` (the sky already does this) so the field flashes with the sky.

### 3.4 What "done" looks like (from ART_TARGETS §1, for QA)

- **Shot 06** `?cam=-8,1.0,12,0,0.6,6`: green, not grey, everywhere. A gust band lightens as it rolls toward the camera.
- **Shot 05** foreground: curved blades, clumps with soil between them, no black or blue-grey spikes.
- **Shot 02**: a soft continuous meadow on the left bank with no "comb" against the sand.
- **Perf:** grass triangles drawn (`renderer.info.render.triangles`, grass only) ≤ 0.9 M on "high" at the default camera. Compare with 2.16 M in `PERF.md`.

---

## 4. Code skeleton mapped onto `src/grass.js`

This is pseudo-TSL: it shows structure and names, not compile-tested code. The imports are as in the file today, plus `attribute`, `normalView`,
`positionViewDirection`, `uniform`, `varyingProperty`, `select`, `sign` and `inversesqrt`. Everything here exists in r187 under those names.

```js
// ── grass.js ────────────────────────────────────────────────────────────────
const TILE = 10, MARGIN = 0.6;
const DENS = [[12, 1], [30, 0.35], [55, 0.12], [70, 0]];                 // shared CPU/TSL

function bladeGeometry(segments) { /* today's code, SEGMENTS → segments */ }

// (§2.3) replaces the rejection loop; returns Float32Arrays + count
function placeClumps(count, avoid, rand) { … return { pos, par, clump, n }; }

// (§1.1) bucket blades into 10 m tiles, sort each tile by seed, build bounds
function buildTiles({ pos, par, clump, n }, geoNear, geoFar, material) {
  const buckets = new Map();                     // key = ix + iz*13
  for (let i = 0; i < n; i++) bucket(buckets, i, pos);
  const tiles = [];
  for (const ids of buckets.values()) {
    ids.sort((a, b) => par[a*4+3] - par[b*4+3]); // seed ascending ⇒ prefix = uniform subsample
    const attrs = {                               // built once, shared by both bands ⇒ one GPU buffer each
      iPos:   new THREE.InstancedBufferAttribute(gather(pos, ids), 4),
      iPar:   new THREE.InstancedBufferAttribute(gather(par, ids), 4),
      iClump: new THREE.InstancedBufferAttribute(gather(clump, ids), 4),
    };
    const mk = (src) => {
      const g = new THREE.BufferGeometry();
      g.setIndex(src.index);                     // shared index/position/uv buffers
      g.setAttribute('position', src.attributes.position);
      g.setAttribute('uv', src.attributes.uv);
      for (const k in attrs) g.setAttribute(k, attrs[k]);
      g.boundingBox = tileBox(attrs.iPos.array, attrs.iPar.array, MARGIN);
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      return g;
    };
    const near = mk(geoNear), far = mk(geoFar);
    const mesh = new THREE.Mesh(near, material);
    mesh.count = ids.length; mesh.frustumCulled = true;
    mesh.receiveShadow = true; mesh.castShadow = false;
    tiles.push({ mesh, near, far, n: ids.length, box: near.boundingBox });
  }
  return tiles;
}

// (§2, §3) one material for every tile and both bands
function grassMaterial() {
  const iPos = attribute('iPos', 'vec4'), iPar = attribute('iPar', 'vec4'), iClump = attribute('iClump', 'vec4');
  const base = iPos.xyz, ang = iPos.w;
  const h = iPar.x, w = iPar.y, thetaRest = iPar.z, seed = iPar.w;
  const restAng = iClump.x, stiff = iClump.y, cSeed = iClump.z;
  const dead = iClump.w.greaterThanEqual(1.0), cPhase = iClump.w.fract().mul(2.0);
  const t = uv().y, across = uv().x.sub(0.5);

  const facing = vec3(cos(ang), 0, sin(ang)), side = vec3(sin(ang).negate(), 0, cos(ang));
  const g = varying(gust(base.xz));
  const dist = base.sub(cameraPosition).length();

  const vN = varyingProperty('vec3', 'vGrassN'), vBack = varyingProperty('float', 'vGrassBack'); // as in webgpu_struct_drawindirect
  const position = Fn(() => {
    // §2.2 bend
    const thW = wind.strength.mul(float(0.06).add(g.mul(0.6))).div(stiff)
               .add(flutter(cPhase.mul(6.28).add(seed.mul(0.7)), float(2.7)).mul(wind.strength).mul(0.08));
    const restDir = vec3(cos(restAng), 0, sin(restAng));
    const wDir = vec3(wind.direction.x, 0, wind.direction.y);
    const b = normalize(mix(restDir, wDir, thW.div(thetaRest.add(thW).add(1e-3)).saturate()));
    const th = thetaRest.add(select(dead, 0.25, 0)).add(thW).min(1.35);
    const P2 = vec3(0, cos(th), 0).add(b.mul(sin(th))).mul(h);
    const P1 = vec3(0, 0.62, 0).add(b.mul(sin(th).mul(0.33))).mul(h);
    const L  = P1.length().add(P2.sub(P1).length()).mul(2).add(P2.length()).div(3);
    const s  = h.div(L);
    const B  = P1.mul(t.mul(t.oneMinus()).mul(2)).add(P2.mul(t.mul(t))).mul(s);
    const dB = P1.mul(t.mul(2).oneMinus().mul(2)).add(P2.mul(t.mul(2)));
    // §1.2 density fade + §2.1 taper + §2.4 view-space widening
    const dens = densityTSL(dist);
    const fade = smoothstep(dens, dens.sub(0.08), seed);
    const wAt  = w.mul(t.oneMinus().div(0.3).min(1)).mul(fade).mul(inversesqrt(dens.max(0.12)));
    const Vh = normalize(cameraPosition.xz.sub(base.xz));
    const edge = abs(dot(facing.xz, Vh)).oneMinus();
    const perp = vec3(Vh.y.negate(), 0, Vh.x);
    const sideV = perp.mul(sign(dot(side, perp)));
    const sideW = normalize(mix(side, sideV, edge.mul(0.6)));
    // normal from the true geometry (§2.2)
    const N0 = normalize(cross(normalize(dB), side));
    vN.assign(normalize(mix(normalize(N0.add(side.mul(across.mul(1.6)))), vec3(0, 1, 0), 0.35)));
    vBack.assign(thW.saturate());
    return base.add(B).add(sideW.mul(across.mul(wAt)));
  })();

  const mat = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide });
  mat.positionNode = position;
  mat.normalNode = cameraViewMatrix.mul(vec4(vN, 0)).xyz.normalize().mul(faceDirection);

  // §3.1 albedo
  const albedo = grassAlbedo(t, cSeed, base.xz, dead, faceDirection);   // linear vec3 targets
  const wet = wetSurface(albedo, float(0.62), float(0.3));
  mat.colorNode = wet.albedo;
  mat.roughnessNode = mix(0.62, 0.40, wet.film);
  // §3.2 the grey fix
  const NdotV = normalView.dot(positionViewDirection).abs();
  const midline = smoothstep(0.08, 0.35, abs(across)).oneMinus();
  mat.specularIntensityNode = mix(0.5, 0.7, wet.film).mul(smoothstep(0.05, 0.45, NdotV))
                                .mul(mix(0.35, 1.0, wet.film.mul(midline)));
  mat.aoNode = mix(0.55, 1.0, t.pow(0.6));
  // §3.3 sky back-light
  mat.emissiveNode = skyTranslucency(vN.mul(faceDirection), t, vBack);
  return mat;
}

// public API (main.js: replace `scene.add(grass.mesh)` with `scene.add(grass.group)`, and call update each frame)
export function createGrass({ count = 160000, avoid = [] } = {}) {
  const data = placeClumps(count, avoid, mulberry32(7));
  const geoNear = bladeGeometry(7), geoFar = bladeGeometry(3);
  const material = grassMaterial();
  const tiles = buildTiles(data, geoNear, geoFar, material);
  const group = new THREE.Group(); group.name = 'grass';
  tiles.forEach((t) => group.add(t.mesh));
  const _p = new THREE.Vector3();
  function update(camera) {                       // §1.2, ~110 tiles, < 0.05 ms JS
    for (const t of tiles) {
      const d = t.box.distanceToPoint(camera.getWorldPosition(_p));
      t.mesh.count = Math.ceil(t.n * densityJS(d));
      const g = d < 15 ? t.near : t.far;
      if (t.mesh.geometry !== g) t.mesh.geometry = g;
    }
  }
  return { group, update, count: data.n };
}
```

**Integration notes**
- **`main.js`:** `scene.add(grass.group)` and call `grass.update(camera)` in the frame loop, before `post.render()` (next to `rain.update`).
  The stats line uses `grass.count`, which is unchanged.
- **Geometry swap:** changing `mesh.geometry` between two geometries with the same attribute layout reuses the same pipeline. It does create a new render object the first time, so **precompile both bands** in the quick-wins `compileAsync` step. To do that, briefly put one near and one far tile in view, or compile a dummy mesh of each.
- **Visual regression:** blade placement changes completely, so QA's grass baselines must be regenerated (TEAM.md rule 6). The `?freeze` / seed path keeps them deterministic, because `mulberry32(7)` still drives placement.
- **Phase-2 switch:** `if (renderer.backend.isWebGPUBackend && Q.indirectGrass)`, build §1.3 instead of the tiles. The same `grassMaterial()` works if `iPos`/`iPar`/`iClump` come from `blades.element(visNear.element(instanceIndex))` instead of `attribute()`. Wrap the three reads in one function so the rest of the graph is shared.

## 5. Risks and open questions

1. **`compileAsync` and the two bands.** See the integration notes. Without precompiling, the first time a tile crosses 15 m can hitch.
2. **About 110 meshes instead of 1** adds CPU-side render-list cost of around 0.1 ms (est.). If the timing overlay disagrees, merge the far band into fewer, larger tiles (20 m).
3. **Hue shift:** the Designer should sign off on clump and patch hue ±8° against shot 06 before tuning anything else, because it dominates how the field reads.
4. **`sunShadow` in a custom emissive:** the shadow factor isn't directly available outside the lighting model. Either drop the sun term (overcast is the default grade) or use option B (`MeshSSSNodeMaterial`) for the sun lobe, which gets the shadowed light colour for free. Its `thicknessColorNode` must be non-null to enable it, and set `thicknessAmbientNode = 0`.
5. **Wind direction in `b`:** blades bend *downwind*. If the gust band reads better as darker rather than lighter for the default sun position, flip the back-face multiplier rather than the physics.

## Sources
- three r187 source (local `node_modules/three`; files and lines inline above). Example: [webgpu_struct_drawindirect](https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_struct_drawindirect.html), [webgpu_materials_sss](https://threejs.org/examples/webgpu_materials_sss.html).
- Ghost of Tsushima, "Procedural Grass" (Eric Wohllaib, GDC 2021): [GDC Vault](https://gdcvault.com/play/1027214/). The clumping, view-space widening and per-clump motion come from it, via [GodotGrass](https://github.com/2Retr0/GodotGrass).
- Bézier blades and Voronoi clumps: [Unity Grass (Cain Rademan)](https://cainrademan.github.io/Unity-Grass/).
- Compute cull + indirect in three.js/WebGPU: [False Earth (Codrops 2026)](https://tympanus.net/codrops/2026/04/21/false-earth-from-webgl-limits-to-a-webgpu-driven-world/). Mesh-shader grass for the LOD banding idea: [AMD GPUOpen](https://gpuopen.com/learn/mesh_shaders/mesh_shaders-procedural_grass_rendering/).
- Translucency model: Barré-Brisebois & Bouchard, GDC 2011 ([EA](https://ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look)). This is what `MeshSSSNodeMaterial` implements.
