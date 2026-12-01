import { sb, SB_URL, slugify } from './lib.js';

export const LIMITS = { fileBytes: 25 * 1024 * 1024, totalBytes: 100 * 1024 * 1024, files: 500 };
const MIME = { html: 'text/html', htm: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm', wasm: 'application/wasm',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', txt: 'text/plain' };
const mime = (p) => MIME[(p.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';
const SKIP = /(^|\/)(\.git|\.github|node_modules|__MACOSX|\.DS_Store|Thumbs\.db)(\/|$)/;

export function cleanPath(p) {
  p = String(p).replace(/\\/g, '/').replace(/^\.?\/+/, '');
  if (!p || p.split('/').some((s) => s === '..' || s === '.')) return null;
  if (SKIP.test(p)) return null;
  return p;
}
/** strip a shared top-level folder ("mygame/index.html" -> "index.html") */
export function stripCommonRoot(entries) {
  const firsts = new Set(entries.map((e) => e.path.split('/')[0]));
  if (firsts.size === 1 && entries.every((e) => e.path.includes('/'))) {
    const root = [...firsts][0] + '/';
    return entries.map((e) => ({ ...e, path: e.path.slice(root.length) }));
  }
  return entries;
}
export function pickEntry(paths) {
  const html = paths.filter((p) => /\.html?$/i.test(p));
  return html.find((p) => /^index\.html?$/i.test(p)) || html.find((p) => /(^|\/)index\.html?$/i.test(p)) || html.sort((a, b) => a.split('/').length - b.split('/').length)[0] || null;
}
export function validate(entries) {
  if (!entries.length) throw new Error('No files found.');
  if (entries.length > LIMITS.files) throw new Error(`Too many files (${entries.length}). The limit is ${LIMITS.files}.`);
  const big = entries.find((e) => e.blob.size > LIMITS.fileBytes);
  if (big) throw new Error(`${big.path} is larger than 25 MB.`);
  const total = entries.reduce((s, e) => s + e.blob.size, 0);
  if (total > LIMITS.totalBytes) throw new Error(`Your game is ${(total / 1048576).toFixed(1)} MB. The limit is 100 MB.`);
  return total;
}

export async function fromHtmlText(text) { return [{ path: 'index.html', blob: new Blob([text], { type: 'text/html' }) }]; }
export async function fromFiles(fileList) {
  const files = [...fileList];
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) return fromZip(files[0]);
  const entries = files.map((f) => ({ path: cleanPath(f.webkitRelativePath || f.name), blob: f })).filter((e) => e.path);
  return stripCommonRoot(entries);
}
export async function fromZip(file) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(file);
  const out = [];
  for (const [name, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    const path = cleanPath(name);
    if (!path) continue;
    out.push({ path, blob: new Blob([await entry.async('uint8array')], { type: mime(path) }) });
    if (out.length > LIMITS.files) break;
  }
  return stripCommonRoot(out);
}

/** parse "owner/repo", "https://github.com/owner/repo", ".../tree/branch/sub/dir" */
export function parseGitHub(input) {
  const s = String(input || '').trim().replace(/\.git$/, '');
  let m = s.match(/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?/i);
  if (!m) m = s.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  if (!m) return null;
  return { owner: m[1], repo: m[2], ref: m[3] || null, sub: (m[4] || '').replace(/\/+$/, '') };
}
async function gh(path) {
  const r = await fetch(`https://api.github.com/${path}`, { headers: { Accept: 'application/vnd.github+json' } });
  if (r.status === 403) throw new Error('GitHub rate limit reached for now. Try again in a bit, or upload a zip instead.');
  if (!r.ok) throw new Error(r.status === 404 ? 'Repo not found. Is it public?' : `GitHub error ${r.status}`);
  return r.json();
}
/** list a public repo: returns { ref, files: [{path,size}], entry } */
export async function inspectGitHub(input) {
  const p = parseGitHub(input);
  if (!p) throw new Error('Paste a GitHub URL like https://github.com/you/your-game');
  const meta = await gh(`repos/${p.owner}/${p.repo}`);
  if (meta.private) throw new Error('That repo is private.');
  const ref = p.ref || meta.default_branch;
  const tree = await gh(`repos/${p.owner}/${p.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  let files = (tree.tree || []).filter((t) => t.type === 'blob').map((t) => ({ path: t.path, size: t.size || 0 })).filter((f) => !SKIP.test(f.path));
  if (p.sub) files = files.filter((f) => f.path.startsWith(p.sub + '/'));
  const rel = files.map((f) => (p.sub ? f.path.slice(p.sub.length + 1) : f.path));
  const entry = pickEntry(rel);
  return { owner: p.owner, repo: `${p.owner}/${meta.name}`, ref, sub: p.sub, files, entry: entry ? (p.sub ? `${p.sub}/${entry}` : entry) : null,
    description: meta.description, homepage: meta.homepage, html_url: meta.html_url, truncated: tree.truncated };
}
export async function fetchGitHubFiles(info, onProgress = () => {}) {
  const files = info.files.filter((f) => f.size <= LIMITS.fileBytes).slice(0, LIMITS.files);
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total > LIMITS.totalBytes) throw new Error('That repo is over 100 MB. Point at a subfolder (…/tree/main/game) or upload a zip.');
  const out = []; let done = 0;
  await pool(files, 6, async (f) => {
    const r = await fetch(`https://raw.githubusercontent.com/${info.repo}/${encodeURIComponent(info.ref)}/${f.path.split('/').map(encodeURIComponent).join('/')}`);
    if (!r.ok) throw new Error(`Couldn't download ${f.path}`);
    const path = info.sub ? f.path.slice(info.sub.length + 1) : f.path;
    out.push({ path, blob: new Blob([await r.arrayBuffer()], { type: mime(path) }) });
    onProgress(++done / files.length);
  });
  return out;
}

