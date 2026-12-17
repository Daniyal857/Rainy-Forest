// Headless screenshot harness: node tools/shot.mjs <url> <out.png> [waitMs] [w] [h] [evalJs]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [url = 'http://localhost:5173/', out = 'shot.png', wait = '12000', w = '1280', h = '720', js = ''] = process.argv.slice(2);
const browser = await chromium.launch({ channel: process.env.CH || undefined,
  args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
await page.goto(url);
const t0 = Date.now();
await page.waitForFunction(() => document.getElementById('loader')?.classList.contains('hidden') || document.getElementById('loader')?.classList.contains('error'), null, { timeout: 600000 });
console.log('loaded in', (Date.now() - t0) / 1000, 's');
if (js) await page.evaluate(js);
await page.waitForTimeout(+wait);
await page.screenshot({ path: out, timeout: 180000 });
console.log(await page.evaluate(() => [document.getElementById('status').textContent, document.getElementById('backend').textContent, document.getElementById('fps').textContent].join(' | ')));
require('fs').writeFileSync(out + '.log', logs.join('\n')); console.log(logs.filter(l => !l.includes('Instance dropped')).slice(0, 25).join('\n').slice(0, 6000));
await browser.close();
