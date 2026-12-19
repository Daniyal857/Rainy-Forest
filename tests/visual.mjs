// Visual regression suite (roadmap 7.1).
//
// Renders a fixed set of cameras on the WebGL 2 path (headless WebGPU canvases
// capture blank) and diffs them against docs/baseline/<name>.jpg.
//
//   npm run test:visual                    # compare against the baselines
//   npm run test:visual -- --update        # (re)write the baselines
//   npm run test:visual -- puddles stream  # only some cameras
//
// Determinism: rain, wind, lightning and film grain all animate. By default
// the harness pins the app clock and seeds Math.random from outside the app
// (VR_FREEZE=shim, see tests/lib.mjs), which makes SwiftShader renders
// repeatable. The default is now VR_FREEZE=native: the app's own `?freeze&t=`
// (fixed 1/60 s steps) plus a harness halt after frame HALT_FRAME.
// VR_FREEZE=off runs live with much looser thresholds.
//
// Pass/fail per camera: RMSE over RGB (0..255) and the share of pixels that
// pixelmatch flags. Thresholds can be overridden with VR_RMSE / VR_PIXELS.
// Actual and diff images land in test-results/visual/.
import fs from 'fs';
import path from 'path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import jpeg from 'jpeg-js';
import { ROOT, startServer, launch, openScene, waitFrames, isBenign, haltAtFrame, waitHalted } from './lib.mjs';

export const CAMERAS = {
  clearing: '-4.5,2.6,15.5,0.5,1.3,0',
  puddles: '2.2,1.15,6.5,3.6,0.2,-2',
  stream: '4.5,1.3,3.5,3,0,-3',
  topdown: '-8,14,10,-8,0,0',
  upstream: '6,3,-22,2,0.6,-2',
};
const W = 960, H = 540;
const WEATHER = 'rain=0.75&wet=0.85&wind=0.55&fog=0.012';

const FREEZE = process.env.VR_FREEZE || 'native';
// native mode: the app's ?freeze steps time by exactly 1/60 s per frame from
// ?t=; the harness halts the loop after HALT_FRAME frames and screenshots that.
const T0 = 2, HALT_FRAME = 4;
const LIMITS = {
  shim: { rmse: 4, pixels: 0.01 },
  native: { rmse: 4, pixels: 0.01 },
  off: { rmse: 14, pixels: 0.2 },
}[FREEZE];
if (!LIMITS) throw new Error(`VR_FREEZE must be shim|native|off, got ${FREEZE}`);
const maxRmse = +(process.env.VR_RMSE ?? LIMITS.rmse);
const maxPixels = +(process.env.VR_PIXELS ?? LIMITS.pixels);

const args = process.argv.slice(2);
const update = args.includes('--update');
const only = args.filter((a) => !a.startsWith('--'));
const names = only.length ? only : Object.keys(CAMERAS);

const baseDir = path.join(ROOT, 'docs', 'baseline');
const outDir = path.join(ROOT, 'test-results', 'visual');
fs.mkdirSync(baseDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

export function urlFor(base, name) {
  let q = `nogui&webgl&q=low&cam=${CAMERAS[name]}&${WEATHER}`;
  if (FREEZE === 'native') q += `&freeze&t=${T0}`;
  if (process.env.VR_EXTRA) q += `&${process.env.VR_EXTRA}`;   // A/B toggles, e.g. ao=0
  return `${base}?${q}`;
}

function rmse(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i += 4) {
    const dr = a[i] - b[i], dg = a[i + 1] - b[i + 1], db = a[i + 2] - b[i + 2];
    s += dr * dr + dg * dg + db * db;
  }
  return Math.sqrt(s / ((a.length / 4) * 3));
}

const server = await startServer();
const browser = await launch();
let failed = 0;
console.log(`visual ${update ? 'UPDATE' : 'compare'} · freeze=${FREEZE} · limits rmse≤${maxRmse} pixels≤${(maxPixels * 100).toFixed(1)}% · ${server.url}`);

for (const name of names) {
  if (!CAMERAS[name]) { console.log(`✗ ${name}: unknown camera`); failed++; continue; }
  const t0 = Date.now();
  try {
    const native = FREEZE === 'native';
    const { page, logs, status } = await openScene(browser, urlFor(server.url, name), {
      width: W, height: H, freeze: FREEZE === 'shim' ? 'shim' : false, initScripts: native ? [haltAtFrame(HALT_FRAME)] : [],
    });
    if (status !== 'done') throw new Error(`app failed to load: ${status}`);
    if (native) {
      await waitHalted(page);
    } else {
      // textures stream in after the loader hides; wait for them, then a few frames
      await page.waitForLoadState('networkidle');
      await waitFrames(page, 5);
    }
    const png = PNG.sync.read(await page.screenshot({ timeout: 180000 }));
    const errs = logs.filter((l) => (l.type === 'error' || l.type === 'pageerror') && !isBenign(l.text));
    await page.close();
    if (errs.length) console.log(`  ! ${name}: ${errs.length} console error(s), first: ${errs[0].text.slice(0, 200)}`);

    const basePath = path.join(baseDir, `${name}.jpg`);
    if (update) {
      fs.writeFileSync(basePath, jpeg.encode({ data: png.data, width: png.width, height: png.height }, 90).data);
      console.log(`↻ ${name} baseline written (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
      continue;
    }
    if (!fs.existsSync(basePath)) throw new Error(`no baseline ${path.relative(ROOT, basePath)} (run with --update)`);
    const base = jpeg.decode(fs.readFileSync(basePath), { useTArray: true, formatAsRGBA: true });
    if (base.width !== png.width || base.height !== png.height) throw new Error(`size ${png.width}x${png.height} != baseline ${base.width}x${base.height}`);
    // compare like with like: round-trip the new frame through the same JPEG encoder
    const act = jpeg.decode(jpeg.encode({ data: png.data, width: png.width, height: png.height }, 90).data, { useTArray: true, formatAsRGBA: true });
    const diff = new PNG({ width: W, height: H });
    const bad = pixelmatch(base.data, act.data, diff.data, W, H, { threshold: 0.15, includeAA: false });
    const share = bad / (W * H);
    const e = rmse(base.data, act.data);
    fs.writeFileSync(path.join(outDir, `${name}.png`), PNG.sync.write(png));
    fs.writeFileSync(path.join(outDir, `${name}.diff.png`), PNG.sync.write(diff));
    const ok = e <= maxRmse && share <= maxPixels;
    if (!ok) failed++;
    console.log(`${ok ? '✓' : '✗'} ${name}: rmse ${e.toFixed(2)} · ${(share * 100).toFixed(2)}% px differ (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
  } catch (err) {
    failed++;
    console.log(`✗ ${name}: ${err.message}`);
  }
}

if (update) {
  fs.writeFileSync(path.join(baseDir, 'manifest.json'), JSON.stringify({
    note: 'Generated by `npm run test:visual -- --update` (WebGL 2 / SwiftShader, headless Chromium).',
    size: [W, H], weather: WEATHER, freeze: FREEZE, t: T0, haltFrame: HALT_FRAME, cameras: CAMERAS,
  }, null, 2) + '\n');
}
await browser.close();
await server.close();
if (!update) console.log(failed ? `\n${failed} camera(s) differ — see test-results/visual/` : '\nall cameras match the baselines');
process.exit(failed ? 1 : 0);
