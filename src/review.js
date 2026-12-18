import { marked } from 'marked';

// Groups by owner, so the owner can see each role's latest work in one place.
const GROUPS = [
  ['Lead (Builder)', (p) => p === 'ROADMAP.md' || p === 'TEAM.md' || p === 'LEAD_AGENT_PLAYBOOK.md' || p.startsWith('compare') ],
  ['Designer', (p) => p.startsWith('storyboard/')],
  ['QA', (p) => p === 'PERF.md' || p === 'QA_REPORT.md' || p.startsWith('baseline/')],
  ['Researcher', (p) => p.startsWith('research/')],
  ['Other', () => true],
];
const toc = document.getElementById('toc');
const main = document.getElementById('doc');
const m = await (await fetch('docs/manifest.json')).json();
document.getElementById('build').textContent =
  `branch ${m.branch}${m.commit ? ' · ' + m.commit : ''} · built ${new Date(m.builtAt).toLocaleString()}` + (m.message ? `\n“${m.message.split('\n')[0]}”` : '');

const docs = [...m.docs, { path: '__gallery', title: 'All screenshots & frames' }];
const used = new Set();
for (const [name, test] of GROUPS) {
  const items = docs.filter((d) => !used.has(d.path) && d.path !== '__gallery' && test(d.path));
  if (name === 'QA') items.push(docs.at(-1));
  if (!items.length) continue;
  const h = document.createElement('h2'); h.textContent = name; toc.append(h);
  for (const d of items) {
    used.add(d.path);
    const a = document.createElement('a');
    a.className = 'doc'; a.href = '#' + d.path; a.textContent = d.title; a.dataset.path = d.path;
    toc.append(a);
  }
}

const dirOf = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
function resolveRel(base, href) {
  if (/^(https?:|mailto:|#|\/)/.test(href)) return null;
  const parts = (dirOf(base) + href).split('/');
  const out = [];
  for (const s of parts) { if (s === '..') out.pop(); else if (s !== '.') out.push(s); }
  return out.join('/');
}

async function show(path) {
  document.querySelectorAll('a.doc').forEach((a) => a.classList.toggle('active', a.dataset.path === path));
  if (path === '__gallery') return gallery();
  const res = await fetch('docs/' + path);
  if (!res.ok) { main.textContent = `Not found: ${path}`; return; }
  main.innerHTML = marked.parse(await res.text());
  // images and links in docs are relative to the doc; .md links stay in the hub
  main.querySelectorAll('img').forEach((img) => {
    const r = resolveRel(path, img.getAttribute('src'));
    if (r) img.src = 'docs/' + (r.startsWith('docs/') ? r.slice(5) : r);
    img.loading = 'lazy';
  });
  main.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href');
    let r = resolveRel(path, href.split('#')[0]);
    if (!r) return;
    if (r.startsWith('docs/')) r = r.slice(5);
    if (r === '../ROADMAP.md' || r.endsWith('ROADMAP.md')) r = 'ROADMAP.md';
    if (r.endsWith('.md')) a.href = '#' + r;
    else a.href = 'docs/' + r;
  });
  scrollTo(0, 0);
}

async function gallery() {
  main.innerHTML = '<h1>All screenshots & frames</h1><p>Every image in this build’s docs, newest folders first.</p>';
  const imgs = m.images || [];
  const g = document.createElement('div'); g.className = 'gallery';
  for (const p of imgs) {
    const f = document.createElement('figure');
    f.innerHTML = `<a href="docs/${p}" target="_blank"><img loading="lazy" src="docs/${p}"></a><figcaption>${p}</figcaption>`;
    g.append(f);
  }
  main.append(g);
}

const go = () => show(decodeURIComponent(location.hash.slice(1)) || 'ROADMAP.md');
addEventListener('hashchange', go);
go();
