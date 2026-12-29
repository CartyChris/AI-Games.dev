import { useEffect, useRef, useState } from 'preact/hooks';
import { sb, useApp, n, title, toast, run, must, navigate, PLAY, PAGE_SANDBOX, isHttps, hostOf, loadProfile, state } from '../lib.js';
import { Avatar, CardGrid, Empty, FollowButton, ReportButton, LinkList, LinkListEditor, cleanLinks, needUser, Time } from '../components.jsx';
import { ACTIVITY_SELECT, activityText, activityHref } from './browse.jsx';
import { ThemePicker, LayoutPicker } from './themes.jsx';
import { CustomCode } from './editor.jsx';
import { uploadImage } from '../upload.js';
import { SpaceBlocks, CustomFrame, PageTabs, usePages, BlocksEditor, PagesManager, cleanBlocks } from './spaces.jsx';

const CARD_COLS = 'id,slug,title,tagline,category,kind,cover_url,tags,plays,likes_count,forks_count,comments_count,allow_fork,is_official,featured,forked_from,created_at,owner_username,owner_name,owner_avatar';

export function xpOf(s) {
  if (!s) return { xp: 0, level: 1, pct: 0, next: 50 };
  const xp = s.games * 100 + Number(s.plays) + s.likes * 10 + s.forks * 25 + s.followers * 15 + s.posts * 5 + s.comments * 2;
  const level = Math.floor(Math.sqrt(xp / 50)) + 1;
  const cur = 50 * (level - 1) ** 2, nxt = 50 * level ** 2;
  return { xp, level, pct: Math.round(((xp - cur) / (nxt - cur)) * 100), next: nxt };
}
export function achievementsOf(s, p) {
  s = s || { games: 0, plays: 0, likes: 0, forks: 0, followers: 0, following: 0, posts: 0, comments: 0 };
  return [
    ['🕹️', 'First Upload', 'Post your first game', s.games >= 1],
    ['🏭', 'Game Factory', 'Post 5 games', s.games >= 5],
    ['❤️', 'Crowd Pleaser', 'Earn 10 likes', s.likes >= 10],
    ['🔥', 'Viral', 'Reach 1,000 plays', s.plays >= 1000],
    ['⑂', 'Forkmaster', 'Get remixed 3 times', s.forks >= 3],
    ['🦋', 'Social Butterfly', 'Gain 10 followers', s.followers >= 10],
    ['🗳️', 'Community Voice', 'Make 5 community posts', s.posts >= 5],
    ['💬', 'Chatterbox', 'Leave 20 comments', s.comments >= 20],
    ['🧭', 'Explorer', 'Follow 5 creators', s.following >= 5],
    ['🌟', 'Founding Player', 'Joined in the first season', p && new Date(p.created_at) < new Date('2027-03-01')],
  ];
}

