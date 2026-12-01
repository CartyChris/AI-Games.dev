// Uploaded games: /g/<ownerId>/<gameId>/<rev>/<path...>
import { SB_URL, rest, injectSdk, notFound, serve } from '../lib/config.js';
export const config = { runtime: 'edge' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function handler(req) {
  const url = new URL(req.url);
  const p = (url.searchParams.get('p') || '').replace(/^\/+/, '');
  const parts = p.split('/');
  if (parts.length < 4 || !UUID.test(parts[0]) || !UUID.test(parts[1]) || !/^r\d+$/.test(parts[2])) return notFound();
  const file = parts.slice(3).join('/') || 'index.html';
  if (file.includes('..') || file.includes('\\')) return notFound();
  const game = await rest(`games?id=eq.${parts[1]}&owner_id=eq.${parts[0]}&select=id,status&limit=1`);
  if (!game || !game.length) return notFound('This game is not available.');
  const upstream = await fetch(`${SB_URL}/storage/v1/object/public/games/${parts.slice(0, 3).join('/')}/${file.split('/').map(encodeURIComponent).join('/')}`);
  if (!upstream.ok) return notFound('File not found.');
  const { headers, isHtml } = serve(null, file, parts[1], 'public, max-age=300, s-maxage=604800');
  if (isHtml) return new Response(injectSdk(await upstream.text(), parts[1]), { headers });
  return new Response(upstream.body, { headers });
}