async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

/** upload entries to games/<uid>/<gameId>/r<rev>/ ; returns { prefix, files } */
export async function uploadEntries(uid, gameId, rev, entries, onProgress = () => {}) {
  validate(entries);
  const prefix = `${uid}/${gameId}/r${rev}`;
  let done = 0;
  await pool(entries, 5, async (e) => {
    const { error } = await sb.storage.from('games').upload(`${prefix}/${e.path}`, e.blob, { upsert: true, contentType: mime(e.path), cacheControl: '604800' });
    if (error) throw new Error(`Upload failed for ${e.path}: ${error.message}`);
    onProgress(++done / entries.length);
  });
  return { prefix, files: entries.map((e) => ({ path: e.path, size: e.blob.size })) };
}
export async function uploadImage(uid, file, kind = 'cover') {
  if (!/^image\/(png|jpe?g|gif|webp|avif)$/.test(file.type)) throw new Error('Use a PNG, JPG, GIF, WebP or AVIF image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Images must be under 5 MB.');
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `${uid}/${kind}-${Date.now().toString(36)}.${ext}`;
  const { error } = await sb.storage.from('media').upload(path, file, { contentType: file.type, cacheControl: '31536000' });
  if (error) throw error;
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}

export async function uniqueSlug(base) {
  let slug = slugify(base);
  for (let i = 0; i < 6; i++) {
    const { data } = await sb.from('games').select('id').eq('slug', slug).maybeSingle();
    if (!data) return slug;
    slug = `${slugify(base).slice(0, 44)}-${Math.random().toString(36).slice(2, 6)}`;
  }
  return slug;
}

const publicFile = (prefix, path) => `${SB_URL}/storage/v1/object/public/games/${prefix}/${path.split('/').map(encodeURIComponent).join('/')}`;
async function entriesOf(g, onProgress) {
  if (g.kind === 'upload') {
    const files = g.files || [];
    const out = []; let done = 0;
    await pool(files, 6, async (f) => {
      const r = await fetch(publicFile(g.storage_prefix, f.path));
      if (!r.ok) throw new Error(`Couldn't copy ${f.path}`);
      out.push({ path: f.path, blob: await r.blob() });
      onProgress(++done / files.length);
    });
    return out;
  }
  if (g.kind === 'github') {
    const info = await inspectGitHub(`https://github.com/${g.github_repo}/tree/${g.github_ref}`);
    const dir = g.entry_path.includes('/') ? g.entry_path.slice(0, g.entry_path.lastIndexOf('/')) : '';
    if (dir) { info.sub = dir; info.files = info.files.filter((f) => f.path.startsWith(dir + '/')); }
    return fetchGitHubFiles(info, onProgress);
  }
  throw new Error('This entry links to another site, so there are no files to copy.');
}

export async function forkGame(g, name, uid, onProgress = () => {}) {
  const id = crypto.randomUUID();
  const entries = await entriesOf(g, (p) => onProgress(p * 0.5));
  const { prefix, files } = await uploadEntries(uid, id, 1, entries, (p) => onProgress(0.5 + p * 0.5));
  const entry = g.kind === 'github' && g.entry_path.includes('/') ? g.entry_path.slice(g.entry_path.lastIndexOf('/') + 1) : g.entry_path;
  const slug = await uniqueSlug(name);
  const row = {
    id, owner_id: uid, slug, title: name.slice(0, 80), tagline: g.tagline, description: g.description, category: g.category, kind: 'upload',
    storage_prefix: prefix, entry_path: entry, files, cover_url: g.cover_url, tags: g.tags, engine: g.engine, ai_models: g.ai_models,
    aspect: g.aspect, controls: g.controls, tools: g.tools, license: g.license, allow_fork: true, allow_download: g.allow_download,
    allow_community: true, forked_from: g.id, status: 'published',
  };
  const { error } = await sb.from('games').insert(row);
  if (error) throw error;
  return row;
}

export async function downloadGame(g) {
  if (g.kind === 'github') { window.open(`https://github.com/${g.github_repo}/archive/refs/heads/${g.github_ref}.zip`, '_blank', 'noopener'); return; }
  const files = g.files || [];
  if (files.length === 1) { const b = await (await fetch(publicFile(g.storage_prefix, files[0].path))).blob(); return save(b, files[0].path.split('/').pop()); }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const e of await entriesOf(g, () => {})) zip.file(e.path, e.blob);
  save(await zip.generateAsync({ type: 'blob' }), `${g.slug}.zip`);
}
function save(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export async function readText(g) {
  if (g.kind !== 'upload' || (g.files || []).length !== 1) return null;
  const r = await fetch(publicFile(g.storage_prefix, g.files[0].path));
  return r.ok ? r.text() : null;
}
