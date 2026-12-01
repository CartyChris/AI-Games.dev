import { useEffect, useState } from 'preact/hooks';
import { sb, useApp, title, query, markSeen, refreshUnread, run, must, toast, navigate, slugify, state } from '../lib.js';
import { Avatar, Empty, Tabs, Time, needUser, Modal, CardGrid } from '../components.jsx';
import { ACTIVITY_SELECT, activityText, activityHref, useGames } from './browse.jsx';

export function Community() {
  const app = useApp();
  const [tab, setTab] = useState(query().tab || 'everyone');
  title('Community');
  return (
    <div class="wrap" style={{ marginTop: 28 }}>
      <span class="kicker">What's happening</span>
      <h1>Community</h1>
      <Tabs value={tab} onChange={(t) => { setTab(t); history.replaceState({}, '', '/community?tab=' + t); }}
        tabs={[{ id: 'everyone', label: '🌍 Everyone' }, { id: 'following', label: '👥 Following' }, { id: 'polls', label: '🗳️ Open polls' },
          { id: 'inbox', label: '🔔 Inbox', count: app.unread || null }, { id: 'creators', label: '⭐ Creators' }]} />
      {tab === 'everyone' && <Feed />}
      {tab === 'following' && (app.user ? <Feed following /> : <Empty icon="👥" text="Sign in and follow creators to see their activity."><a class="btn" href="/signin">Sign in</a></Empty>)}
      {tab === 'polls' && <OpenPolls />}
      {tab === 'inbox' && (app.user ? <Inbox /> : <Empty icon="🔔" text="Sign in to see likes, follows, comments and replies on your stuff."><a class="btn" href="/signin">Sign in</a></Empty>)}
      {tab === 'creators' && <Creators />}
    </div>
  );
}

