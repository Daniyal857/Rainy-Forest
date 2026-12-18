// Shared helpers for the headless test scripts (compile check, visual regression, perf).
//
// - startServer(): boots the Vite dev server on a free port (or reuses BASE_URL).
// - launch(): Chromium with SwiftShader for both WebGL 2 and WebGPU.
// - openScene(): loads the app, collects console/page errors, waits for the loader.
//
// Determinism hook (roadmap 7.4): until the app has a native `?seed=&freeze`
// mode, `freeze: 'shim'` injects an init script that pins performance.now()
// (so the app's clock, wind, rain and lightning stay at t=0) and seeds
// Math.random. Set VR_FREEZE=native to use the app's own URL params instead,
// once the Lead lands 7.4.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';

const require = createRequire(import.meta.url);
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Console text that is known noise and must never fail a test. */
export const BENIGN = [
  /Instance dropped in popErrorScope/i,
  /GPU stall due to ReadPixels/i,
  /\[vite\]/i,
  /Download the React DevTools/i,
];

export async function startServer() {
  if (process.env.BASE_URL) return { url: process.env.BASE_URL.replace(/\/?$/, '/'), close: async () => {} };
  const { createServer } = await import('vite');
  const server = await createServer({
    root: ROOT, logLevel: 'error', clearScreen: false,
    server: { port: 0, host: '127.0.0.1', hmr: false, watch: null, forwardConsole: false },
  });
  await server.listen();
  const addr = server.httpServer.address();
  return { url: `http://127.0.0.1:${addr.port}/`, close: () => server.close() };
}

export async function launch() {
  const { chromium } = require('playwright');
  return chromium.launch({
    channel: process.env.CH || undefined,
    args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader',
      '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
  });
}

// Pins the clock and seeds Math.random before any app code runs.
const FREEZE_SHIM = `(() => {
  const t0 = performance.now();
  performance.now = () => t0;
  let a = 0x2545F491;
  Math.random = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__QA_FROZEN = true;
})();`;


// Headless SwiftShader destroys the WebGPU device on the first canvas
// present ("Device was destroyed" → "Instance dropped in popErrorScope"), even
// for a raw WebGPU clear with no three.js. After that, pipeline errors are
// never reported. This shim redirects the canvas swap-chain texture to a
// plain offscreen texture, so nothing is presented and the device stays alive
// for the whole run. Harness-only; the app is untouched.
export const WEBGPU_OFFSCREEN_SHIM = `(() => {
  if (!self.GPUCanvasContext) return;
  const P = GPUCanvasContext.prototype;
  P.configure = function (cfg) { this.__qa = { cfg, tex: null }; };
  P.unconfigure = function () { this.__qa?.tex?.destroy(); this.__qa = null; };
  P.getConfiguration = function () { return this.__qa?.cfg ?? null; };
  P.getCurrentTexture = function () {
    const q = this.__qa, w = this.canvas.width, h = this.canvas.height;
    if (!q.tex || q.tex.width !== w || q.tex.height !== h) {
      q.tex?.destroy();
      q.tex = q.cfg.device.createTexture({
        size: [w, h], format: q.cfg.format, viewFormats: q.cfg.viewFormats || [],
        usage: (q.cfg.usage ?? 0) | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING,
      });
    }
    return q.tex;
  };
  // Without presentation there is no back-pressure: rAF keeps submitting
  // frames at 60 Hz while SwiftShader finishes a few per second, the GPU queue
  // grows without bound (GBs of RAM, mapAsync never resolves, the GPU process
  // wedges). Hold each rAF callback until the previous frame's work is done.
  let lastDone = null;
  const submit = GPUQueue.prototype.submit;
  GPUQueue.prototype.submit = function (cbs) {
    const r = submit.call(this, cbs);
    lastDone = this.onSubmittedWorkDone();
    return r;
  };
  const raf = self.requestAnimationFrame.bind(self);
  self.requestAnimationFrame = (cb) => {
    const wait = lastDone;
    return raf((ts) => (wait ? wait.then(() => cb(performance.now())) : cb(ts)));
  };
  self.__QA_OFFSCREEN = true;
})();`;

/**
 * Stops the app's animation loop after it has rendered frame `n` (counted by
 * renderer.info.frame), so the canvas holds exactly that frame while the
 * harness takes its screenshot or read-back. Pairs with the app's `?freeze`
 * (fixed 1/60 s steps): frame N is then the same on every run. Once halted,
 * every rAF callback is dropped and window.__qaHalted is set.
 */
