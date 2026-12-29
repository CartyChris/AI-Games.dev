import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sb, useApp, n, ago, title, toast, run, must, navigate, blip, confetti, playerUrl, PLAY, SANDBOX, PAGE_SANDBOX, CATEGORIES, LICENSES, query, isHttps, hostOf, state } from '../lib.js';
import { Avatar, Cover, Empty, Modal, Tabs, ReportButton, FollowButton, LinkList, needUser, Time, iconFor } from '../components.jsx';
import { forkGame, downloadGame } from '../upload.js';
import { fallbackBySlug } from '../fallback.js';

const GAME_SELECT = '*, owner:profiles!games_owner_id_fkey(id,username,display_name,avatar_url,github_username), parent:games!games_forked_from_fkey(slug,title,owner:profiles!games_owner_id_fkey(username))';

export function GamePage({ slug, route }) {
  const app = useApp();
  const [g, setG] = useState(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState(query().tab || 'about');
  const [liked, setLiked] = useState(false);
  const [modal, setModal] = useState(null);
  const reload = async () => {
    const { data, error } = await sb.from('games').select(GAME_SELECT).eq('slug', slug).maybeSingle()
      .then((r) => r, (e) => ({ data: null, error: e }));
    const row = data || (error ? fallbackBySlug(slug) : null);
    if (!row) setMissing(true); else { setG(row); setMissing(false); }
  };
  useEffect(() => { setG(null); setMissing(false); reload(); setTab(query().tab || 'about'); }, [slug]);
  useEffect(() => { if (g) title(g.title); }, [g?.title]);
  useEffect(() => {
    if (!g || !app.user) return setLiked(false);
    sb.from('game_likes').select('game_id').eq('user_id', app.user.id).eq('game_id', g.id).maybeSingle().then(({ data }) => setLiked(!!data));
  }, [g?.id, app.user?.id]);

  if (missing) return <div class="wrap section"><Empty icon="🕳️" text="This game doesn't exist, or it's hidden."><a class="btn" href="/explore">Back to the arcade</a></Empty></div>;
  if (!g) return <div class="wrap section"><div class="skeleton" style={{ height: 480 }} /></div>;
  const mine = app.user?.id && g.owner_id === app.user.id;
  const canFork = g.kind !== 'link' && (g.allow_fork || mine);

  async function toggleLike() {
    if (!needUser()) return;
    if (liked) {
      await run(async () => must(await sb.from('game_likes').delete().eq('user_id', app.user.id).eq('game_id', g.id)));
      setLiked(false); setG({ ...g, likes_count: Math.max(0, g.likes_count - 1) });
    } else {
      const r = await run(async () => must(await sb.from('game_likes').insert({ user_id: app.user.id, game_id: g.id })));
      if (r !== undefined) { setLiked(true); blip('like'); setG({ ...g, likes_count: g.likes_count + 1 }); }
    }
  }

  const theme = g.page_theme || 'neon';
  return (
    <div class="wrap">
      {g.status !== 'published' && <div class="notice mt">This game is <b>{g.status}</b>. Only you can see it.</div>}
      <div class="game-top">
        <div>
          <Player g={g} />
          <div class="game-title">
            <h1>{g.title}</h1>
            {g.is_official && <span class="badge yellow">Official</span>}
            <span class="chip">{CATEGORIES[g.category]}</span>
          </div>
          {g.tagline && <p class="muted" style={{ fontSize: '1.1rem', marginBottom: 10 }}>{g.tagline}</p>}
          {g.parent && <p class="small">⑂ Remix of <a href={`/g/${g.parent.slug}`}>{g.parent.title}</a>{g.parent.owner && <> by <a href={`/u/${g.parent.owner.username}`}>@{g.parent.owner.username}</a></>}</p>}
          <div class="row" style={{ marginTop: 12 }}>
            <button class={`btn ${liked ? '' : 'ghost'}`} onClick={toggleLike}>{liked ? '♥' : '♡'} {n(g.likes_count)}</button>
            {canFork && <button class="btn cyan" onClick={() => needUser() && setModal('fork')}>⑂ Fork & remix</button>}
            {g.allow_download && g.kind !== 'link' && <button class="btn ghost" onClick={() => downloadGame(g)}>⬇ Download</button>}
            <button class="btn ghost" onClick={() => setModal('share')}>↗ Share / embed</button>
            {mine && <a class="btn yellow" href={`/g/${g.slug}/edit`}>✎ Edit</a>}
            {!mine && <ReportButton type="game" id={g.id} />}
            {app.profile?.is_admin && <AdminGameTools g={g} onDone={reload} />}
          </div>
        </div>
        <aside class="side-card">
          <div class="panel tight">
            <div class="row" style={{ marginBottom: 12 }}>
              {g.owner ? <a href={`/u/${g.owner.username}`} class="row" style={{ gap: 10, color: 'var(--ink)' }}><Avatar p={g.owner} size="md" /><div><b>{g.owner.display_name || g.owner.username}</b><div class="dim small">@{g.owner.username}</div></div></a>
                : <div class="row" style={{ gap: 10 }}><img src="/favicon.svg" class="avatar md" alt="" /><div><b>ai-games.dev</b><div class="dim small">Official</div></div></div>}
              <span style={{ flex: 1 }} />
              {g.owner && <FollowButton userId={g.owner.id} />}
            </div>
            <div class="stat-row">
              <div><b>{n(g.plays)}</b><span>plays</span></div><div><b>{n(g.likes_count)}</b><span>likes</span></div>
              <div><b>{n(g.forks_count)}</b><span>forks</span></div><div><b>{n(g.comments_count)}</b><span>comments</span></div>
            </div>
          </div>
          <div class="panel tight stack" style={{ gap: 8 }}>
            <h3 style={{ margin: 0 }}>Permissions</h3>
            <Perm ok={g.kind !== 'link'} label={g.kind === 'link' ? 'Opens on its own site' : 'Play in browser'} />
            <Perm ok={g.allow_download} label="Download the files" />
            <Perm ok={g.allow_fork} label="Fork, remix & update" />
            <Perm ok={g.allow_community} label="Community polls & feedback" />
            <div class="perm"><span>📜</span><span>{LICENSES[g.license]?.label} <span class="dim small">· {LICENSES[g.license]?.desc}</span></span></div>
          </div>
          <MadeWith g={g} />
          {(g.tags || []).length > 0 && <div class="tags">{g.tags.map((t) => <a class="chip" key={t} href={`/explore?tag=${encodeURIComponent(t)}`}>#{t}</a>)}</div>}
        </aside>
      </div>

      <div class="section">
        <Tabs value={tab} onChange={(t) => { setTab(t); history.replaceState({}, '', `/g/${g.slug}${t === 'about' ? '' : '?tab=' + t}`); }}
          tabs={[{ id: 'about', label: 'About' }, { id: 'community', label: '🗳️ Community' }, { id: 'comments', label: '💬 Comments', count: g.comments_count },
            { id: 'scores', label: '🏆 Leaderboard' }, { id: 'remixes', label: '⑂ Remix tree', count: g.forks_count }]} />
        <div class={g.page_mode === 'theme' && theme !== 'neon' ? `pf theme-${theme}` : ''} style={g.page_mode === 'theme' && theme !== 'neon' ? { padding: 20 } : null}>
          {tab === 'about' && <About g={g} />}
          {tab === 'community' && <Board g={g} mine={mine} />}
          {tab === 'comments' && <Comments g={g} mine={mine} onCount={(c) => setG({ ...g, comments_count: c })} />}
          {tab === 'scores' && <Leaderboard g={g} />}
          {tab === 'remixes' && <RemixTree g={g} />}
        </div>
      </div>

      {modal === 'fork' && <ForkModal g={g} onClose={() => setModal(null)} />}
      {modal === 'share' && <ShareModal g={g} onClose={() => setModal(null)} />}
    </div>
  );
}

function Perm({ ok, label }) { return <div class="perm"><b class={ok ? 'y' : 'n'}>{ok ? '✓' : '✕'}</b><span class={ok ? '' : 'dim'}>{label}</span></div>; }

function MadeWith({ g }) {
  const tools = (g.tools || []).filter((t) => t.name || isHttps(t.url));
  const has = g.repo_url || tools.length || (g.links || []).length || g.engine || g.ai_models || g.owner?.github_username;
  if (!has) return null;
  return (
    <div class="panel tight stack" style={{ gap: 10 }}>
      <h3 style={{ margin: 0 }}>Made with</h3>
      {(g.engine || g.ai_models) && <div class="tags">{g.engine && <span class="chip">⚙️ {g.engine}</span>}{g.ai_models && g.ai_models.split(',').map((m) => m.trim()).filter(Boolean).map((m) => <span class="chip" key={m}>🧠 {m}</span>)}</div>}
      <div class="link-list">
        {isHttps(g.repo_url) && <a href={g.repo_url} target="_blank" rel="noopener nofollow ugc">{iconFor(g.repo_url)} Source code<span class="u">{hostOf(g.repo_url)}</span></a>}
        {g.owner?.github_username && <a href={`https://github.com/${g.owner.github_username}`} target="_blank" rel="noopener nofollow">🐙 @{g.owner.github_username} on GitHub<span class="u">github.com</span></a>}
      </div>
      {tools.length > 0 && <><div class="dim small">Tools & repos used</div><LinkList links={tools} keyName="name" icon="🛠️" /></>}
      {(g.links || []).length > 0 && <><div class="dim small">More links</div><LinkList links={g.links} /></>}
    </div>
  );
}

/* ---------------- player ---------------- */
const played = new Set();
export function Player({ g, embed }) {
  const [on, setOn] = useState(embed || query().play === '1');
  const [nonce, setNonce] = useState(0);
  const box = useRef(); const frame = useRef();
  const url = playerUrl(g);
  const ratio = { '16:9': 56.25, '4:3': 75, '1:1': 100, '9:16': 177.78, full: 62 }[g.aspect || '16:9'];
  useEffect(() => { setOn(embed || query().play === '1'); }, [g.id]);
  useEffect(() => {
    if (!on || played.has(g.id)) return;
    played.add(g.id); sb.rpc('record_play', { p_game: g.id });
  }, [on, g.id]);
  useEffect(() => {
    async function onMsg(e) {
      if (e.origin !== PLAY || e.source !== frame.current?.contentWindow || !e.data?.__aigames) return;
      const d = e.data;
      if (d.type === 'score') {
        if (!state.user) return toast(`Score ${n(d.score)}! Sign in to get on the leaderboard.`, 'ach');
        const { error } = await sb.rpc('submit_score', { p_game: g.id, p_score: d.score, p_board: d.board || 'default' });
        if (!error) { toast(`🏆 Score posted: ${Number(d.score).toLocaleString()}`, 'ach'); blip('up'); }
      } else if (d.type === 'achievement') { toast(`${d.icon || '🏆'} Achievement: ${d.name}`, 'ach'); blip('coin'); confetti(40); }
    }
    addEventListener('message', onMsg);
    return () => removeEventListener('message', onMsg);
  }, [g.id]);
  function fullscreen() {
    const el = box.current;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => el.classList.toggle('fs-fake'));
    else el.classList.toggle('fs-fake');
  }
  if (g.kind === 'link') {
    return (
      <div class="player"><div class="ratio" style={{ paddingTop: '56.25%' }}>
        <div class="start" onClick={() => { sb.rpc('record_play', { p_game: g.id }); window.open(g.external_url, '_blank', 'noopener'); }}>
          <div style={{ position: 'absolute', inset: 0 }}><Cover g={g} /></div>
          <div class="go"><b>{g.title}</b><span class="btn lg yellow">Open {hostOf(g.external_url)} ↗</span>
            <span class="small" style={{ textShadow: '0 1px 0 #000' }}>Runs on its own site, in a new tab</span></div>
        </div>
      </div></div>
    );
  }
  return (
    <div class="player" ref={box}>
      <div class="ratio" style={{ paddingTop: g.aspect === 'full' ? 'min(62%, 78vh)' : `${ratio}%` }}>
        {on ? <iframe key={nonce} ref={frame} src={url} title={g.title} sandbox={SANDBOX}
          allow="fullscreen; gamepad; autoplay; clipboard-write; accelerometer; gyroscope" allowFullScreen loading="eager" />
          : <div class="start" onClick={() => { blip('coin'); setOn(true); }}>
            <div style={{ position: 'absolute', inset: 0 }}><Cover g={g} /></div>
            <div class="go"><b>{g.title}</b><span class="btn lg yellow"><span class="coin">▶ PRESS START</span></span></div>
          </div>}
      </div>
      {!embed && <div class="player-bar">
        <button class="btn sm ghost" onClick={fullscreen}>⛶ Fullscreen</button>
        {on && <button class="btn sm ghost" onClick={() => setNonce(nonce + 1)}>↻ Restart</button>}
        <a class="btn sm ghost" href={url} target="_blank" rel="noopener">↗ Pop out</a>
        <span class="dim tiny" style={{ marginLeft: 'auto' }}>Runs sandboxed on a separate domain. It can't see your account.</span>
      </div>}
    </div>
  );
}

/* ---------------- about ---------------- */
function About({ g }) {
  const [h, setH] = useState(700);
  const ref = useRef();
  useEffect(() => {
    function onMsg(e) { if (e.origin === PLAY && e.source === ref.current?.contentWindow && e.data?.type === 'height') setH(Math.min(Math.max(e.data.h, 200), 8000)); }
    addEventListener('message', onMsg); return () => removeEventListener('message', onMsg);
  }, []);
  return (
    <div class="stack" style={{ gap: 20 }}>
      {g.page_mode === 'custom' && g.page_html && <iframe ref={ref} class="custom-frame" style={{ height: h }} src={`${PLAY}/gp/${g.slug}`} sandbox={PAGE_SANDBOX} title="Creator's custom page" />}
      {g.description ? <div class="prose"><p>{g.description}</p></div> : g.page_mode !== 'custom' && <p class="muted">No description yet.</p>}
      {g.controls && <div class="panel tight prose"><h3>🎮 Controls</h3><p class="small">{g.controls}</p></div>}
      <p class="dim small">Published <Time d={g.created_at} /> · updated <Time d={g.updated_at} /> · version {g.version}</p>
    </div>
  );
}

/* ---------------- share / embed ---------------- */
function ShareModal({ g, onClose }) {
  const url = `${location.origin}/g/${g.slug}`;
  const embed = `<iframe src="${location.origin}/embed/${g.slug}" width="960" height="600" allow="fullscreen; gamepad; autoplay" style="border:0;border-radius:12px" title="${g.title.replace(/"/g, '')}"></iframe>`;
  const copy = (t) => navigator.clipboard.writeText(t).then(() => toast('Copied!'));
  return (
    <Modal onClose={onClose}>
      <h2>Share {g.title}</h2>
      <div class="stack">
        <label class="field">Link<div class="row"><input readOnly value={url} style={{ flex: 1 }} /><button class="btn sm" onClick={() => copy(url)}>Copy</button></div></label>
        {g.kind !== 'link' && <label class="field">Embed code <small>Paste into any site</small><textarea readOnly value={embed} class="code" style={{ minHeight: 90 }} /><button class="btn sm cyan" onClick={() => copy(embed)}>Copy embed</button></label>}
        {navigator.share && <button class="btn ghost" onClick={() => navigator.share({ title: g.title, url })}>Share…</button>}
      </div>
    </Modal>
  );
}

/* ---------------- fork ---------------- */
function ForkModal({ g, onClose }) {
  const app = useApp();
  const [name, setName] = useState(`${g.title} Remix`);
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);
  async function go() {
    setBusy(true);
    const res = await run(() => forkGame(g, name, app.user.id, setProg));
    setBusy(false);
    if (res) { confetti(); toast('Forked! Make it yours.'); navigate(`/g/${res.slug}/edit?forked=1`); }
  }
  return (
    <Modal onClose={onClose}>
      <h2>⑂ Fork {g.title}</h2>
      <p class="muted">You'll get your own copy to edit and publish. The original stays credited, and your remix shows up in its remix tree.</p>
      {g.license === 'remix-credit' && <div class="notice mb">The creator asks that remixes keep their credit and link back. ai-games.dev does that for you automatically.</div>}
      <div class="stack">
        <label class="field">Name your remix<input value={name} onInput={(e) => setName(e.target.value)} maxLength={80} /></label>
        {busy && <div class="progress"><i style={{ width: `${Math.round(prog * 100)}%` }} /></div>}
        <div class="row"><button class="btn cyan" disabled={busy || !name.trim()} onClick={go}>{busy ? 'Copying files…' : 'Create my fork'}</button><button class="btn ghost" onClick={onClose}>Cancel</button></div>
      </div>
    </Modal>
  );
}

function AdminGameTools({ g, onDone }) {
  const act = async (status, featured) => { await run(async () => must(await sb.rpc('admin_moderate_game', { p_game: g.id, p_status: status, p_featured: featured })), 'Done'); onDone(); };
  return <>
    <button class="btn sm purple" onClick={() => act(null, !g.featured)}>{g.featured ? '☆ Unfeature' : '★ Feature'}</button>
    <button class="btn sm red" onClick={() => act(g.status === 'hidden' ? 'published' : 'hidden', null)}>{g.status === 'hidden' ? 'Unhide' : 'Hide'}</button>
  </>;
}

/* ---------------- comments ---------------- */
const AUTHOR = 'author:profiles!comments_author_id_fkey(username,display_name,avatar_url)';
function Comments({ g, mine, onCount }) {
  const app = useApp();
  const [list, setList] = useState(null);
  const [body, setBody] = useState('');
  const load = () => sb.from('comments').select(`id,body,created_at,author_id,${AUTHOR}`).eq('game_id', g.id).order('created_at', { ascending: false }).limit(100).then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, [g.id]);
  async function post(e) {
    e.preventDefault();
    if (!needUser() || !body.trim()) return;
    const r = await run(async () => must(await sb.from('comments').insert({ game_id: g.id, author_id: app.user.id, body: body.trim() })));
    if (r !== undefined) { setBody(''); load(); onCount(g.comments_count + 1); }
  }
  async function del(c) { await run(async () => must(await sb.from('comments').delete().eq('id', c.id))); load(); onCount(Math.max(0, g.comments_count - 1)); }
  return (
    <div class="prose" style={{ maxWidth: 820 }}>
      <form onSubmit={post} class="stack">
        <textarea value={body} onInput={(e) => setBody(e.target.value)} placeholder={app.user ? 'Say something nice (or useful)…' : 'Sign in to comment'} maxLength={3000} />
        <div><button class="btn" disabled={!body.trim()}>Post comment</button></div>
      </form>
      {list === null ? <div class="skeleton mt" style={{ height: 120 }} /> : list.length === 0 ? <p class="muted mt">No comments yet.</p> :
        list.map((c) => (
          <div class="comment" key={c.id}>
            <a href={`/u/${c.author?.username}`}><Avatar p={c.author} size="md" /></a>
            <div>
              <div class="row" style={{ gap: 8 }}><a class="who" href={`/u/${c.author?.username}`}>{c.author?.display_name || c.author?.username}</a><span class="dim tiny"><Time d={c.created_at} /></span>
                <span style={{ flex: 1 }} />
                {(mine || c.author_id === app.user?.id || app.profile?.is_admin) ? <button class="btn ghost sm" onClick={() => del(c)}>🗑</button> : <ReportButton type="comment" id={c.id} small />}
              </div>
              <div class="body">{c.body}</div>
            </div>
          </div>
        ))}
    </div>
  );
}

/* ---------------- community board ---------------- */
const KINDS = { feedback: '💬 Feedback', idea: '💡 Idea', bug: '🐞 Bug', poll: '🗳️ Poll', devlog: '📓 Devlog', question: '❓ Question' };
const STATUSES = { open: 'Open', planned: 'Planned', in_progress: 'In progress', done: 'Shipped', declined: 'Not planned' };
export function Board({ g, mine }) {
  const app = useApp();
  const [posts, setPosts] = useState(null);
  const [opts, setOpts] = useState({});
  const [myVotes, setMyVotes] = useState({});
  const [myUp, setMyUp] = useState({});
  const [filter, setFilter] = useState('all');
  const [view, setView] = useState('list');
  const [compose, setCompose] = useState(false);
  async function load() {
    const { data } = await sb.from('posts').select(`*, author:profiles!posts_author_id_fkey(username,display_name,avatar_url)`).eq('game_id', g.id)
      .order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(200);
    const list = data || [];
    setPosts(list);
    const pollIds = list.filter((p) => p.kind === 'poll').map((p) => p.id);
    const ids = list.map((p) => p.id);
    if (pollIds.length) {
      const { data: o } = await sb.from('poll_options').select('*').in('post_id', pollIds).order('position');
      const map = {}; (o || []).forEach((x) => (map[x.post_id] = map[x.post_id] || []).push(x)); setOpts(map);
    }
    if (state.user && ids.length) {
      const [{ data: v }, { data: u }] = await Promise.all([
        sb.from('poll_votes').select('post_id,option_id').eq('user_id', state.user.id).in('post_id', ids),
        sb.from('post_upvotes').select('post_id').eq('user_id', state.user.id).in('post_id', ids)]);
      setMyVotes(Object.fromEntries((v || []).map((x) => [x.post_id, x.option_id])));
      setMyUp(Object.fromEntries((u || []).map((x) => [x.post_id, true])));
    }
  }
  useEffect(() => { load(); }, [g.id, app.user?.id]);
  const shown = (posts || []).filter((p) => filter === 'all' || p.kind === filter);
  const canPost = g.allow_community || mine;
  return (
    <div>
      <div class="row between mb">
        <div class="board-filters" style={{ margin: 0 }}>
          <button class={`chip ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>All</button>
          {Object.entries(KINDS).map(([k, v]) => <button key={k} class={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{v}</button>)}
        </div>
        <div class="row">
          <button class={`btn sm ghost ${view === 'list' ? 'on' : ''}`} onClick={() => setView('list')}>☰ List</button>
          <button class={`btn sm ghost ${view === 'roadmap' ? 'on' : ''}`} onClick={() => setView('roadmap')}>🗺️ Roadmap</button>
          {canPost && <button class="btn sm" onClick={() => needUser() && setCompose(true)}>＋ New post</button>}
        </div>
      </div>
      {!g.allow_community && <div class="notice info mb">The creator has community posts turned off for this game. They can still post devlogs and polls.</div>}
      {posts === null ? <div class="skeleton" style={{ height: 160 }} /> : view === 'roadmap' ? <Roadmap posts={posts.filter((p) => p.kind !== 'devlog')} /> :
        shown.length === 0 ? <Empty icon="🗳️" text="No posts yet. Start a poll, share an idea or report a bug.">{canPost && <button class="btn" onClick={() => needUser() && setCompose(true)}>Start the conversation</button>}</Empty> :
          <div class="stack">{shown.map((p) => <Post key={p.id} p={p} g={g} mine={mine} options={opts[p.id] || []} myVote={myVotes[p.id]} upvoted={!!myUp[p.id]} onChange={load} />)}</div>}
      {compose && <Composer g={g} mine={mine} onClose={() => setCompose(false)} onDone={() => { setCompose(false); load(); }} />}
    </div>
  );
}
function Roadmap({ posts }) {
  const cols = [['open', '💭 Ideas & open'], ['planned', '📌 Planned'], ['in_progress', '🔨 In progress'], ['done', '🚀 Shipped']];
  return <div class="roadmap">{cols.map(([k, l]) => (
    <div class="col" key={k}><h4>{l}</h4>{posts.filter((p) => p.status === k).map((p) => <div class="item" key={p.id}><span class={`kind kind-${p.kind}`}>{p.kind}</span> {p.title} <span class="dim small">▲{p.votes_count}</span></div>)}</div>
  ))}</div>;
}
function Post({ p, g, mine, options, myVote, upvoted, onChange }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const total = options.reduce((s, o) => s + o.votes_count, 0);
  const closed = p.closes_at && new Date(p.closes_at) < new Date();
  async function vote(o) {
    if (!needUser() || closed) return;
    if (myVote) await sb.from('poll_votes').delete().eq('post_id', p.id).eq('user_id', app.user.id);
    if (myVote !== o.id) await run(async () => must(await sb.from('poll_votes').insert({ post_id: p.id, option_id: o.id, user_id: app.user.id })));
    blip('click'); onChange();
  }
  async function upvote() {
    if (!needUser()) return;
    if (upvoted) await run(async () => must(await sb.from('post_upvotes').delete().eq('post_id', p.id).eq('user_id', app.user.id)));
    else await run(async () => must(await sb.from('post_upvotes').insert({ post_id: p.id, user_id: app.user.id })));
    blip('like'); onChange();
  }
  const setStatus = async (status, pinned) => { await run(async () => must(await sb.rpc('set_post_status', { p_post: p.id, p_status: status, p_pinned: pinned }))); onChange(); };
  const del = async () => { if (confirm('Delete this post?')) { await run(async () => must(await sb.from('posts').delete().eq('id', p.id))); onChange(); } };
  return (
    <div class={`post ${p.pinned ? 'pinned' : ''}`}>
      <div class="vote">
        {p.kind === 'poll' ? <><span style={{ fontSize: '1.4rem' }}>🗳️</span><b>{total}</b><span class="dim tiny">votes</span></>
          : <><button class={upvoted ? 'on' : ''} onClick={upvote} aria-label="Upvote">▲</button><b>{p.votes_count}</b></>}
      </div>
      <div class="stack" style={{ gap: 8, minWidth: 0 }}>
        <div class="row" style={{ gap: 8 }}>
          {p.pinned && <span title="Pinned">📌</span>}
          <span class={`kind kind-${p.kind}`}>{p.kind}</span>
          {p.status !== 'open' && <span class={`status status-${p.status}`}>{STATUSES[p.status]}</span>}
          {closed && <span class="status">Closed</span>}
          <b style={{ fontSize: '1.05rem' }}>{p.title}</b>
        </div>
        {p.body && <p style={{ margin: 0, whiteSpace: 'pre-wrap' }} class="small">{p.body}</p>}
        {p.kind === 'poll' && <div class="stack" style={{ gap: 6 }}>{options.map((o) => {
          const pct = total ? Math.round((o.votes_count / total) * 100) : 0;
          return <button class={`poll-opt ${myVote === o.id ? 'mine' : ''}`} key={o.id} onClick={() => vote(o)} disabled={closed}>
            <i class="bar" style={{ width: `${myVote || closed ? pct : 0}%` }} /><span>{myVote === o.id ? '✓ ' : ''}{o.label}</span><span>{myVote || closed ? `${pct}%` : ''}</span></button>;
        })}{p.closes_at && <span class="dim tiny">{closed ? 'Closed' : 'Closes'} {new Date(p.closes_at).toLocaleDateString()}</span>}</div>}
        <div class="row small dim" style={{ gap: 10 }}>
          <a href={`/u/${p.author?.username}`} class="row" style={{ gap: 6 }}><Avatar p={p.author} size="sm" />@{p.author?.username}</a>
          <Time d={p.created_at} />
          <button class="btn ghost sm" onClick={() => setOpen(!open)}>💬 {p.replies_count}</button>
          {(mine || app.profile?.is_admin) && <>
            <select value={p.status} onChange={(e) => setStatus(e.target.value, null)} style={{ width: 'auto', padding: '4px 8px', fontSize: '.8rem' }}>
              {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button class="btn ghost sm" onClick={() => setStatus(null, !p.pinned)}>{p.pinned ? 'Unpin' : '📌 Pin'}</button>
          </>}
          {(mine || p.author_id === app.user?.id || app.profile?.is_admin) ? <button class="btn ghost sm" onClick={del}>🗑</button> : <ReportButton type="post" id={p.id} small />}
        </div>
        {open && <Replies post={p} onChange={onChange} />}
      </div>
    </div>
  );
}
function Replies({ post, onChange }) {
  const app = useApp();
  const [list, setList] = useState(null);
  const [body, setBody] = useState('');
  const load = () => sb.from('comments').select(`id,body,created_at,author_id,${AUTHOR}`).eq('post_id', post.id).order('created_at').then(({ data }) => setList(data || []));
  useEffect(() => { load(); }, [post.id]);
  async function send(e) {
    e.preventDefault(); if (!needUser() || !body.trim()) return;
    const r = await run(async () => must(await sb.from('comments').insert({ post_id: post.id, author_id: app.user.id, body: body.trim() })));
    if (r !== undefined) { setBody(''); load(); onChange(); }
  }
  return (
    <div style={{ borderLeft: '3px solid var(--line2)', paddingLeft: 12 }}>
      {(list || []).map((c) => <div key={c.id} class="small" style={{ padding: '6px 0' }}><a href={`/u/${c.author?.username}`}><b>@{c.author?.username}</b></a> <span class="dim tiny"><Time d={c.created_at} /></span><div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div></div>)}
      <form onSubmit={send} class="row" style={{ marginTop: 6 }}><input value={body} onInput={(e) => setBody(e.target.value)} placeholder="Reply…" maxLength={3000} style={{ flex: 1 }} /><button class="btn sm">Reply</button></form>
    </div>
  );
}
function Composer({ g, mine, onClose, onDone }) {
  const app = useApp();
  const [kind, setKind] = useState('poll');
  const [t, setT] = useState('');
  const [body, setBody] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const kinds = Object.entries(KINDS).filter(([k]) => k !== 'devlog' || mine);
  async function submit(e) {
    e.preventDefault();
    const opts = options.map((o) => o.trim()).filter(Boolean);
    if (kind === 'poll' && opts.length < 2) return toast('A poll needs at least 2 options', 'err');
    setBusy(true);
    const r = await run(async () => {
      const post = must(await sb.from('posts').insert({ game_id: g.id, author_id: app.user.id, kind, title: t.trim(), body: body.trim() || null,
        closes_at: kind === 'poll' && days !== '0' ? new Date(Date.now() + Number(days) * 864e5).toISOString() : null }).select('id').single());
      if (kind === 'poll') must(await sb.from('poll_options').insert(opts.map((label, i) => ({ post_id: post.id, label, position: i }))));
      return post;
    }, kind === 'poll' ? 'Poll is live!' : 'Posted!');
    setBusy(false);
    if (r) onDone();
  }
  return (
    <Modal onClose={onClose}>
      <h2>New community post</h2>
      <form class="stack" onSubmit={submit}>
        <div class="tags">{kinds.map(([k, v]) => <button type="button" key={k} class={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{v}</button>)}</div>
        <label class="field">{kind === 'poll' ? 'Question' : 'Title'}<input required value={t} onInput={(e) => setT(e.target.value)} maxLength={140}
          placeholder={kind === 'poll' ? 'What should the next update add?' : kind === 'bug' ? 'What went wrong?' : 'Give it a short title'} /></label>
        <label class="field">Details <small>optional</small><textarea value={body} onInput={(e) => setBody(e.target.value)} maxLength={8000} /></label>
        {kind === 'poll' && <div class="stack" style={{ gap: 8 }}>
          <b class="small">Options</b>
          {options.map((o, i) => <div class="row" key={i}><input value={o} onInput={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} maxLength={100} placeholder={`Option ${i + 1}`} style={{ flex: 1 }} />
            {options.length > 2 && <button type="button" class="btn ghost sm" onClick={() => setOptions(options.filter((_, j) => j !== i))}>✕</button>}</div>)}
          {options.length < 8 && <button type="button" class="btn ghost sm" style={{ justifySelf: 'start' }} onClick={() => setOptions([...options, ''])}>＋ Add option</button>}
          <label class="field">Closes after<select value={days} onChange={(e) => setDays(e.target.value)}><option value="1">1 day</option><option value="3">3 days</option><option value="7">1 week</option><option value="30">30 days</option><option value="0">Never</option></select></label>
        </div>}
        <div class="row"><button class="btn" disabled={busy}>{busy ? 'Posting…' : 'Post'}</button><button type="button" class="btn ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

/* ---------------- leaderboard ---------------- */
function Leaderboard({ g }) {
  const [boards, setBoards] = useState(['default']);
  const [board, setBoard] = useState('default');
  const [rows, setRows] = useState(null);
  useEffect(() => { sb.from('scores').select('board').eq('game_id', g.id).limit(1000).then(({ data }) => { const b = [...new Set((data || []).map((x) => x.board))]; if (b.length) { setBoards(b); setBoard(b.includes('default') ? 'default' : b[0]); } }); }, [g.id]);
  useEffect(() => { setRows(null); sb.rpc('leaderboard', { p_game: g.id, p_board: board, p_limit: 50 }).then(({ data }) => setRows(data || [])); }, [g.id, board]);
  return (
    <div style={{ maxWidth: 720 }}>
      {boards.length > 1 && <div class="tags mb">{boards.map((b) => <button key={b} class={`chip ${board === b ? 'on' : ''}`} onClick={() => setBoard(b)}>{b}</button>)}</div>}
      {rows === null ? <div class="skeleton" style={{ height: 200 }} /> : rows.length === 0 ? (
        <Empty icon="🏆" text="No scores yet.">
          <p class="small muted">Creators: add <code>AIGames.submitScore(score)</code> to your game and this board lights up. <a href="/docs">See the SDK →</a></p>
        </Empty>) : (
        <table class="lb"><thead><tr><th>#</th><th>Player</th><th style={{ textAlign: 'right' }}>Best</th></tr></thead><tbody>
          {rows.map((r, i) => <tr key={r.user_id}><td>{i + 1}</td><td><a href={`/u/${r.username}`} class="row" style={{ gap: 8, color: 'var(--ink)' }}><Avatar p={r} size="sm" />{r.display_name || r.username}</a></td><td class="score">{Number(r.best).toLocaleString()}</td></tr>)}
        </tbody></table>)}
    </div>
  );
}

/* ---------------- remix tree ---------------- */
function RemixTree({ g }) {
  const [rows, setRows] = useState(null);
  useEffect(() => { sb.rpc('remix_tree', { p_game: g.id }).then(({ data }) => setRows(data || [])); }, [g.id]);
  const ordered = useMemo(() => {
    if (!rows) return [];
    const kids = {}; rows.forEach((r) => (kids[r.parent_id || 'root'] = kids[r.parent_id || 'root'] || []).push(r));
    const root = rows.find((r) => r.depth === 0);
    const out = [];
    const walk = (node, prefix, last) => {
      out.push({ ...node, prefix: node.depth === 0 ? '' : prefix + (last ? '└─ ' : '├─ ') });
      const ch = kids[node.id] || [];
      ch.forEach((c, i) => walk(c, node.depth === 0 ? '' : prefix + (last ? '   ' : '│  '), i === ch.length - 1));
    };
    if (root) walk(root, '', true);
    return out;
  }, [rows]);
  if (rows === null) return <div class="skeleton" style={{ height: 120 }} />;
  if (rows.length <= 1) return <Empty icon="🌱" text="No remixes yet. Forks will grow into a tree right here.">{g.allow_fork && <p class="small muted">This game is open to forks. Be the first branch!</p>}</Empty>;
  return <div class="tree">{ordered.map((r) => (
    <a class={`tree-node ${r.id === g.id ? 'me' : ''}`} key={r.id} href={`/g/${r.slug}`}>
      <span class="branch">{r.prefix}</span>
      {r.cover_url ? <img src={r.cover_url} alt="" /> : <span class="mini" style={{ background: 'var(--panel2)' }} />}
      <b>{r.title}</b><span class="dim small">by @{r.owner_username || 'ai-games.dev'}</span>{r.depth === 0 && <span class="badge yellow">Original</span>}
    </a>))}</div>;
}

/* ---------------- embed page ---------------- */
export function EmbedPage({ slug }) {
  const [g, setG] = useState(null);
  useEffect(() => { sb.from('games').select('*').eq('slug', slug).maybeSingle().then(({ data }) => setG(data)); }, [slug]);
  if (!g) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'grid', gridTemplateRows: '1fr auto', background: '#000' }}>
      {g.kind === 'link' ? <Player g={g} /> : <iframe src={playerUrl(g)} sandbox={SANDBOX} allow="fullscreen; gamepad; autoplay" style={{ width: '100%', height: '100%', border: 0 }} title={g.title}
        onLoad={() => { if (!played.has(g.id)) { played.add(g.id); sb.rpc('record_play', { p_game: g.id }); } }} />}
      <a href={`${location.origin}/g/${g.slug}`} target="_blank" rel="noopener" style={{ padding: '6px 10px', fontSize: 12, background: '#0a0a18', color: '#fff', display: 'flex', gap: 8 }}>
        <img src="/favicon.svg" width="16" height="16" alt="" /> <b>{g.title}</b> <span style={{ marginLeft: 'auto', color: '#29e7ff' }}>Play on ai-games.dev ↗</span></a>
    </div>
  );
}
