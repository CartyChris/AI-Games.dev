import { useEffect, useState } from 'preact/hooks';
import { sb, n, navigate, query, title, blip, CATEGORIES, toast } from '../lib.js';
import { CardGrid, Cover, Avatar, Empty } from '../components.jsx';

const CARD_COLS = 'id,slug,title,tagline,category,kind,cover_url,tags,plays,likes_count,forks_count,comments_count,allow_fork,is_official,featured,forked_from,created_at,owner_username,owner_name,owner_avatar';

export function useGames(build, deps = []) {
  const [state, set] = useState({ loading: true, games: [] });
  useEffect(() => {
    let live = true;
    set((s) => ({ ...s, loading: true }));
    build(sb.from('game_cards').select(CARD_COLS)).then(({ data, error }) => {
      if (!live) return;
      if (error) console.error(error);
      set({ loading: false, games: data || [] });
    });
    return () => { live = false; };
  }, deps);
  return state;
}

const VERBS = {
  published: (a) => <>launched <b>{a.game?.title}</b></>, forked: (a) => <>remixed <b>{a.game?.title}</b></>,
  updated: (a) => <>shipped an update to <b>{a.game?.title}</b></>, liked: (a) => <>loved <b>{a.game?.title}</b></>,
  posted: (a) => <>posted {a.meta?.kind === 'poll' ? 'a poll' : 'a ' + (a.meta?.kind || 'post')} on <b>{a.game?.title}</b></>,
  commented: (a) => <>commented on <b>{a.game?.title}</b></>, followed: (a) => <>followed <b>@{a.target?.username}</b></>,
  signed_guestbook: (a) => <>signed <b>@{a.target?.username}</b>'s guestbook</>, replied: (a) => <>replied on <b>{a.game?.title}</b></>,
};
export const ACTIVITY_SELECT = 'id,verb,meta,created_at,post_id,actor:profiles!activity_actor_id_fkey(username,display_name,avatar_url),target:profiles!activity_target_user_id_fkey(username),game:games(slug,title)';
export function activityText(a) { return (VERBS[a.verb] || (() => a.verb))(a); }
export function activityHref(a) { return a.game?.slug ? `/g/${a.game.slug}${a.post_id ? '?tab=community' : ''}` : a.target?.username ? `/u/${a.target.username}` : '/community'; }

