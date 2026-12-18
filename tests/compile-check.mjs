// Shader compile check (roadmap 7.2).
//
// Boots the app headless on the WebGPU and the WebGL 2 backend and fails on
// any WGSL / GLSL / TSL compile error, WebGPU validation error, uncaught page
// error or console.error. After the loader is gone it renders from three
// more cameras (so meshes outside the start frustum get pipelines too), and
// the `-nopost` modes cover the plain renderer.render() path.
//
// Headless WebGPU: SwiftShader destroys the device on the first canvas present,
// which silently hides every later shader error. tests/lib.mjs installs an
// offscreen swap-chain shim so the device stays alive (see WEBGPU_OFFSCREEN_SHIM).
//
//   npm run test:compile                 # all modes
//   MODES=webgl npm run test:compile     # subset: webgpu,webgl,webgl-nopost,webgpu-nopost
//   BASE_URL=http://localhost:5173 ...   # reuse a running dev server
//
// The known benign Dawn message "Instance dropped in popErrorScope" is ignored.
import { PNG } from 'pngjs';
import { startServer, launch, openScene, waitFrames, isBenign, captureWebGPU } from './lib.mjs';

const ALL = {
  webgpu: 'nogui&q=low',
  webgl: 'nogui&q=low&webgl',
  'webgpu-nopost': 'nogui&q=low&nopost',
  'webgl-nopost': 'nogui&q=low&webgl&nopost',
};
// Known failures, tracked in the roadmap. They are reported but don't fail the
// run; if one starts passing the run fails so the entry gets removed.
// STRICT=1 treats them as normal failures.
const XFAIL = {
  'webgpu-nopost': '7.6: material mrtNode without a renderer MRT → empty fragment output, whole frame black',
  'webgl-nopost': '7.6: material mrtNode without a renderer MRT → terrain/rock draws dropped',
};
const strict = process.env.STRICT === '1';
const modes = (process.env.MODES || Object.keys(ALL).join(',')).split(',').map((s) => s.trim()).filter(Boolean);

// What counts as a failure in the console. Errors always fail (unless benign);
// warnings fail only when they look shader/pipeline related.
const SHADER_RE = /WGSL|GLSL|shader|TSL|compil|GPUValidationError|validation|pipeline|link(ing)? error|Node(Material|Builder)|GL_INVALID/i;
const classify = ({ type, text }) => {
  if (isBenign(text)) return null;
  if (type === 'pageerror' || type === 'error') return 'error';
  if (type === 'warning' && SHADER_RE.test(text)) return 'shader-warning';
  return null;
};

function lumaStats(d) {
  let s = 0, s2 = 0, n = 0;
  for (let i = 0; i < d.length; i += 16) { // every 4th pixel is plenty
    const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    s += l; s2 += l * l; n++;
  }
  const mean = s / n;
  return { mean, sd: Math.sqrt(Math.max(0, s2 / n - mean * mean)) };
}

const server = await startServer();
const browser = await launch();
let failed = 0;
console.log(`compile-check against ${server.url}  modes=${modes.join(',')}`);

for (const mode of modes) {
  const q = ALL[mode];
  if (!q) { console.error(`unknown mode ${mode}`); failed++; continue; }
  const t0 = Date.now();
  const problems = [];
  let info = '';
  try {
    const { page, logs, status, backend } = await openScene(browser, `${server.url}?${q}`, { width: 480, height: 270 });
    const wantGPU = mode.startsWith('webgpu');
    if (wantGPU && backend !== 'WebGPU') problems.push(`expected WebGPU backend, got "${backend}" (adapter unavailable?)`);
    if (!wantGPU && !/WebGL/.test(backend)) problems.push(`expected WebGL backend, got "${backend}"`);
    if (status !== 'done') problems.push(`loader ended with status "${status}"`);
    if (status === 'done') {
      await waitFrames(page, 3);
      // render from more cameras so objects outside the start frustum get
      // their pipelines built too (compileAsync() would compile against the
      // plain canvas target, i.e. the ?nopost path, which has its own modes)
      for (const cam of [[-8, 14, 10, -8, 0, 0], [4.5, 1.3, 3.5, 3, 0, -3], [-30, 20, -30, 0, 0, 0]]) {
        await page.evaluate((c) => {
          const f = window.__forest;
          f.controls.autoRotate = false;
          f.camera.position.set(c[0], c[1], c[2]); f.controls.target.set(c[3], c[4], c[5]); f.controls.update();
        }, cam);
        await waitFrames(page, 2);
      }
      await waitFrames(page, 3);
      // async pipeline creation reports its errors a little later
      await page.waitForTimeout(+(process.env.SETTLE_MS || 3000));
      await waitFrames(page, 2);
      // pixel sanity: a frame that is (almost) one flat colour means the GPU
      // silently dropped the frame, e.g. an invalid WebGPU pipeline that never
      // reported an error
      const img = wantGPU ? await captureWebGPU(page) : PNG.sync.read(await page.screenshot({ timeout: 180000 }));
      if (!img) problems.push('[blank] could not read back the frame');
      else {
        const { mean, sd } = lumaStats(img.data);
        if (mean < 6 || sd < 3) problems.push(`[blank] frame is flat (mean luma ${mean.toFixed(1)}, sd ${sd.toFixed(1)})`);
      }
      info = await page.evaluate(() => {
        const i = window.__forest.renderer.info;
        return `programs=${i.memory.programs} drawCalls=${i.render.drawCalls}`;
      });
    }
    const seen = new Map();
    for (const l of logs) {
      const kind = classify(l);
      if (!kind) continue;
      const msg = `[${kind}] ${l.text.split('\n').slice(0, 6).join('\n    ')}`;
      seen.set(msg, (seen.get(msg) || 0) + 1);
    }
    for (const [msg, n] of seen) problems.push(n > 1 ? `${msg}\n    (×${n})` : msg);
    await page.close();
  } catch (e) {
    problems.push(`[harness] ${e.message}`);
  }
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  const xfail = !strict && XFAIL[mode];
  if (problems.length && xfail) {
    console.log(`✗ ${mode} (${secs}s) ${info}  — known failure, not counted (${xfail})`);
    for (const p of problems.slice(0, 4)) console.log('    ' + p.split('\n')[0]);
  } else if (problems.length) {
    failed++;
    console.log(`✗ ${mode} (${secs}s) ${info}`);
    for (const p of problems.slice(0, 20)) console.log('    ' + p);
    if (problems.length > 20) console.log(`    … ${problems.length - 20} more`);
  } else if (xfail) {
    failed++;
    console.log(`✓ ${mode} (${secs}s) ${info}  — UNEXPECTED PASS: remove it from XFAIL`);
  } else {
    console.log(`✓ ${mode} (${secs}s) ${info}`);
  }
}

await browser.close();
await server.close();
const known = strict ? 0 : modes.filter((m) => XFAIL[m]).length;
console.log(failed ? `\n${failed} mode(s) failed` : `\nno unexpected failures${known ? ` (${known} known failure(s) listed above)` : ''}`);
process.exit(failed ? 1 : 0);
