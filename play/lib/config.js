export const SB_URL = 'https://bxmnfqauxenftmwjtras.supabase.co';
export const SB_KEY = 'sb_publishable_bI-J2d5uAdTLcOsHmdqv3A_fHLTIi3G';
export const MAIN_SITE = 'https://ai-games.dev';

const TYPES = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json', map: 'application/json', txt: 'text/plain; charset=utf-8', xml: 'application/xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', oga: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', flac: 'audio/flac', opus: 'audio/opus',
  mp4: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg',
  wasm: 'application/wasm', glb: 'model/gltf-binary', gltf: 'model/gltf+json', obj: 'text/plain', bin: 'application/octet-stream',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', data: 'application/octet-stream', pck: 'application/octet-stream',
};
export const typeFor = (path) => TYPES[(path.split('.').pop() || '').toLowerCase()] || 'application/octet-stream';

export async function rest(path) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` } });
  if (!r.ok) return null;
  return r.json();
}

const SDK_TAG = '<script src="/sdk.js"></script>';
export function injectSdk(html, gameId) {
  const tag = `<script>window.__AIG_GAME=${JSON.stringify(gameId)}</script>${SDK_TAG}`;
  const m = html.match(/<head[^>]*>/i);
  if (m) return html.replace(m[0], m[0] + tag);
  return tag + html;
}

export function notFound(msg = 'Not found') {
  return new Response(`<!doctype html><meta charset=utf-8><body style="font:16px system-ui;background:#0b0b1a;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><div>👾 ${msg}</div>`,
    { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=30' } });
}

export function serve(body, path, gameId, cache) {
  const type = typeFor(path);
  const headers = { 'content-type': type, 'cache-control': cache, 'x-content-type-options': 'nosniff',
    'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' };
  return { type, headers, isHtml: type.startsWith('text/html') };
}