export function Home() {
  title('');
  const featured = useGames((q) => q.eq('featured', true).order('created_at', { ascending: false }).limit(8));
  const hot = useGames((q) => q.eq('category', 'game').order('hot', { ascending: false }).limit(8));
  const fresh = useGames((q) => q.order('created_at', { ascending: false }).limit(8));
  const remixes = useGames((q) => q.not('forked_from', 'is', null).order('created_at', { ascending: false }).limit(4));
  const [stats, setStats] = useState(null);
  const [feed, setFeed] = useState([]);
  const [slide, setSlide] = useState(0);
  useEffect(() => {
    sb.rpc('site_stats').then(({ data }) => setStats(data?.[0] || null));
    sb.from('activity').select(ACTIVITY_SELECT).not('actor_id', 'is', null).order('created_at', { ascending: false }).limit(20).then(({ data }) => setFeed(data || []));
  }, []);
  const show = featured.games.filter((g) => g.category === 'game').concat(featured.games.filter((g) => g.category !== 'game'));
  useEffect(() => { const t = setInterval(() => setSlide((s) => s + 1), 4200); return () => clearInterval(t); }, []);
  const cur = show.length ? show[slide % show.length] : null;

  return (
    <div>
      <section class="hero wrap">
        <div class="hero-grid">
          <div>
            <span class="kicker">★ The arcade for AI-made games ★</span>
            <h1><span class="l1">Play it.</span><span class="l2">Remix it. Ship it.</span></h1>
            <p class="lead">Post your browser games in seconds, play everyone else's, fork the ones that are open, and build a page that's 100% you, right down to your own HTML.</p>
            <div class="row" style={{ marginTop: 22 }}>
              <a class="btn lg" href="/explore">▶ Start playing</a>
              <a class="btn lg cyan" href="/new">＋ Post your game</a>
              <a class="btn lg ghost" href="/random" onClick={() => blip('coin')}><span class="coin">INSERT COIN</span></a>
            </div>
            {stats && <div class="stats">
              <div><b>{n(stats.games)}</b><span>games & builds</span></div>
              <div><b>{n(stats.creators)}</b><span>creators</span></div>
              <div><b>{n(stats.plays)}</b><span>plays</span></div>
              <div><b>{n(stats.forks)}</b><span>remixes</span></div>
            </div>}
          </div>
          <div class="cabinet float">
            <div class="marq">{cur ? '★ NOW SHOWING ★' : 'LOADING…'}</div>
            <a class="screen" href={cur ? `/g/${cur.slug}` : '/explore'} style={{ display: 'block' }}>{cur && <Cover g={cur} />}</a>
            <div class="controls">
              <span class="joy" /><b style={{ fontFamily: 'var(--display)', fontSize: '.95rem', textAlign: 'center' }}>{cur?.title || ''}</b>
              <span class="abtn"><i /><i /><i /></span>
            </div>
          </div>
        </div>
      </section>

      {feed.length > 0 && (
        <div class="marquee"><div class="marquee-track">
          {[...feed, ...feed].map((a, i) => (
            <a class="marquee-item" key={i} href={activityHref(a)}><Avatar p={a.actor} size="sm" /><b>@{a.actor?.username}</b> {activityText(a)}</a>
          ))}
        </div></div>
      )}

      <div class="wrap">
        <section class="section">
          <div class="section-head"><div><span class="kicker">Hand-picked</span><h2>Featured</h2></div><a href="/explore?featured=1">See all →</a></div>
          <CardGrid {...featured} />
        </section>
        <section class="section">
          <div class="section-head"><div><span class="kicker">🔥 Heating up</span><h2>Trending games</h2></div><a href="/explore?sort=hot">More →</a></div>
          <CardGrid {...hot} empty={<Empty icon="🔥" text="No community games yet. Yours could be first.">
            <a class="btn" href="/new">Post a game</a></Empty>} />
        </section>
        <section class="section">
          <span class="kicker">Why it's fun here</span>
          <h2>More than a game shelf</h2>
          <div class="features mt">
            {[
              ['🚀', 'Post in seconds', 'Drop an HTML file, a zip, a folder or a GitHub repo. It plays instantly in a safe sandbox.', '--pink'],
              ['⑂', 'Fork & remix', 'Creators choose if their game is open. Forks keep credit and grow a living remix tree.', '--cyan'],
              ['🎨', 'Your page, your rules', 'Pick a theme and layout, or go full MySpace with your own HTML, CSS and JS.', '--lime'],
              ['🗳️', 'Polls & roadmaps', 'Players vote on what comes next. Creators move ideas from planned to shipped.', '--yellow'],
              ['🏆', 'Leaderboards', 'One line of code (AIGames.submitScore) gives your game a global high-score table.', '--purple'],
              ['⚡', 'Game jams', 'Host a jam with a theme and a deadline. Everyone ships, everyone plays.', '--orange'],
              ['🐙', 'Show your stack', 'Link your GitHub, the repo, and every tool and model you used to make it.', '--cyan'],
              ['🧩', 'Embed anywhere', 'Every game gets an embed code for your blog, portfolio or Discord.', '--pink'],
            ].map(([i, h, p, c]) => <div class="feature" key={h} style={{ '--c': `var(${c})` }}><span class="ico">{i}</span><h3>{h}</h3><p>{p}</p></div>)}
          </div>
        </section>
        {remixes.games.length > 0 && <section class="section">
          <div class="section-head"><div><span class="kicker">⑂ Fresh forks</span><h2>Latest remixes</h2></div></div>
          <CardGrid {...remixes} />
        </section>}
        <section class="section">
          <div class="section-head"><div><span class="kicker">Just landed</span><h2>New on the shelf</h2></div><a href="/explore?sort=new">More →</a></div>
          <CardGrid {...fresh} />
        </section>
        <section class="section panel" style={{ textAlign: 'center', padding: '40px 20px', background: 'linear-gradient(120deg,#ff3ea522,#8b5cf622,#29e7ff22)' }}>
          <span class="kicker">Player 2 has entered the game</span>
          <h2>Made something with AI? Put it in the arcade.</h2>
          <p class="muted">Free to post. You keep ownership, and you decide who can fork it.</p>
          <div class="row" style={{ justifyContent: 'center' }}><a class="btn lg lime" href="/new">＋ Upload a game</a><a class="btn lg ghost" href="/studio">🎨 Make my page</a></div>
        </section>
      </div>
    </div>
  );
}