export function ProfilePage({ username }) {
  const app = useApp();
  const [p, setP] = useState(null);
  const [missing, setMissing] = useState(false);
  const [stats, setStats] = useState(null);
  const [games, setGames] = useState({ loading: true, games: [] });
  const [friends, setFriends] = useState([]);
  const [feed, setFeed] = useState([]);
  const pages = usePages(p?.id);
  useEffect(() => {
    setP(null); setMissing(false);
    (async () => {
      const { data } = await sb.from('profiles').select('*').eq('username', username).maybeSingle();
      if (!data || data.is_banned) return setMissing(true);
      setP(data); title(data.display_name || data.username);
      const [st, gm, fr, fd] = await Promise.all([
        sb.rpc('profile_stats', { p_user: data.id }),
        sb.from('game_cards').select(CARD_COLS).eq('owner_id', data.id).order('created_at', { ascending: false }).limit(48),
        data.top_friends?.length ? sb.from('profiles').select('id,username,display_name,avatar_url').in('id', data.top_friends) : { data: [] },
        sb.from('activity').select(ACTIVITY_SELECT).eq('actor_id', data.id).order('created_at', { ascending: false }).limit(12),
      ]);
      setStats(st.data?.[0] || null);
      setGames({ loading: false, games: gm.data || [] });
      setFriends((data.top_friends || []).map((id) => (fr.data || []).find((f) => f.id === id)).filter(Boolean));
      setFeed(fd.data || []);
    })();
  }, [username]);
  if (missing) return <div class="wrap section"><Empty icon="👻" text={`No one called @${username} lives here (yet).`}><a class="btn" href="/explore">Back to the arcade</a></Empty></div>;
  if (!p) return <div class="wrap section"><div class="skeleton" style={{ height: 520 }} /></div>;
  const mine = app.user?.id === p.id;
  const xp = xpOf(stats);
  const tabs = <PageTabs username={p.username} pages={pages} />;

  if (p.custom_enabled && p.custom_html) {
    return (
      <div class="wrap" style={{ marginTop: 20 }}>
        <div class="panel tight row between mb">
          <div class="row"><Avatar p={p} size="md" /><div><b>{p.display_name || p.username}</b><div class="dim small">@{p.username} · Level {xp.level} · {n(stats?.followers)} followers</div></div></div>
          <div class="row">{mine ? <a class="btn sm yellow" href="/studio">✎ Edit my page</a> : <><FollowButton userId={p.id} /><ReportButton type="profile" id={p.id} small /></>}</div>
        </div>
        {tabs}
        <CustomFrame src={`${PLAY}/u/${p.username}`} label={`${p.username}'s page`} />
        <div class="section"><Guestbook p={p} mine={mine} /></div>
      </div>
    );
  }
  const accent = p.accent && p.theme === 'neon' ? { '--p-accent': p.accent } : {};
  return (
    <div class="wrap" style={{ marginTop: 20 }}>
      <div class={`pf theme-${p.theme} layout-${p.layout}`} style={accent}>
        <div class="pf-banner" style={p.banner_url ? { backgroundImage: `url("${p.banner_url.replace(/"/g, '')}")` } : null} />
        <div class="pf-head">
          <Avatar p={p} size="lg" />
          <div class="pf-name" style={{ flex: 1, minWidth: 200, paddingBottom: 6 }}>
            <h1>{p.display_name || p.username}</h1>
            <div class="handle">@{p.username} · Level {xp.level} {p.is_admin && <span class="badge yellow" style={{ marginLeft: 6 }}>Founder</span>}</div>
          </div>
          <div class="row" style={{ paddingBottom: 6 }}>
            {mine ? <><a class="btn sm yellow" href="/studio">✎ Customize page</a><a class="btn sm" href="/new">＋ Upload</a></> : <><FollowButton userId={p.id} /><ReportButton type="profile" id={p.id} small /></>}
          </div>
        </div>
        {pages.length > 0 && <div style={{ padding: '0 18px' }}>{tabs}</div>}
        <div class="pf-body">
          <div class="stack" style={{ gap: 16, alignContent: 'start' }}>
            {(p.mood || p.now_playing) && <div class="box mood">
              {p.mood && <div>Mood: <b>{p.mood}</b></div>}{p.now_playing && <div>🎧 Now playing: <b>{p.now_playing}</b></div>}</div>}
            <div class="box">
              <h3>{p.display_name || p.username}'s stats</h3>
              <div class="stat-row" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
                <div><b>{n(stats?.games)}</b><span>games</span></div><div><b>{n(stats?.plays)}</b><span>plays</span></div>
                <div><b>{n(stats?.likes)}</b><span>likes</span></div><div><b>{n(stats?.followers)}</b><span>followers</span></div>
              </div>
              <div class="small mt">Level {xp.level} · {n(xp.xp)} XP</div><div class="xp"><i style={{ width: `${xp.pct}%` }} /></div>
              {p.location && <div class="small mt">📍 {p.location}</div>}
              <div class="small dim">Joined <Time d={p.created_at} /></div>
            </div>
            <div class="box">
              <h3>Achievements</h3>
              <div class="achievements">{achievementsOf(stats, p).map(([i, t, d, ok]) => <span key={t} class={`ach ${ok ? '' : 'locked'}`} title={`${t}: ${d}${ok ? ' ✓' : ''}`}>{i}</span>)}</div>
            </div>
            {(p.github_username || (p.links || []).length > 0) && <div class="box">
              <h3>Links</h3>
              <div class="stack" style={{ gap: 8 }}>
                {p.github_username && <div class="link-list"><a href={`https://github.com/${p.github_username}`} target="_blank" rel="noopener nofollow">🐙 github.com/{p.github_username}<span class="u">GitHub</span></a></div>}
                <LinkList links={p.links} />
              </div>
            </div>}
            <div class="box">
              <h3>{p.display_name || p.username}'s Top {friends.length || 8}</h3>
              {friends.length ? <div class="top8">{friends.map((f) => <a key={f.id} href={`/u/${f.username}`}><Avatar p={f} />{f.display_name || f.username}</a>)}</div>
                : <p class="small" style={{ margin: 0, opacity: .7 }}>{mine ? <>No top friends yet. <a href="/studio">Pick them in your studio.</a></> : 'No top friends yet.'}</p>}
            </div>
          </div>
          <div class="stack" style={{ gap: 16, alignContent: 'start', minWidth: 0 }}>
            {(p.blocks || []).length > 0 && <div class="box"><h3>{p.display_name || p.username}'s Space</h3><SpaceBlocks blocks={p.blocks} /></div>}
            <div class="box"><h3>About me</h3><p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{p.bio || (mine ? 'Tell people who you are and what you make. Edit this in your studio.' : 'This player is still writing their story.')}</p></div>
            <div class="box"><h3>Games & builds</h3>
              <CardGrid {...games} cls="sm" empty={<p class="small" style={{ margin: 0, opacity: .7 }}>{mine ? <>Nothing posted yet. <a href="/new">Upload your first game →</a></> : 'No games yet.'}</p>} /></div>
            {feed.length > 0 && <div class="box"><h3>Recent activity</h3><div class="feed">{feed.map((a) => (
              <a key={a.id} class="feed-item" href={activityHref(a)} style={{ color: 'inherit' }}><span>⚡</span><span class="small">{activityText(a)}</span><span class="t"><Time d={a.created_at} /></span></a>))}</div></div>}
            <Guestbook p={p} mine={mine} boxed />
          </div>
        </div>
      </div>
    </div>
  );
}

function Guestbook({ p, mine, boxed }) {
  const app = useApp();
  const [list, setList] = useState(null);
  const [body, setBody] = useState('');
  const load = () => sb.from('guestbook').select('id,body,created_at,author_id,author:profiles!guestbook_author_id_fkey(username,display_name,avatar_url)').eq('profile_id', p.id).order('created_at', { ascending: false }).limit(50).then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, [p.id]);
  async function sign(e) {
    e.preventDefault(); if (!needUser() || !body.trim()) return;
    const r = await run(async () => must(await sb.from('guestbook').insert({ profile_id: p.id, author_id: app.user.id, body: body.trim() })), 'Signed! ✍️');
    if (r !== undefined) { setBody(''); load(); }
  }
  const del = async (id) => { await run(async () => must(await sb.from('guestbook').delete().eq('id', id))); load(); };
  const inner = (
    <>
      <h3>📖 Guestbook</h3>
      {!mine && <form onSubmit={sign} class="row" style={{ marginBottom: 10 }}><input value={body} onInput={(e) => setBody(e.target.value)} placeholder={`Leave ${p.display_name || p.username} a message`} maxLength={1000} style={{ flex: 1 }} /><button class="btn sm">Sign</button></form>}
      {list === null ? null : list.length === 0 ? <p class="small" style={{ margin: 0, opacity: .7 }}>No signatures yet.</p> :
        list.map((e) => (
          <div class="gb-entry" key={e.id}>
            <a href={`/u/${e.author?.username}`}><Avatar p={e.author} /></a>
            <div><div class="row" style={{ gap: 8 }}><a href={`/u/${e.author?.username}`}><b>@{e.author?.username}</b></a><span class="tiny" style={{ opacity: .6 }}><Time d={e.created_at} /></span>
              <span style={{ flex: 1 }} />{(mine || e.author_id === app.user?.id) ? <button class="btn ghost sm" onClick={() => del(e.id)}>✕</button> : <ReportButton type="guestbook" id={e.id} small />}</div>
              <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{e.body}</div></div>
          </div>))}
    </>
  );
  return boxed ? <div class="box">{inner}</div> : <div class="panel">{inner}</div>;
}

