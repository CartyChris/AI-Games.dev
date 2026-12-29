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


/* ---------- Spaces: no-code embed blocks ---------- */
// Only these players are ever framed. Anything else becomes a plain link card.
export const BLOCK_TYPES = {
  music: 'Music (Spotify, SoundCloud, YouTube)', video: 'Video (YouTube, Vimeo, Twitch)', game: 'A game on ai-games.dev',
  repo: 'GitHub repo', site: 'Website or app', blog: 'Blog post', image: 'Image', text: 'Text', heading: 'Heading', code: 'CodePen',
};
const PLAY_HOST = 'ai-games-play.vercel.app';
function parse(u) { try { const x = new URL(String(u || '').trim()); return x.protocol === 'https:' ? x : null; } catch { return null; } }
const ID = /^[A-Za-z0-9_-]{1,64}$/;
export function embedFor(url) {
  const u = parse(url); if (!u) return null;
  const h = u.hostname.replace(/^www\.|^m\./, '');
  const seg = u.pathname.split('/').filter(Boolean);
  if (h === 'youtube.com' || h === 'music.youtube.com') {
    const list = u.searchParams.get('list');
    const v = u.searchParams.get('v') || (['shorts', 'embed', 'live'].includes(seg[0]) ? seg[1] : '');
    if (v && ID.test(v)) return { kind: 'video', src: `https://www.youtube-nocookie.com/embed/${v}`, ratio: '16/9' };
    if (list && ID.test(list)) return { kind: 'video', src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}`, ratio: '16/9' };
  }
  if (h === 'youtu.be' && ID.test(seg[0] || '')) return { kind: 'video', src: `https://www.youtube-nocookie.com/embed/${seg[0]}`, ratio: '16/9' };
  if (h === 'vimeo.com' && /^\d{1,12}$/.test(seg[0] || '')) return { kind: 'video', src: `https://player.vimeo.com/video/${seg[0]}`, ratio: '16/9' };
  if (h === 'open.spotify.com') {
    const s2 = seg[0] && seg[0].startsWith('intl-') ? seg.slice(1) : seg;
    if (['track', 'album', 'playlist', 'episode', 'show', 'artist'].includes(s2[0]) && ID.test(s2[1] || ''))
      return { kind: 'music', src: `https://open.spotify.com/embed/${s2[0]}/${s2[1]}`, height: s2[0] === 'track' || s2[0] === 'episode' ? 152 : 352 };
  }
  if (h === 'soundcloud.com' && seg.length >= 1 && seg.every((x) => /^[A-Za-z0-9_-]{1,100}$/.test(x)))
    return { kind: 'music', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent('https://soundcloud.com/' + seg.join('/'))}&visual=${seg.length > 1}`, height: seg.length > 1 ? 300 : 450 };
  if (h === 'twitch.tv' && /^[A-Za-z0-9_]{2,25}$/.test(seg[0] || '') && seg.length === 1)
    return { kind: 'video', src: `https://player.twitch.tv/?channel=${seg[0]}&parent=${PLAY_HOST}&parent=ai-games.dev&autoplay=false`, ratio: '16/9' };
  if (h === 'codepen.io' && seg[1] === 'pen' && ID.test(seg[0]) && ID.test(seg[2] || ''))
    return { kind: 'code', src: `https://codepen.io/${seg[0]}/embed/${seg[2]}?default-tab=result`, height: 420 };
  return null;
}
export function repoOf(url) {
  const u = parse(url); if (!u || u.hostname.replace(/^www\./, '') !== 'github.com') return null;
  const [o, r] = u.pathname.split('/').filter(Boolean);
  return o && r && /^[A-Za-z0-9-]{1,39}$/.test(o) && /^[A-Za-z0-9._-]{1,100}$/.test(r) ? { owner: o, repo: r.replace(/\.git$/, '') } : null;
}
const FRAME = 'sandbox="allow-scripts allow-same-origin allow-popups allow-presentation" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write" allowfullscreen';
function frame(e) {
  const st = e.ratio ? `aspect-ratio:${e.ratio}` : `height:${e.height || 360}px`;
  return `<iframe class="aig-embed" src="${esc(e.src)}" ${FRAME} style="width:100%;${st};border:0;border-radius:12px"></iframe>`;
}
function linkCard(url, title, text, icon) {
  const u = parse(url); if (!u) return '';
  return `<a class="aig-card" href="${esc(u.href)}" target="_blank" rel="noopener nofollow ugc"><span class="aig-ico">${icon}</span><span><b>${esc(title || u.hostname)}</b>` +
    `${text ? `<small>${esc(text)}</small>` : ''}<em>${esc(u.hostname + (u.pathname === '/' ? '' : u.pathname)).slice(0, 80)}</em></span></a>`;
}
export function blockHtml(b, site = SITE) {
  if (!b || typeof b !== 'object') return '';
  const head = b.title && !['heading', 'site', 'blog', 'repo'].includes(b.type) ? `<h3 class="aig-bt">${esc(b.title)}</h3>` : '';
  let body = '';
  switch (b.type) {
    case 'heading': body = `<h2 class="aig-h">${esc(b.title || b.text)}</h2>`; break;
    case 'text': body = `<p class="aig-text">${esc(b.text).replace(/\n/g, '<br>')}</p>`; break;
    case 'image': { const u = parse(b.url); body = u ? `<img class="aig-img" src="${esc(u.href)}" alt="${esc(b.text || b.title || '')}" loading="lazy">` : ''; break; }
    case 'game': { const slug = String(b.slug || '').toLowerCase(); body = /^[a-z0-9][a-z0-9-]{1,60}$/.test(slug)
      ? `<iframe class="aig-embed" src="${site}/embed/${slug}" ${FRAME} style="width:100%;aspect-ratio:16/10;border:0;border-radius:12px"></iframe><a class="aig-more" href="${site}/g/${slug}" target="_top">Open on ai-games.dev →</a>` : ''; break; }
    case 'repo': { const r = repoOf(b.url); body = r
      ? `<a class="aig-repo" href="https://github.com/${esc(r.owner)}/${esc(r.repo)}" target="_blank" rel="noopener nofollow ugc"><img src="https://opengraph.githubassets.com/1/${esc(r.owner)}/${esc(r.repo)}" alt="${esc(r.owner)}/${esc(r.repo)}" loading="lazy"><span><b>🐙 ${esc(b.title || `${r.owner}/${r.repo}`)}</b>${b.text ? `<small>${esc(b.text)}</small>` : ''}</span></a>`
      : linkCard(b.url, b.title, b.text, '🐙'); break; }
    case 'site': body = linkCard(b.url, b.title, b.text, '🌐'); break;
    case 'blog': body = linkCard(b.url, b.title, b.text, '📝'); break;
    default: { const e = embedFor(b.url); body = e ? frame(e) : linkCard(b.url, b.title, b.text, b.type === 'music' ? '🎵' : b.type === 'video' ? '🎬' : '🔗'); }
  }
  return body ? `<div class="aig-block aig-b-${esc(b.type)}${b.wide ? ' aig-wide' : ''}">${head}${body}</div>` : '';
}
export function blocksHtml(blocks = [], site = SITE) {
  const html = (Array.isArray(blocks) ? blocks : []).slice(0, 40).map((b) => blockHtml(b, site)).join('');
  return html ? `<div class="aig-blocks">${html}</div>` : '';
}
function pagesHtml(pages = [], username, site) {
  if (!pages.length) return '';
  return `<nav class="aig-pages"><a href="${site}/u/${esc(username)}" target="_top">Home</a>` +
    pages.map((x) => `<a href="${site}/u/${esc(username)}/${esc(x.slug)}" target="_top">${esc(x.title)}</a>`).join('') + '</nav>';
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
.aig-blocks{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
.aig-block{min-width:0}.aig-wide,.aig-b-heading,.aig-b-text{grid-column:1/-1}
.aig-bt{margin:0 0 8px}.aig-h{margin:8px 0 0}.aig-text{margin:0;line-height:1.6}
.aig-img{width:100%;border-radius:12px;display:block}
.aig-card,.aig-repo{display:flex;gap:12px;align-items:center;padding:12px;border-radius:12px;background:rgba(127,127,127,.12);text-decoration:none;color:inherit}
.aig-card span,.aig-repo span{display:flex;flex-direction:column;gap:2px;min-width:0}
.aig-card small,.aig-repo small{opacity:.8}.aig-card em{opacity:.6;font-size:12px;font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aig-ico{font-size:28px}.aig-repo{flex-direction:column;align-items:stretch}.aig-repo img{width:100%;border-radius:8px;aspect-ratio:2/1;object-fit:cover}
.aig-more{display:inline-block;margin-top:6px;font-size:13px}
.aig-pages{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.aig-pages a{padding:4px 10px;border-radius:999px;background:rgba(127,127,127,.18);text-decoration:none;color:inherit}
`;

/**
 * kind: 'profile' | 'game' | 'space' (an extra Space page)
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
    blocks: blocksHtml(data.blocks || (kind === 'game' ? [] : p.blocks), site),
    pages: pagesHtml(data.pages || [], p.username, site),
    page_title: esc(data.page?.title || ''),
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
    blocks: (data.blocks || (kind === 'game' ? [] : p.blocks) || []),
    pages: (data.pages || []).map((x) => ({ slug: x.slug, title: x.title })), page: data.page ? { slug: data.page.slug, title: data.page.title } : null,
    stats: data.stats || null }).replace(/</g, '\\u003c');
  const js = String(code.js || '').replace(/<\/script/gi, '<\\/script');
  const css = String(code.css || '').replace(/<\/style/gi, '<\\/style');
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<base target="_blank"><title>${vars.page_title || vars.display_name || vars.title}</title>
<style>${BASE_CSS}</style><style>${css}</style>
<script>window.AIGAMES=${payload};</script></head><body>
${html}
<script>(function(){var last=0;function send(){var h=Math.ceil(document.documentElement.scrollHeight);if(h!==last){last=h;parent.postMessage({__aigames:1,type:'height',h:h},'*')}}
addEventListener('load',send);new ResizeObserver(send).observe(document.documentElement);setInterval(send,1500)})();</script>
<script>${js}</script></body></html>`;
}