export const haltAtFrame = (n) => `(() => {
  const raf = self.requestAnimationFrame.bind(self);
  const tick = (cb) => raf((ts) => {
    const f = self.__forest;
    // hold the loop until the harness says go (textures loaded), so the
    // first counted frame never sees half-streamed textures
    if (f && !self.__qaGo) { tick(cb); return; }
    if (f && f.renderer.info.frame >= ${n}) { self.__qaHalted = f.renderer.info.frame; return; }
    cb(ts);
  });
  self.requestAnimationFrame = tick;
})();`;

/** Waits until haltAtFrame() has stopped the loop; returns the halted frame number. */
export async function waitHalted(page, timeout = 300000) {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => { self.__qaGo = true; });
  await page.waitForFunction(() => self.__qaHalted !== undefined, null, { timeout, polling: 250 });
  // the loader fades out over 1.2 s; the canvas is static now, so just wait it out
  await page.waitForFunction(() => getComputedStyle(document.getElementById('loader')).opacity === '0', null, { timeout: 30000, polling: 200 });
  return page.evaluate(() => self.__qaHalted);
}

/**
 * Opens the scene and waits for the loader to finish (or show an error).
 * @returns {{ page, logs: {type,text}[], loadMs: number, status: string, backend: string }}
 */
export async function openScene(browser, url, { width = 960, height = 540, freeze = false, offscreen = true, initScripts = [], timeout = 600000 } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', (m) => logs.push({ type: m.type(), text: m.text() }));
  page.on('pageerror', (e) => logs.push({ type: 'pageerror', text: e.stack || e.message }));
  page.on('crash', () => logs.push({ type: 'pageerror', text: 'page crashed' }));
  if (freeze === 'shim') await page.addInitScript(FREEZE_SHIM);
  if (offscreen && !/[?&]webgl\b/.test(url)) await page.addInitScript(WEBGPU_OFFSCREEN_SHIM);
  for (const s of initScripts) await page.addInitScript(s);
  const t0 = Date.now();
  await page.goto(url, { timeout });
  await page.waitForFunction(() => {
    const l = document.getElementById('loader');
    return l && (l.classList.contains('hidden') || l.classList.contains('error'));
  }, null, { timeout, polling: 250 });
  const loadMs = Date.now() - t0;
  const [status, backend] = await page.evaluate(() => [
    document.getElementById('status').textContent,
    document.getElementById('backend').textContent,
  ]);
  return { page, logs, loadMs, status, backend };
}

/** Wait until the app has rendered `n` more animation frames. */
export async function waitFrames(page, n = 3) {
  await page.evaluate((n) => new Promise((res) => {
    let k = 0;
    const tick = () => (++k >= n ? res() : requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  }), n);
}

export function isBenign(text) {
  return BENIGN.some((re) => re.test(text));
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Reads back the WebGPU canvas (needs WEBGPU_OFFSCREEN_SHIM) as RGBA bytes.
 * Headless screenshots of WebGPU canvases are blank, so this is the only way
 * to get WebGPU pixels in CI. Returns { width, height, data: Buffer } or null.
 */
export async function captureWebGPU(page) {
  const r = await page.evaluate(async () => {
    const canvas = window.__forest?.renderer?.domElement;
    const ctx = canvas && canvas.getContext('webgpu');
    const q = ctx && ctx.__qa;
    if (!q || !q.tex) return null;
    const dev = q.cfg.device, tex = q.tex, w = tex.width, h = tex.height;
    const bpr = Math.ceil((w * 4) / 256) * 256;
    const buf = dev.createBuffer({ size: bpr * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = dev.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: bpr }, [w, h]);
    dev.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const src = new Uint8Array(buf.getMappedRange());
    const out = new Uint8Array(w * h * 4);
    const bgra = tex.format.startsWith('bgra');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s = y * bpr + x * 4, d = (y * w + x) * 4;
      out[d] = src[s + (bgra ? 2 : 0)]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + (bgra ? 0 : 2)]; out[d + 3] = 255;
    }
    buf.unmap(); buf.destroy();
    // base64 keeps the CDP payload compact
    let bin = '';
    for (let i = 0; i < out.length; i += 0x8000) bin += String.fromCharCode.apply(null, out.subarray(i, i + 0x8000));
    return { width: w, height: h, b64: btoa(bin) };
  });
  return r && { width: r.width, height: r.height, data: Buffer.from(r.b64, 'base64') };
}
