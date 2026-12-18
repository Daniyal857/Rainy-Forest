// Find, check and screenshot a branch's Vercel preview from a cloud sandbox.
//
//   node tools/preview.mjs <branch> [path] [--shot out.png] [--wait ms]
//   e.g. node tools/preview.mjs feat/light-sky 'review.html#lead/STEP1_LIGHT_SKY.md' --shot hub.png
//
// - The deployment and its alias come from the Vercel API (api.vercel.com, token
//   injected by the sandbox proxy). Branch URLs are hashed: never guess them.
// - Previews sit behind Vercel Authentication. The project's "Protection Bypass for
//   Automation" secret is read from the API at run time and sent as a header.
//   It is never printed, logged or written to disk.
// Exit code 0 = deployment READY and the page answered 200.
// In a cloud sandbox run it with NODE_USE_ENV_PROXY=1 (Node's fetch ignores HTTPS_PROXY
// otherwise); `npm run preview:check -- <branch> ...` sets it for you.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

const PROJECT = 'prj_Avxr4xHur85mXhWeadwNhkhH8tBd';
const TEAM = 'team_3RgJntRp2hfzQmIsqbaBZzvD';
const API = 'https://api.vercel.com';
const AUTH = { Authorization: 'Bearer proxyinjected0000000000' };

const args = process.argv.slice(2);
const flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : d; };
const shot = flag('--shot'), waitMs = +flag('--wait', 4000);
const [branch, path = 'review.html'] = args;
if (!branch) { console.error('usage: node tools/preview.mjs <branch> [path] [--shot out.png]'); process.exit(2); }

const api = async (p) => {
  const r = await fetch(`${API}${p}${p.includes('?') ? '&' : '?'}teamId=${TEAM}`, { headers: AUTH });
  if (!r.ok) throw new Error(`Vercel API ${r.status} for ${p.split('?')[0]}`);
  return r.json();
};

// 1. newest deployment of the branch, waiting up to 6 min for it to build
let dep;
for (let i = 0; i < 36; i++) {
  const { deployments } = await api(`/v6/deployments?projectId=${PROJECT}&limit=40`);
  dep = deployments.find((d) => d.meta?.githubCommitRef === branch);
  if (!dep) throw new Error(`no deployment for branch ${branch}`);
  if (dep.state === 'READY' || dep.state === 'ERROR' || dep.state === 'CANCELED') break;
  process.stdout.write(`… ${dep.state}\n`);
  await new Promise((r) => setTimeout(r, 10000));
}
const sha = dep.meta?.githubCommitSha?.slice(0, 7);
if (dep.state !== 'READY') { console.log(`✗ ${branch} @ ${sha}: ${dep.state}`); process.exit(1); }
const full = await api(`/v13/deployments/${dep.uid}`);
const host = (full.alias || []).find((a) => a.includes('-git-')) || full.alias?.[0] || dep.url;
const url = `https://${host}/${path}`;

// 2. bypass secret (kept in memory only)
const proj = await api(`/v9/projects/${PROJECT}`);
const secret = Object.keys(proj.protectionBypass || {})[0];
const headers = secret ? { 'x-vercel-protection-bypass': secret } : {};

// 3. the page itself (status of the document, ignoring the #fragment)
const r = await fetch(url.split('#')[0], { headers, redirect: 'manual' });
console.log(`${r.status === 200 ? '✓' : '✗'} ${branch} @ ${sha} → ${r.status}\n  ${url}`);
if (r.status !== 200) process.exit(1);

// 4. optional screenshot (review pages are plain HTML; the 3D scene needs a long --wait)
if (shot) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: headers });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (res) => { if (res.status() >= 400) errors.push(`${res.status()} ${res.url().replace(secret || '\0', '<secret>')}`); });
  await page.goto(url);
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: shot, fullPage: path.startsWith('review') });
  await browser.close();
  console.log(`  screenshot → ${shot}${errors.length ? `\n  errors:\n   ${errors.slice(0, 10).join('\n   ')}` : ' (no page errors)'}`);
  if (errors.length) process.exit(1);
}
