import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import fs from 'node:fs';

// Review Hub: docs/ + ROADMAP.md are published with every build under /docs/,
// plus a manifest, so each Vercel preview shows that branch's storyboards,
// QA reports and research at /review.html.
const ROOT = __dirname;
function docFiles() {
  const out = [];
  const walk = (dir, rel) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(resolve(dir, e.name), r);
      else out.push(r);
    }
  };
  walk(resolve(ROOT, 'docs'), '');
  return out;
}
function manifest() {
  const md = docFiles().filter((f) => f.endsWith('.md'));
  const title = (f) => {
    const first = fs.readFileSync(resolve(ROOT, 'docs', f), 'utf8').split('\n').find((l) => l.startsWith('# '));
    return first ? first.slice(2).replace(/[*`]/g, '').trim() : f;
  };
  return {
    branch: process.env.VERCEL_GIT_COMMIT_REF || 'local',
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7),
    message: process.env.VERCEL_GIT_COMMIT_MESSAGE || '',
    builtAt: new Date().toISOString(),
    images: docFiles().filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f)).sort().reverse(),
    docs: ['ROADMAP.md', ...md].map((f) => ({ path: f, title: f === 'ROADMAP.md' ? 'Roadmap' : title(f) })),
  };
}
const reviewHub = () => ({
  name: 'review-hub',
  configureServer(server) {
    server.middlewares.use('/docs', (req, res, next) => {
      const p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
      if (p === 'manifest.json') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(manifest())); }
      const file = p === 'ROADMAP.md' ? resolve(ROOT, 'ROADMAP.md') : resolve(ROOT, 'docs', p);
      if (!file.startsWith(ROOT) || !fs.existsSync(file)) return next();
      fs.createReadStream(file).pipe(res);
    });
  },
  closeBundle() {
    const out = resolve(ROOT, 'dist/docs');
    fs.cpSync(resolve(ROOT, 'docs'), out, { recursive: true });
    fs.copyFileSync(resolve(ROOT, 'ROADMAP.md'), resolve(out, 'ROADMAP.md'));
    fs.writeFileSync(resolve(out, 'manifest.json'), JSON.stringify(manifest(), null, 1));
  },
});

export default defineConfig({
  base: './',
  plugins: [reviewHub()],
  build: {
    target: 'esnext', chunkSizeWarningLimit: 8000, assetsInlineLimit: 0,
    rollupOptions: { input: { main: resolve(ROOT, 'index.html'), review: resolve(ROOT, 'review.html') } },
  },
  server: { host: true, port: 5173 },
});