const SORTS = { hot: ['hot', false, '🔥 Trending'], new: ['created_at', false, '✨ Newest'], plays: ['plays', false, '▶ Most played'], likes: ['likes_count', false, '♥ Most loved'], forks: ['forks_count', false, '⑂ Most remixed'] };
export function Explore({ route }) {
  const q0 = query();
  const [q, setQ] = useState(q0.q || '');
  const [cat, setCat] = useState(q0.cat || '');
  const [sort, setSort] = useState(q0.sort || 'hot');
  const [tag, setTag] = useState(q0.tag || '');
  const [forkable, setForkable] = useState(q0.forkable === '1');
  useEffect(() => { const p = query(); setQ(p.q || ''); setTag(p.tag || ''); setCat(p.cat || ''); if (p.sort) setSort(p.sort); }, [route]);
  title('Explore');
  const res = useGames((b) => {
    let x = b;
    if (q.trim()) { const t = q.trim().replace(/[%,()]/g, ' '); x = x.or(`title.ilike.%${t}%,tagline.ilike.%${t}%,owner_username.ilike.%${t}%`); }
    if (cat) x = x.eq('category', cat);
    if (tag) x = x.contains('tags', [tag]);
    if (forkable) x = x.eq('allow_fork', true);
    if (q0.featured) x = x.eq('featured', true);
    const [col, asc] = SORTS[sort] || SORTS.hot;
    return x.order(col, { ascending: asc }).limit(60);
  }, [q, cat, sort, tag, forkable]);
  return (
    <div class="wrap">
      <div class="section-head" style={{ marginTop: 32 }}>
        <div><span class="kicker">The whole arcade</span><h1>Explore</h1></div>
        <a class="btn ghost" href="/random">🎲 Surprise me</a>
      </div>
      <div class="panel tight stack" style={{ marginBottom: 20 }}>
        <input value={q} onInput={(e) => setQ(e.target.value)} placeholder="Search by title, tagline or @creator" />
        <div class="row">
          <button class={`chip ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>All</button>
          {Object.entries(CATEGORIES).map(([k, v]) => <button key={k} class={`chip ${cat === k ? 'on' : ''}`} onClick={() => setCat(k)}>{v}</button>)}
          <span style={{ flex: 1 }} />
          <label class="row small" style={{ gap: 6 }}><input type="checkbox" checked={forkable} onChange={(e) => setForkable(e.target.checked)} /> Open to forks</label>
          <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ width: 'auto' }}>
            {Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v[2]}</option>)}
          </select>
        </div>
        {tag && <div class="row"><span class="muted small">Tag:</span><button class="chip on" onClick={() => { setTag(''); navigate('/explore'); }}>#{tag} ✕</button></div>}
      </div>
      <CardGrid {...res} empty={<Empty icon="🔍" text="No matches. Try another search, or post the game you wish existed." />} />
    </div>
  );
}

export function Lab() {
  title('The Lab');
  const res = useGames((q) => q.eq('is_official', true).order('featured', { ascending: false }).order('created_at', { ascending: true }).limit(60));
  const groups = [['game', '🎮 Games'], ['agent', '🤖 AI agents & harnesses'], ['tool', '🛠️ Tools, studios & frameworks'], ['experiment', '🧪 Experiments']];
  return (
    <div class="wrap">
      <section class="hero" style={{ paddingBottom: 10 }}>
        <span class="kicker">Built by the creator of ai-games.dev</span>
        <h1><span class="l1">The Lab</span></h1>
        <p class="lead">Games, AI agents, harnesses, studios and experiments from Chris, the maker of this arcade. Play them, try them, and follow along as they evolve.</p>
      </section>
      {res.loading ? <CardGrid loading /> : groups.map(([k, label]) => {
        const list = res.games.filter((g) => g.category === k);
        if (!list.length) return null;
        return <section class="section" key={k}><h2>{label}</h2><CardGrid games={list} /></section>;
      })}
    </div>
  );
}

export function RandomGame() {
  useEffect(() => {
    (async () => {
      const { count } = await sb.from('game_cards').select('id', { count: 'exact', head: true }).neq('kind', 'link');
      if (!count) { toast('No games yet. Be the first!'); return navigate('/new', { replace: true }); }
      const at = Math.floor(Math.random() * count);
      const { data } = await sb.from('game_cards').select('slug').neq('kind', 'link').order('id').range(at, at);
      const pick = data?.[0]?.slug;
      navigate(pick ? `/g/${pick}?play=1` : '/explore', { replace: true });
    })();
  }, []);
  return <div class="wrap center" style={{ padding: 80 }}><p class="coin" style={{ color: 'var(--yellow)' }}>🎲 ROLLING…</p></div>;
}