/* ---------------- studio (profile editor) ---------------- */
const FIELDS = ['username', 'display_name', 'bio', 'avatar_url', 'banner_url', 'mood', 'now_playing', 'location', 'github_username', 'website', 'links', 'theme', 'layout', 'accent', 'custom_enabled', 'custom_html', 'custom_css', 'custom_js', 'top_friends', 'blocks'];
export const PROFILE_STARTER_HTML = `<div class="page">
  <div class="banner"><img class="av" src="{{avatar}}" alt=""><h1>{{display_name}}</h1><p>@{{username}} · {{mood}}</p></div>
  <marquee>✨ Welcome to my corner of ai-games.dev ✨</marquee>
  <div class="cols">
    <section><h2>About me</h2><p>{{bio}}</p>{{links}}<h2>Top friends</h2>{{friends}}</section>
    <section><h2>My games</h2>{{games}}<h2>Guestbook</h2>{{guestbook}}</section>
  </div>
</div>`;
export const PROFILE_STARTER_CSS = `body { margin: 0; font-family: "Comic Sans MS", "Trebuchet MS", sans-serif; background: #000 url("https://www.transparenttextures.com/patterns/stardust.png"); color: #fff; }
.page { max-width: 900px; margin: 0 auto; padding: 16px; }
.banner { text-align: center; padding: 30px; background: linear-gradient(45deg, #ff00cc, #3333ff); border: 4px ridge #ff0; }
.av { width: 110px; height: 110px; border-radius: 50%; object-fit: cover; border: 4px solid #fff; }
marquee { color: #ff0; font-weight: bold; margin: 10px 0; }
.cols { display: grid; grid-template-columns: 1fr 1.4fr; gap: 16px; }
section { background: #111c; border: 2px dashed #0ff; padding: 12px; }
h2 { color: #0ff; border-bottom: 2px solid #f0f; }
a { color: #ff0; }
@media (max-width: 700px) { .cols { grid-template-columns: 1fr; } }`;
export const PROFILE_STARTER_JS = `// Make it sparkle ✨ (runs in a sandbox, can't touch your account)
document.addEventListener('mousemove', (e) => {
  const s = document.createElement('span');
  s.textContent = '✦'; s.style.cssText = 'position:fixed;pointer-events:none;color:#ff0;transition:1s;left:' + e.clientX + 'px;top:' + e.clientY + 'px';
  document.body.appendChild(s); requestAnimationFrame(() => { s.style.opacity = 0; s.style.transform = 'translateY(30px)'; });
  setTimeout(() => s.remove(), 1000);
});`;