function FeedList({ items }) {
  if (items === null) return <div class="skeleton" style={{ height: 300 }} />;
  if (!items.length) return <Empty icon="📭" text="Nothing here yet." />;
  return (
    <div class="feed panel tight">{items.map((a) => (
      <a key={a.id} class="feed-item" href={activityHref(a)} style={{ color: 'var(--ink)' }}>
        <Avatar p={a.actor} />
        <span><b>@{a.actor?.username}</b> {activityText(a)}{a.meta?.excerpt && <div class="ex">“{a.meta.excerpt}”</div>}{a.meta?.title && a.verb === 'posted' && <div class="ex">{a.meta.title}</div>}</span>
        <span class="t"><Time d={a.created_at} /></span>
      </a>))}</div>
  );
}
function Feed({ following }) {
  const app = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => {
    (async () => {
      let q = sb.from('activity').select(ACTIVITY_SELECT).not('actor_id', 'is', null).neq('verb', 'liked').order('created_at', { ascending: false }).limit(80);
      if (following) {
        const { data } = await sb.from('follows').select('followee_id').eq('follower_id', app.user.id);
        const ids = (data || []).map((x) => x.followee_id);
        if (!ids.length) return setItems([]);
        q = q.in('actor_id', ids);
      }
      const { data } = await q; setItems(data || []);
    })();
  }, [following, app.user?.id]);
  return <FeedList items={items} />;
}
function Inbox() {
  const app = useApp();
  const [items, setItems] = useState(null);
  useEffect(() => {
    sb.from('activity').select(ACTIVITY_SELECT).eq('target_user_id', app.user.id).order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => { setItems(data || []); markSeen(); });
  }, [app.user?.id]);
  return <FeedList items={items} />;
}
function OpenPolls() {
  const [polls, setPolls] = useState(null);
  useEffect(() => {
    sb.from('posts').select('id,title,votes_count,closes_at,created_at,game:games(slug,title),author:profiles!posts_author_id_fkey(username,avatar_url,display_name)')
      .eq('kind', 'poll').or(`closes_at.is.null,closes_at.gt.${new Date().toISOString()}`).order('created_at', { ascending: false }).limit(40)
      .then(({ data }) => setPolls(data || []));
  }, []);
  if (polls === null) return <div class="skeleton" style={{ height: 200 }} />;
  if (!polls.length) return <Empty icon="🗳️" text="No open polls right now. Creators can start one from their game's Community tab." />;
  return <div class="grid">{polls.map((p) => (
    <a key={p.id} class="card" href={`/g/${p.game?.slug}?tab=community`}><div class="body">
      <span class="kind kind-poll" style={{ justifySelf: 'start' }}>poll</span>
      <div class="title">{p.title}</div>
      <div class="tagline">on {p.game?.title}</div>
      <div class="meta"><span class="by"><Avatar p={p.author} size="sm" />@{p.author?.username}</span><span style={{ marginLeft: 'auto' }}>🗳️ {p.votes_count}</span></div>
    </div></a>))}</div>;
}
function Creators() {
  const [list, setList] = useState(null);
  useEffect(() => {
    (async () => {
      const { data } = await sb.from('game_cards').select('owner_id,owner_username,owner_name,owner_avatar,plays,likes_count').not('owner_id', 'is', null).limit(1000);
      const by = {};
      (data || []).forEach((g) => { const b = (by[g.owner_id] = by[g.owner_id] || { username: g.owner_username, display_name: g.owner_name, avatar_url: g.owner_avatar, games: 0, plays: 0, likes: 0 }); b.games++; b.plays += g.plays; b.likes += g.likes_count; });
      setList(Object.values(by).sort((a, b) => b.likes * 5 + b.plays - (a.likes * 5 + a.plays)).slice(0, 48));
    })();
  }, []);
  if (list === null) return <div class="skeleton" style={{ height: 200 }} />;
  if (!list.length) return <Empty icon="⭐" text="The first creators haven't arrived yet. Post a game and you're on the board." />;
  return <div class="grid sm">{list.map((c, i) => (
    <a key={c.username} class="card" href={`/u/${c.username}`}><div class="body" style={{ justifyItems: 'center', textAlign: 'center', padding: 20 }}>
      <Avatar p={c} size="md" /><div class="title">{c.display_name || c.username}</div><div class="dim small">@{c.username}</div>
      <div class="meta" style={{ justifyContent: 'center' }}><span>🎮 {c.games}</span><span>▶ {c.plays}</span><span>♥ {c.likes}</span></div>
      {i < 3 && <span class="badge yellow">#{i + 1}</span>}
    </div></a>))}</div>;
}

/* ---------------- jams ---------------- */
export function Jams() {
  const app = useApp();
  const [jams, setJams] = useState(null);
  const [create, setCreate] = useState(false);
  title('Game jams');
  const load = () => sb.from('jams').select('*, host:profiles!jams_host_id_fkey(username,display_name,avatar_url)').order('starts_at', { ascending: false }).limit(60).then(({ data }) => setJams(data || []));
  useEffect(() => { load(); }, []);
  const now = Date.now();
  const live = (jams || []).filter((j) => new Date(j.starts_at) <= now && new Date(j.ends_at) > now);
  const soon = (jams || []).filter((j) => new Date(j.starts_at) > now);
  const past = (jams || []).filter((j) => new Date(j.ends_at) <= now);
  return (
    <div class="wrap" style={{ marginTop: 28 }}>
      <div class="row between"><div><span class="kicker">Ship something this weekend</span><h1>Game jams</h1></div>
        <button class="btn lime" onClick={() => needUser() && setCreate(true)}>⚡ Host a jam</button></div>
      <p class="muted" style={{ maxWidth: 680 }}>A theme, a deadline and a bunch of people building at once. Anyone can host one. Submit any game you've posted during the jam window, then everybody plays everything.</p>
      {jams === null ? <div class="skeleton" style={{ height: 200 }} /> : !jams.length ? <Empty icon="⚡" text="No jams yet. Host the very first one!" /> : <>
        {live.length > 0 && <section class="section"><h2>🔴 Live now</h2><JamGrid list={live} /></section>}
        {soon.length > 0 && <section class="section"><h2>⏳ Coming up</h2><JamGrid list={soon} /></section>}
        {past.length > 0 && <section class="section"><h2>🏁 Finished</h2><JamGrid list={past} /></section>}
      </>}
      {create && <JamCreate onClose={() => setCreate(false)} onDone={(slug) => navigate('/jams/' + slug)} />}
    </div>
  );
}
function JamGrid({ list }) {
  return <div class="grid">{list.map((j) => (
    <a key={j.id} class="card" href={`/jams/${j.slug}`}>
      <div class="thumb" style={{ aspectRatio: '16/7', background: j.banner_url ? `center/cover url("${j.banner_url.replace(/"/g, '')}")` : 'linear-gradient(120deg,#ff3ea5,#8b5cf6,#29e7ff)' }}>
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', font: '1.4rem var(--display)', textShadow: '0 3px 0 #0008', padding: 12, textAlign: 'center' }}>{j.theme ? `“${j.theme}”` : '⚡'}</div></div>
      <div class="body"><div class="title">{j.title}</div>
        <div class="meta"><span>{new Date(j.starts_at).toLocaleDateString()} → {new Date(j.ends_at).toLocaleDateString()}</span>
          <span class="by" style={{ marginLeft: 'auto' }}><Avatar p={j.host} size="sm" />@{j.host?.username}</span></div></div>
    </a>))}</div>;
}
function JamCreate({ onClose, onDone }) {
  const app = useApp();
  const toLocal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [f, setF] = useState({ title: '', theme: '', description: '', starts_at: toLocal(new Date()), ends_at: toLocal(new Date(Date.now() + 2 * 864e5)) });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  async function save(e) {
    e.preventDefault();
    const slug = slugify(f.title) + '-' + Math.random().toString(36).slice(2, 5);
    const r = await run(async () => must(await sb.from('jams').insert({ slug, title: f.title.trim(), theme: f.theme.trim() || null, description: f.description.trim() || null,
      host_id: app.user.id, starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString() })), 'Jam created! Spread the word.');
    if (r !== undefined) onDone(slug);
  }
  return (
    <Modal onClose={onClose}>
      <h2>⚡ Host a jam</h2>
      <form class="stack" onSubmit={save}>
        <label class="field">Name<input required value={f.title} onInput={(e) => set('title', e.target.value)} maxLength={80} placeholder="Weekend AI Jam #1" /></label>
        <label class="field">Theme<input value={f.theme} onInput={(e) => set('theme', e.target.value)} maxLength={120} placeholder="Everything is a robot" /></label>
        <label class="field">Rules & details<textarea value={f.description} onInput={(e) => set('description', e.target.value)} maxLength={8000} /></label>
        <div class="form-grid"><label class="field">Starts<input type="datetime-local" value={f.starts_at} onInput={(e) => set('starts_at', e.target.value)} /></label>
          <label class="field">Ends<input type="datetime-local" value={f.ends_at} onInput={(e) => set('ends_at', e.target.value)} /></label></div>
        <div class="row"><button class="btn lime">Create jam</button><button type="button" class="btn ghost" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}
export function JamPage({ slug }) {
  const app = useApp();
  const [j, setJ] = useState(null);
  const [games, setGames] = useState({ loading: true, games: [] });
  const [mine, setMine] = useState([]);
  const [pick, setPick] = useState('');
  async function load() {
    const { data } = await sb.from('jams').select('*, host:profiles!jams_host_id_fkey(username,display_name,avatar_url)').eq('slug', slug).maybeSingle();
    setJ(data || false); if (!data) return;
    title(data.title);
    const { data: e } = await sb.from('jam_entries').select('game_id').eq('jam_id', data.id);
    const ids = (e || []).map((x) => x.game_id);
    const { data: g } = ids.length ? await sb.from('game_cards').select('*').in('id', ids).order('likes_count', { ascending: false }) : { data: [] };
    setGames({ loading: false, games: g || [] });
  }
  useEffect(() => { load(); }, [slug]);
  useEffect(() => { if (app.user) sb.from('games').select('id,title').eq('owner_id', app.user.id).eq('status', 'published').then(({ data }) => setMine(data || [])); }, [app.user?.id]);
  if (j === false) return <div class="wrap section"><Empty icon="🕳️" text="Jam not found." /></div>;
  if (!j) return <div class="wrap section"><div class="skeleton" style={{ height: 300 }} /></div>;
  const now = Date.now(), open = new Date(j.starts_at) <= now && new Date(j.ends_at) > now;
  const left = Math.max(0, new Date(j.ends_at) - now);
  async function submit() {
    if (!pick) return;
    const r = await run(async () => must(await sb.from('jam_entries').insert({ jam_id: j.id, game_id: pick })), 'Submitted! Good luck 🍀');
    if (r !== undefined) load();
  }
  return (
    <div class="wrap" style={{ marginTop: 28 }}>
      <div class="panel" style={{ background: 'linear-gradient(120deg,#ff3ea533,#8b5cf633,#29e7ff33)', textAlign: 'center', padding: '40px 20px' }}>
        <span class="kicker">{open ? '🔴 Live jam' : new Date(j.starts_at) > now ? '⏳ Starts soon' : '🏁 Finished'}</span>
        <h1>{j.title}</h1>
        {j.theme && <p style={{ font: '1.4rem var(--display)', color: 'var(--yellow)' }}>Theme: “{j.theme}”</p>}
        <p class="muted">{new Date(j.starts_at).toLocaleString()} → {new Date(j.ends_at).toLocaleString()} · hosted by <a href={`/u/${j.host?.username}`}>@{j.host?.username}</a></p>
        {open && <p class="coin" style={{ color: 'var(--lime)' }}>{Math.floor(left / 3600000)}H {Math.floor((left % 3600000) / 60000)}M LEFT</p>}
      </div>
      {j.description && <div class="prose section"><p>{j.description}</p></div>}
      {open && app.user && <div class="panel row mt">
        <b>Submit a game:</b>
        <select value={pick} onChange={(e) => setPick(e.target.value)} style={{ width: 'auto', flex: 1 }}><option value="">Choose one of your games…</option>{mine.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select>
        <button class="btn lime" onClick={submit} disabled={!pick}>Submit</button><a class="btn ghost" href="/new">＋ Post a new game</a>
      </div>}
      <section class="section"><h2>Entries ({games.games.length})</h2><CardGrid {...games} empty={<Empty icon="🎮" text="No entries yet." />} /></section>
    </div>
  );
}
