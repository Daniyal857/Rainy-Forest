// Perf budget collector (roadmap 7.7). Feeds docs/PERF.md.
//
// For each quality preset, boots the app headless and records, for one full
// animation frame (shadow + scene MRT pass + SSR + bloom + output):
//   draw calls, triangles, compute dispatches, texture / geometry / buffer
//   memory from renderer.info, programs, render targets, load time, bytes
//   fetched, and JS heap.
//
//   npm run test:perf                       # WebGPU, low/high/ultra
//   BACKENDS=webgpu,webgl PRESETS=high npm run test:perf
//
// SwiftShader frame times are NOT representative of real GPUs, so no fps is
// reported here; use the timing overlay (roadmap 1.1) on real hardware.
import fs from 'fs';
import path from 'path';
import { ROOT, startServer, launch, openScene, waitFrames } from './lib.mjs';

const presets = (process.env.PRESETS || 'low,high,ultra').split(',');
const backends = (process.env.BACKENDS || 'webgpu').split(',');
const CAM = '-4.5,2.6,15.5,0.5,1.3,0';

// Texture memory breakdown: renderer.info only keeps totals, and its per-texture
// sizes live in a WeakMap (Info.memoryMap). Record (texture → bytes) as three
// stores them. Harness-only instrumentation.
const TEX_HOOK = `(() => {
  const recs = window.__qaTex = new Map();
  const set = WeakMap.prototype.set;
  WeakMap.prototype.set = function (k, v) {
    if (k && k.isTexture && typeof v === 'number') recs.set(k, v);
    return set.call(this, k, v);
  };
})();`;

const server = await startServer();
const browser = await launch();
const rows = [];
const mb = (b) => (b / 1048576).toFixed(1);

for (const backend of backends) {
  for (const q of presets) {
    const url = `${server.url}?nogui&q=${q}&cam=${CAM}${backend === 'webgl' ? '&webgl' : ''}`;
    try {
      const { page, loadMs, status, backend: actual } = await openScene(browser, url, { width: 1280, height: 720, initScripts: [TEX_HOOK] });
      await page.waitForLoadState('networkidle');
      await waitFrames(page, 4);
      const r = await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
        const f = window.__forest, i = f.renderer.info;
        let meshes = 0, instanced = 0, instances = 0;
        f.scene.traverse((o) => { if (o.isMesh) { meshes++; if (o.count > 1 || o.isInstancedMesh) { instanced++; instances += o.count; } } });
        const res2 = performance.getEntriesByType('resource');
        const sum = (re) => res2.filter((e) => re.test(e.name)).reduce((a, e) => a + (e.encodedBodySize || e.transferSize || 0), 0);
        const groups = {};
        for (const [t, bytes] of window.__qaTex || []) {
          if (t.isDisposed || !(bytes > 0)) continue;
          const img = t.image || {};
          const full = img.currentSrc || img.src || '';
          const src = full.startsWith('data:') ? '' : full.split('/').pop().split('?')[0];
          const kind = t.isDepthTexture ? 'depth' : t.isRenderTargetTexture ? 'render target'
            : full.startsWith('data:') ? 'ez-tree embedded (data URI)' : src ? 'file' : 'data texture';
          const key = `${kind}: ${src || t.name || ''}`;
          groups[key] = groups[key] || { n: 0, bytes: 0, size: `${img.width}x${img.height}` };
          groups[key].n++; groups[key].bytes += bytes;
        }
        res({ groups,
          drawCalls: i.render.drawCalls, frameCalls: i.render.frameCalls, triangles: i.render.triangles,
          compute: i.compute.frameCalls, mem: { ...i.memory },
          meshes, instanced, instances,
          heap: performance.memory ? performance.memory.usedJSHeapSize : 0,
          net: { js: sum(/\.m?js(\?|$)/), tex: sum(/\/textures\//), model: sum(/\/models\//), all: sum(/./) },
        });
      }))));
      await page.close();
      rows.push({ backend: actual, q, loadMs, status, ...r });
      console.log(`${backend}/${q}: ${r.drawCalls} draws, ${(r.triangles / 1e6).toFixed(2)} M tris, tex ${mb(r.mem.texturesSize)} MB, load ${(loadMs / 1000).toFixed(1)} s`);
    } catch (e) {
      console.log(`${backend}/${q}: FAILED ${e.message}`);
    }
  }
}

for (const r of rows) {
  console.log(`\n${r.backend}/${r.q} — texture memory by source (top 25):`);
  const g = Object.entries(r.groups).sort((a, b) => b[1].bytes - a[1].bytes);
  const total = g.reduce((a, [, v]) => a + v.bytes, 0);
  for (const [k, v] of g.slice(0, 25)) console.log(`  ${mb(v.bytes).padStart(6)} MB  ×${v.n}  ${v.size.padEnd(10)} ${k}`);
  console.log(`  ${mb(total).padStart(6)} MB  total of ${g.length} groups`);
}
fs.mkdirSync(path.join(ROOT, 'test-results'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'test-results', 'perf.json'), JSON.stringify(rows, null, 2));

console.log('\n| backend | preset | draw calls | render passes | triangles | compute | textures (MB) | attributes+index (MB) | storage (MB) | programs | RTs | GPU total (MB) | JS heap (MB) | load (s) |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  const m = r.mem;
  console.log(`| ${r.backend} | ${r.q} | ${r.drawCalls} | ${r.frameCalls} | ${(r.triangles / 1e6).toFixed(2)} M | ${r.compute} | ${mb(m.texturesSize)} (${m.textures}) | ${mb(m.attributesSize + m.indexAttributesSize)} | ${mb(m.storageAttributesSize)} | ${m.programs} | ${m.renderTargets} | ${mb(m.total)} | ${mb(r.heap)} | ${(r.loadMs / 1000).toFixed(1)} |`);
}
if (rows[0]) console.log(`\nnetwork (dev server, uncompressed): js ${mb(rows[0].net.js)} MB · textures ${mb(rows[0].net.tex)} MB · models ${mb(rows[0].net.model)} MB · all ${mb(rows[0].net.all)} MB`);
await browser.close();
await server.close();