export function Studio() {
  const app = useApp();
  const [f, setF] = useState(null);
  const [following, setFollowing] = useState([]);
  const [saving, setSaving] = useState(false);
  const [games, setGames] = useState([]);
  title('Your studio');
  useEffect(() => {
    if (!app.profile) return;
    const p = app.profile;
    setF(Object.fromEntries(FIELDS.map((k) => [k, p[k] ?? (k === 'links' || k === 'top_friends' || k === 'blocks' ? [] : k === 'custom_enabled' ? false : '')])));
    sb.from('follows').select('followee:profiles!follows_followee_id_fkey(id,username,display_name,avatar_url)').eq('follower_id', p.id).limit(200).then(({ data }) => setFollowing((data || []).map((x) => x.followee)));
    sb.from('games').select('slug,title,tagline,cover_url').eq('owner_id', p.id).eq('status', 'published').limit(12).then(({ data }) => setGames(data || []));
  }, [app.profile?.id]);
  if (!app.ready) return null;
  if (!app.user) return <div class="wrap section"><Empty icon="🔐" text="Sign in to build your page."><a class="btn" href="/signin?next=/studio">Sign in</a></Empty></div>;
  if (!f) return <div class="wrap section"><div class="skeleton" style={{ height: 400 }} /></div>;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const toggleFriend = (id) => set('top_friends', f.top_friends.includes(id) ? f.top_friends.filter((x) => x !== id) : f.top_friends.length >= 8 ? (toast('Top 8 means 8! Remove someone first.', 'err'), f.top_friends) : [...f.top_friends, id]);
  async function img(k, file) { const url = await run(() => uploadImage(app.user.id, file, k === 'avatar_url' ? 'avatar' : 'banner')); if (url) set(k, url); }
  async function save(e) {
    e.preventDefault();
    if (!/^[A-Za-z0-9_]{3,24}$/.test(f.username)) return toast('Usernames are 3-24 letters, numbers or underscores.', 'err');
    if (f.github_username && !/^[A-Za-z0-9-]{1,39}$/.test(f.github_username)) return toast('That GitHub username looks off.', 'err');
    for (const k of ['avatar_url', 'banner_url', 'website']) if (f[k] && !isHttps(f[k])) return toast(`${k.replace('_url', '')} must be an https:// link`, 'err');
    setSaving(true);
    const patch = { ...f, links: cleanLinks(f.links), blocks: cleanBlocks(f.blocks), github_username: f.github_username || null, website: f.website || null };
    for (const k of ['display_name', 'bio', 'avatar_url', 'banner_url', 'mood', 'now_playing', 'location', 'custom_html', 'custom_css', 'custom_js']) patch[k] = patch[k] || null;
    const r = await run(async () => must(await sb.from('profiles').update(patch).eq('id', app.user.id)), 'Saved! Looking good.');
    setSaving(false);
    if (r !== undefined) { await loadProfile(); navigate('/u/' + f.username); }
  }
  const preview = { ...f, blocks: cleanBlocks(f.blocks), __games: games, __friends: following.filter((x) => f.top_friends.includes(x.id)), __stats: null };
  return (
    <>
    <form class="wrap" onSubmit={save} style={{ marginTop: 28 }}>
      <div class="row between"><div><span class="kicker">Your studio</span><h1>Make your Space yours</h1></div>
        <div class="row"><a class="btn ghost" href={`/u/${app.profile.username}`}>View my page</a><button class="btn lime" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div></div>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>The basics</h2>
        <div class="form-grid">
          <label class="field">Username <small>ai-games.dev/u/{f.username}</small><input value={f.username} onInput={(e) => set('username', e.target.value.replace(/[^A-Za-z0-9_]/g, ''))} maxLength={24} /></label>
          <label class="field">Display name<input value={f.display_name} onInput={(e) => set('display_name', e.target.value)} maxLength={50} /></label>
          <label class="field full">About me<textarea value={f.bio} onInput={(e) => set('bio', e.target.value)} maxLength={4000} rows={5} placeholder="Who are you? What do you make? What are you playing?" /></label>
          <label class="field">Mood <small>MySpace rules apply</small><input value={f.mood} onInput={(e) => set('mood', e.target.value)} maxLength={80} placeholder="😎 shipping a jam game" /></label>
          <label class="field">Now playing / listening<input value={f.now_playing} onInput={(e) => set('now_playing', e.target.value)} maxLength={120} placeholder="Shardfall, or a synthwave playlist" /></label>
          <label class="field">Location<input value={f.location} onInput={(e) => set('location', e.target.value)} maxLength={80} /></label>
          <div class="field">Avatar<div class="row"><img src={f.avatar_url || '/favicon.svg'} class="avatar md" alt="" /><label class="btn ghost sm">Upload<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && img('avatar_url', e.target.files[0])} /></label></div></div>
          <div class="field full">Banner<div class="row">{f.banner_url && <img src={f.banner_url} alt="" style={{ height: 60, borderRadius: 8 }} />}<label class="btn ghost sm">Upload banner<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && img('banner_url', e.target.files[0])} /></label>{f.banner_url && <button type="button" class="btn ghost sm" onClick={() => set('banner_url', '')}>Remove</button>}</div></div>
        </div>
      </section>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>🐙 GitHub & links</h2>
        <div class="form-grid">
          <label class="field">GitHub username<div class="row" style={{ flexWrap: 'nowrap' }}><span class="dim">github.com/</span><input value={f.github_username || ''} onInput={(e) => set('github_username', e.target.value.trim())} maxLength={39} placeholder="octocat" /></div></label>
          <label class="field">Website<input value={f.website || ''} onInput={(e) => set('website', e.target.value.trim())} placeholder="https://…" /></label>
          <div class="field full">Your other projects, Vercel sites, apps & socials<LinkListEditor value={f.links} onChange={(v) => set('links', v)} max={24} labelPh="My AI agent" urlPh="https://my-agent.vercel.app" /></div>
        </div>
      </section>

      <section class="panel stack mt" id="space">
        <h2 style={{ marginBottom: 0 }}>🎛️ Your Space: music, videos, games, repos & more</h2>
        <p class="muted small" style={{ margin: 0 }}>No code needed. Paste a link and it becomes a player or a card on your page. With your own HTML on, place them anywhere with <code>{'{{blocks}}'}</code>.</p>
        <BlocksEditor value={f.blocks} onChange={(v) => set('blocks', v)} />
        {cleanBlocks(f.blocks).length > 0 && <><b class="small">Preview</b><div class={`pf theme-${f.theme}`}><div class="pf-body" style={{ gridTemplateColumns: '1fr' }}><div class="box"><SpaceBlocks blocks={cleanBlocks(f.blocks)} /></div></div></div></>}
      </section>

      <section class="panel stack mt">
        <div class="row between"><h2 style={{ margin: 0 }}>🎨 Look & feel</h2>
          <label class="row" style={{ gap: 8 }}><input type="checkbox" checked={f.custom_enabled} onChange={(e) => {
            set('custom_enabled', e.target.checked);
            if (e.target.checked && !f.custom_html) setF((x) => ({ ...x, custom_enabled: true, custom_html: PROFILE_STARTER_HTML, custom_css: PROFILE_STARTER_CSS, custom_js: PROFILE_STARTER_JS }));
          }} /><b>Use my own HTML / CSS / JS</b></label></div>
        {f.custom_enabled ? <>
          <p class="muted small" style={{ margin: 0 }}>Go wild. Your code runs in a sandbox on a separate domain, so it can't touch anyone's account. Your guestbook and follow button still appear around it.</p>
          <CustomCode kind="profile" g={preview} set={set} />
        </> : <>
          <b>Theme</b><ThemePicker value={f.theme} onChange={(v) => set('theme', v)} />
          <b>Layout</b><LayoutPicker value={f.layout} onChange={(v) => set('layout', v)} />
          {f.theme === 'neon' && <label class="field" style={{ maxWidth: 240 }}>Accent color<input type="color" value={f.accent || '#ff3ea5'} onInput={(e) => set('accent', e.target.value)} style={{ height: 44, padding: 4 }} /></label>}
        </>}
      </section>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>👯 Your Top 8</h2>
        <p class="muted small" style={{ margin: 0 }}>Pick up to 8 people you follow. Order matters, choose wisely. ({f.top_friends.length}/8)</p>
        {following.length === 0 ? <p class="small">Follow some creators first, then come back to pick your Top 8.</p> :
          <div class="tags">{following.map((u) => <button type="button" key={u.id} class={`chip ${f.top_friends.includes(u.id) ? 'on' : ''}`} onClick={() => toggleFriend(u.id)}>
            {f.top_friends.includes(u.id) && <b>#{f.top_friends.indexOf(u.id) + 1}</b>} @{u.username}</button>)}</div>}
      </section>
      <div class="row mt" style={{ justifyContent: 'flex-end' }}><button class="btn lg lime" disabled={saving}>{saving ? 'Saving…' : 'Save my page'}</button></div>
    </form>
    <div class="wrap"><PagesManager /></div>
    </>
  );
}
