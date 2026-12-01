// Builds a user's custom page (profile or game page) into a full HTML document.
// Shared by the play origin (server) and the main site (preview). Pure, no DOM.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
const safeUrl = (u) => (/^https:\/\//i.test(String(u || '')) ? esc(u) : '');

export const SITE = 'https://ai-games.dev';

function gamesHtml(games = [], site) {
  if (!games.length) return '<p class="aig-empty">No games yet.</p>';
  return '<div class="aig-games">' + games.map((g) =>
    `<a class="aig-game" href="${site}/g/${esc(g.slug)}" target="_top">` +
    (g.cover_url ? `<img src="${safeUrl(g.cover_url)}" alt="" loading="lazy">` : `<span class="aig-noimg">${esc((g.title || '?').slice(0, 1))}</span>`) +
    `<b>${esc(g.title)}</b><small>${esc(g.tagline || '')}</small></a>`).join('') + '</div>';
}
function friendsHtml(friends = [], site) {
  if (!friends.length) return '<p class="aig-empty">No top friends yet.</p>';
  return '<div class="aig-friends">' + friends.map((f) =>
    `<a class="aig-friend" href="${site}/u/${esc(f.username)}" target="_top">` +
    (f.avatar_url ? `<img src="${safeUrl(f.avatar_url)}" alt="">` : `<span class="aig-noimg">${esc(String(f.username).slice(0, 1))}</span>`) +
    `<span>${esc(f.display_name || f.username)}</span></a>`).join('') + '</div>';
}
function guestbookHtml(entries = [], site) {
  if (!entries.length) return '<p class="aig-empty">Be the first to sign the guestbook!</p>';
  return '<ul class="aig-guestbook">' + entries.map((e) =>
    `<li><a href="${site}/u/${esc(e.username)}" target="_top">@${esc(e.username)}</a> ${esc(e.body)}</li>`).join('') + '</ul>';
}
function linksHtml(links = []) {
  const ok = (links || []).filter((l) => /^https:\/\//i.test(l?.url || ''));
  if (!ok.length) return '';
  return '<ul class="aig-links">' + ok.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener nofollow ugc">${esc(l.label || l.url)}</a></li>`).join('') + '</ul>';
}

const BASE_CSS = `
.aig-games{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}
.aig-game{display:flex;flex-direction:column;gap:4px;text-decoration:none;color:inherit}
.aig-game img,.aig-game .aig-noimg{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:8px;background:#222;display:grid;place-items:center;font-size:32px}
.aig-friends{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.aig-friend{display:flex;flex-direction:column;align-items:center;gap:4px;text-decoration:none;color:inherit;font-size:13px;text-align:center}
.aig-friend img,.aig-friend .aig-noimg{width:72px;height:72px;object-fit:cover;border-radius:10px;background:#333;display:grid;place-items:center;font-size:28px}
.aig-guestbook{list-style:none;padding:0;margin:0;display:grid;gap:8px}
.aig-empty{opacity:.7}
`;

/**
 * kind: 'profile' | 'game'
 * data: { profile, games, friends, guestbook, stats, game, playerUrl }
 * code: { html, css, js }
 */
export function composeCustomPage(kind, data, code, site = SITE) {
  const p = data.profile || {};
  const g = data.game || {};
  const vars = {
    username: esc(p.username), display_name: esc(p.display_name || p.username), bio: esc(p.bio).replace(/\n/g, '<br>'),
    avatar: safeUrl(p.avatar_url), banner: safeUrl(p.banner_url), mood: esc(p.mood), now_playing: esc(p.now_playing),
    location: esc(p.location), github: p.github_username ? `https://github.com/${esc(p.github_username)}` : '',
    profile_url: `${site}/u/${esc(p.username)}`,
    games: gamesHtml(data.games, site), friends: friendsHtml(data.friends, site), guestbook: guestbookHtml(data.guestbook, site),
    links: linksHtml(p.links),
    title: esc(g.title), tagline: esc(g.tagline), description: esc(g.description).replace(/\n/g, '<br>'), cover: safeUrl(g.cover_url),
    game_url: g.slug ? `${site}/g/${esc(g.slug)}` : '',
    player: data.playerUrl ? `<iframe class="aig-player" src="${esc(data.playerUrl)}" allow="fullscreen; gamepad; autoplay" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0;border-radius:12px;background:#000"></iframe>` : '',
    plays: String(g.plays ?? data.stats?.plays ?? 0), likes: String(g.likes_count ?? data.stats?.likes ?? 0),
    followers: String(data.stats?.followers ?? 0),
  };
  const html = String(code.html || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, k) => (k in vars ? vars[k] : m));
  const payload = JSON.stringify({ kind, site, profile: p.username ? {
      username: p.username, display_name: p.display_name, bio: p.bio, avatar_url: p.avatar_url, banner_url: p.banner_url,
      mood: p.mood, now_playing: p.now_playing, location: p.location, github_username: p.github_username, links: p.links } : null,
    game: g.slug ? { slug: g.slug, title: g.title, tagline: g.tagline, description: g.description, cover_url: g.cover_url,
      plays: g.plays, likes_count: g.likes_count, tags: g.tags } : null,
    games: (data.games || []).map((x) => ({ slug: x.slug, title: x.title, tagline: x.tagline, cover_url: x.cover_url })),
    friends: (data.friends || []).map((x) => ({ username: x.username, display_name: x.display_name, avatar_url: x.avatar_url })),
    guestbook: (data.guestbook || []).map((x) => ({ username: x.username, body: x.body, created_at: x.created_at })),
    stats: data.stats || null }).replace(/</g, '\\u003c');
  const js = String(code.js || '').replace(/<\/script/gi, '<\\/script');
  const css = String(code.css || '').replace(/<\/style/gi, '<\\/style');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base target="_blank"><title>${vars.display_name || vars.title}</title>
<style>${BASE_CSS}</style><style>${css}</style>
<script>window.AIGAMES=${payload};</script></head><body>
${html}
<script>(function(){var last=0;function send(){var h=Math.ceil(document.documentElement.scrollHeight);if(h!==last){last=h;parent.postMessage({__aigames:1,type:'height',h:h},'*')}}
addEventListener('load',send);new ResizeObserver(send).observe(document.documentElement);setInterval(send,1500)})();</script>
<script>${js}</script></body></html>`;
}
