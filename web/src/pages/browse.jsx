import { useEffect, useState } from 'preact/hooks';
import { sb, n, navigate, query, title, blip, CATEGORIES, toast } from '../lib.js';
import { CardGrid, Cover, Avatar, Empty } from '../components.jsx';
import { FALLBACK_GAMES } from '../fallback.js';

const CARD_COLS = 'id,slug,title,tagline,category,kind,cover_url,tags,plays,likes_count,forks_count,comments_count,allow_fork,is_official,featured,forked_from,created_at,owner_username,owner_name,owner_avatar';

export function useGames(build, deps = [], fallback = null) {
  const [state, set] = useState({ loading: true, games: [] });
  useEffect(() => {
    let live = true, done = false;
    set((s) => ({ ...s, loading: true }));
    const useFallback = () => { if (live && !done) { done = true; set({ loading: false, games: fallback ? fallback(FALLBACK_GAMES) : [], offline: true }); } };
    const timer = setTimeout(useFallback, 7000);
    build(sb.from('game_cards').select(CARD_COLS)).then(({ data, error }) => {
      clearTimeout(timer);
      if (!live || done) return;
      if (error) { console.error(error); return useFallback(); }
      done = true;
      set({ loading: false, games: data || [] });
    }, () => { clearTimeout(timer); useFallback(); });
    return () => { live = false; clearTimeout(timer); };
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
  }, [q, cat, sort, tag, forkable], (l) => l.filter((g) => (!cat || g.category === cat) && (!tag || (g.tags || []).includes(tag)) && (!q.trim() || (g.title + ' ' + (g.tagline || '')).toLowerCase().includes(q.trim().toLowerCase()))));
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
  const res = useGames((q) => q.eq('is_official', true).order('featured', { ascending: false }).order('created_at', { ascending: true }).limit(60), [], (l) => l);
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
