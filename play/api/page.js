// Custom profile and game pages: /u/<username>, /gp/<slug>
import { rest, notFound, MAIN_SITE } from '../lib/config.js';
import { composeCustomPage } from '../lib/compose.js';
export const config = { runtime: 'edge' };
const NAME = /^[A-Za-z0-9_]{3,24}$/;
const SLUG = /^[a-z0-9][a-z0-9-]{1,60}$/;
const PLAY = 'https://ai-games-play.vercel.app';

function playerUrl(g) {
  if (g.kind === 'upload' && g.storage_prefix) return `${PLAY}/g/${g.storage_prefix}/${g.entry_path}`;
  if (g.kind === 'github') return `${PLAY}/gh/${g.id}/${g.entry_path}`;
  return '';
}
const headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=15, s-maxage=30', 'x-content-type-options': 'nosniff' };
const pcols = 'id,username,display_name,bio,avatar_url,banner_url,mood,now_playing,location,github_username,links,top_friends,custom_enabled,custom_html,custom_css,custom_js,blocks';
const PAGE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const pagesOf = (id) => rest(`space_pages?owner_id=eq.${id}&is_public=eq.true&select=slug,title&order=position.asc,created_at.asc&limit=12`);

export default async function handler(req) {
  const url = new URL(req.url);
  const site = url.searchParams.get('site') === 'preview' ? MAIN_SITE : MAIN_SITE;
  const type = url.searchParams.get('t');
  const key = url.searchParams.get('k') || '';
  if (type === 'u' && NAME.test(key)) {
    const rows = await rest(`profiles?username=eq.${key}&is_banned=eq.false&select=${pcols}&limit=1`);
    const p = rows && rows[0];
    if (!p || !p.custom_enabled) return notFound('No custom page here.');
    const ids = (p.top_friends || []).filter((x) => /^[0-9a-f-]{36}$/.test(x));
    const [games, friends, gb, pages] = await Promise.all([
      rest(`games?owner_id=eq.${p.id}&status=eq.published&select=slug,title,tagline,cover_url&order=created_at.desc&limit=24`),
      ids.length ? rest(`profiles?id=in.(${ids.join(',')})&select=id,username,display_name,avatar_url`) : [],
      rest(`guestbook?profile_id=eq.${p.id}&select=body,created_at,author:profiles!guestbook_author_id_fkey(username)&order=created_at.desc&limit=12`),
      pagesOf(p.id),
    ]);
    const ordered = ids.map((id) => (friends || []).find((f) => f.id === id)).filter(Boolean);
    const guestbook = (gb || []).map((e) => ({ username: e.author?.username, body: e.body, created_at: e.created_at }));
    return new Response(composeCustomPage('profile', { profile: p, games: games || [], friends: ordered, guestbook, pages: pages || [] },
      { html: p.custom_html, css: p.custom_css, js: p.custom_js }, site), { headers });
  }
  if (type === 's' && NAME.test(key)) {
    const slug = url.searchParams.get('p') || '';
    if (!PAGE.test(slug)) return notFound();
    const rows = await rest(`profiles?username=eq.${key}&is_banned=eq.false&select=${pcols}&limit=1`);
    const p = rows && rows[0];
    if (!p) return notFound();
    const [pg, games, pages] = await Promise.all([
      rest(`space_pages?owner_id=eq.${p.id}&slug=eq.${slug}&is_public=eq.true&mode=eq.custom&select=slug,title,blocks,custom_html,custom_css,custom_js&limit=1`),
      rest(`games?owner_id=eq.${p.id}&status=eq.published&select=slug,title,tagline,cover_url&order=created_at.desc&limit=24`),
      pagesOf(p.id),
    ]);
    const page = pg && pg[0];
    if (!page) return notFound('No custom page here.');
    return new Response(composeCustomPage('space', { profile: p, page, blocks: page.blocks, games: games || [], pages: pages || [] },
      { html: page.custom_html, css: page.custom_css, js: page.custom_js }, site), { headers });
  }
  if (type === 'g' && SLUG.test(key)) {
    const rows = await rest(`games?slug=eq.${key}&status=eq.published&page_mode=eq.custom&select=id,slug,title,tagline,description,cover_url,plays,likes_count,tags,kind,storage_prefix,entry_path,page_html,page_css,page_js,owner:profiles!games_owner_id_fkey(username,display_name,avatar_url)&limit=1`);
    const g = rows && rows[0];
    if (!g) return notFound('No custom page here.');
    return new Response(composeCustomPage('game', { game: g, profile: g.owner || {}, playerUrl: playerUrl(g) },
      { html: g.page_html, css: g.page_css, js: g.page_js }, site), { headers });
  }
  return notFound();
}
