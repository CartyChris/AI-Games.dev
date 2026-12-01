// GitHub-hosted games: /gh/<gameId>/<path...>  (only for published games registered on ai-games.dev)
import { rest, injectSdk, notFound, serve } from '../lib/config.js';
export const config = { runtime: 'edge' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function handler(req) {
  const url = new URL(req.url);
  const p = (url.searchParams.get('p') || '').replace(/^\/+/, '');
  const [id, ...rest_] = p.split('/');
  if (!UUID.test(id)) return notFound();
  const file = rest_.join('/');
  if (!file || file.includes('..') || file.includes('\\')) return notFound();
  const rows = await rest(`games?id=eq.${id}&kind=eq.github&select=github_repo,github_ref&limit=1`);
  if (!rows || !rows.length) return notFound('This game is not available.');
  const { github_repo, github_ref } = rows[0];
  const upstream = await fetch(`https://raw.githubusercontent.com/${github_repo}/${github_ref}/${file.split('/').map(encodeURIComponent).join('/')}`);
  if (!upstream.ok) return notFound('File not found in the GitHub repo.');
  const { headers, isHtml } = serve(null, file, id, 'public, max-age=120, s-maxage=900');
  if (isHtml) return new Response(injectSdk(await upstream.text(), id), { headers });
  return new Response(upstream.body, { headers });
}
