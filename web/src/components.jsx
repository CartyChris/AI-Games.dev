import { useEffect, useRef, useState } from 'preact/hooks';
import { sb, useApp, n, ago, hash, toast, run, must, navigate, blip, sfxOn, setSfx, useToasts, CATEGORIES, isHttps, hostOf, state } from './lib.js';

/* ---------- avatars & covers ---------- */
const GRADS = [['#ff3ea5', '#8b5cf6'], ['#29e7ff', '#3b5bff'], ['#b6ff3b', '#00b894'], ['#ffd23f', '#ff6b3d'], ['#8b5cf6', '#29e7ff'], ['#ff6b3d', '#ff3ea5'], ['#00e5a0', '#29e7ff']];
const GLYPHS = ['👾', '🕹️', '🚀', '🐉', '🧩', '⚔️', '🛸', '🎲', '🌌', '🤖', '🔮', '🏎️', '🧪', '🪐', '🦖', '🎯'];
export function Avatar({ p, size = '' }) {
  const name = p?.display_name || p?.username || p?.owner_name || p?.owner_username || '?';
  const url = p?.avatar_url || p?.owner_avatar;
  if (url) return <img class={`avatar ${size}`} src={url} alt="" loading="lazy" referrerpolicy="no-referrer" />;
  const [a, b] = GRADS[hash(name) % GRADS.length];
  return <span class={`avatar ${size}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>{name.slice(0, 1).toUpperCase()}</span>;
}
export function Cover({ g }) {
  const [bad, setBad] = useState(false);
  if (g.cover_url && !bad) return <img src={g.cover_url} alt="" loading="lazy" referrerpolicy="no-referrer" onError={() => setBad(true)} />;
  const h = hash(g.slug || g.title);
  const [a, b] = GRADS[h % GRADS.length];
  const icon = g.category === 'agent' ? '🤖' : g.category === 'tool' ? '🛠️' : g.category === 'experiment' ? '🧪' : GLYPHS[h % GLYPHS.length];
  return (
    <div class="gen-cover" style={{ background: `linear-gradient(${h % 360}deg, ${a}, ${b})` }}>
      <span class="glyph">{icon}</span><span class="word">{g.title}</span>
    </div>
  );
}

/* ---------- cards ---------- */
export function GameCard({ g }) {
  return (
    <a class="card" href={`/g/${g.slug}`} onMouseEnter={() => blip('click')}>
      <div class="thumb">
        <Cover g={g} />
        <div class="badges">
          {g.is_official && <span class="badge yellow">Official</span>}
          {g.forked_from && <span class="badge cyan">Remix</span>}
          {g.allow_fork && <span class="badge">Forkable</span>}
          {g.category && g.category !== 'game' && <span class="badge purple">{g.category}</span>}
        </div>
        <div class="play-hint"><span>{g.kind === 'link' ? 'OPEN ▶' : 'PLAY ▶'}</span></div>
      </div>
      <div class="body">
        <div class="title">{g.title}</div>
        {g.tagline && <div class="tagline">{g.tagline}</div>}
        <div class="meta">
          <span class="by">{g.owner_username ? <><Avatar p={g} size="sm" />@{g.owner_username}</> : <><img class="avatar sm" src="/favicon.svg" alt="" />ai-games.dev</>}</span>
          <span style={{ marginLeft: 'auto' }}>▶ {n(g.plays)}</span><span>♥ {n(g.likes_count)}</span>
          {g.forks_count > 0 && <span>⑂ {n(g.forks_count)}</span>}
        </div>
      </div>
    </a>
  );
}
export function CardGrid({ games, loading, empty, cls = '' }) {
  if (loading) return <div class={`grid ${cls}`}>{Array.from({ length: 8 }, (_, i) => <div key={i} class="skeleton" style={{ height: 250 }} />)}</div>;
  if (!games?.length) return empty || <Empty icon="🕹️" text="Nothing here yet." />;
  return <div class={`grid ${cls}`}>{games.map((g) => <GameCard key={g.id} g={g} />)}</div>;
}
export function Empty({ icon = '👾', text, children }) {
  return <div class="empty"><span class="big">{icon}</span><p>{text}</p>{children}</div>;
}

/* ---------- nav & footer ---------- */
export function Nav({ route }) {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sfx, setS] = useState(sfxOn());
  useEffect(() => setOpen(false), [route]);
  const on = (p) => (route === p || (p !== '/' && route.startsWith(p)) ? 'on' : '');
  return (
    <header class="nav">
      <div class="wrap nav-inner">
        <a class="logo" href="/"><img src="/favicon.svg" alt="" /><span><b>ai-games</b><span class="tld">.dev</span></span></a>
        <nav class={`nav-links ${open ? 'open' : ''}`}>
          <a class={on('/explore')} href="/explore">Explore</a>
          <a class={on('/lab')} href="/lab">The Lab</a>
          <a class={on('/spaces')} href="/spaces">Spaces</a>
          <a class={on('/community')} href="/community">Community</a>
          <a class={on('/jams')} href="/jams">Jams</a>
          <a class={on('/docs')} href="/docs">Make games</a>
        </nav>
        <form class="nav-search" onSubmit={(e) => { e.preventDefault(); navigate('/explore?q=' + encodeURIComponent(q)); }}>
          <input value={q} onInput={(e) => setQ(e.target.value)} placeholder="Search games, tags, creators" aria-label="Search" />
        </form>
        <div class="nav-right">
          <button class="btn ghost icon hide-sm" title={sfx ? 'Sound on' : 'Sound off'} onClick={() => { setSfx(!sfx); setS(!sfx); }}>{sfx ? '🔊' : '🔈'}</button>
          {app.user ? (
            <>
              <a class="btn ghost icon bell" href="/community?tab=inbox" title="Notifications">🔔{app.unread > 0 && <span class="dot">{app.unread > 99 ? '99+' : app.unread}</span>}</a>
              <a class="btn sm hide-sm" href="/new">＋ Upload</a>
              <a href={app.profile ? `/u/${app.profile.username}` : '/studio'} title="My page"><Avatar p={app.profile || {}} size="md" /></a>
            </>
          ) : (
            <a class="btn sm" href="/signin">Sign in</a>
          )}
          <button class="btn ghost icon burger" aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
        </div>
      </div>
    </header>
  );
}
export function Footer() {
  const app = useApp();
  return (
    <footer class="footer">
      <div class="wrap footer-grid">
        <div>
          <a class="logo" href="/"><img src="/favicon.svg" alt="" /><span><b>ai-games</b><span>.dev</span></span></a>
          <p class="muted small mt">An arcade for games made with AI, and for the people who make them. Play anything, remix what's open, and build a page that's all yours.</p>
        </div>
        <div><h4>Play</h4><a href="/explore">All games</a><a href="/explore?sort=new">New</a><a href="/lab">The Lab</a><a href="/random">Random game 🎲</a></div>
        <div><h4>Create</h4><a href="/new">Upload a game</a><a href="/studio">Customize your page</a><a href="/docs">Game SDK</a><a href="/jams">Game jams</a></div>
        <div><h4>Community</h4><a href="/spaces">Spaces</a><a href="/community">Activity</a><a href="/rules">Community rules</a><a href="/about">About</a>{app.profile?.is_admin && <a href="/admin">Moderation</a>}</div>
      </div>
      <div class="wrap mt"><p class="dim tiny">© {new Date().getFullYear()} ai-games.dev · Games are made and owned by their creators. Psst: try ↑↑↓↓←→←→BA.</p></div>
    </footer>
  );
}
export function Toasts() {
  const arr = useToasts();
  return <div class="toasts" aria-live="polite">{arr.map((t) => <div key={t.id} class={`toast ${t.kind}`}>{t.msg}</div>)}</div>;
}

/* ---------- modal ---------- */
export function Modal({ onClose, children, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, []);
  return <div class="modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}><div class={`modal ${wide ? 'wide' : ''}`} role="dialog">{children}</div></div>;
}

export function Tabs({ tabs, value, onChange }) {
  return <div class="tabs" role="tablist">{tabs.map((t) => (
    <button key={t.id} role="tab" class={value === t.id ? 'on' : ''} onClick={() => onChange(t.id)}>{t.label}{t.count != null && <span class="n">{t.count}</span>}</button>
  ))}</div>;
}

/* ---------- auth gate ---------- */
export function needUser() {
  if (state.user) return true;
  toast('Sign in to do that. It takes 10 seconds.', 'err');
  navigate('/signin?next=' + encodeURIComponent(location.pathname));
  return false;
}

/* ---------- reporting ---------- */
export function ReportButton({ type, id, small }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('spam');
  const [details, setDetails] = useState('');
  async function send() {
    if (!needUser()) return;
    const ok = await run(async () => must(await sb.from('reports').insert({ reporter_id: state.user.id, target_type: type, target_id: id, reason, details: details || null })), 'Thanks. A moderator will take a look.');
    if (ok !== undefined) setOpen(false);
  }
  return (
    <>
      <button class={`btn ghost ${small ? 'sm' : 'sm'}`} onClick={() => setOpen(true)} title="Report">⚑{small ? '' : ' Report'}</button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h2>Report this {type}</h2>
          <div class="stack">
            <label class="field">Reason
              <select value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="malware">Malware or harmful code</option><option value="phishing">Phishing or scam</option>
                <option value="nsfw">Sexual or graphic content</option><option value="hate">Hate or extremism</option>
                <option value="harassment">Harassment</option><option value="spam">Spam</option>
                <option value="copyright">Stolen work / copyright</option><option value="other">Something else</option>
              </select>
            </label>
            <label class="field">Details <small>optional</small><textarea value={details} onInput={(e) => setDetails(e.target.value)} maxLength={2000} /></label>
            <div class="row"><button class="btn red" onClick={send}>Send report</button><button class="btn ghost" onClick={() => setOpen(false)}>Cancel</button></div>
          </div>
        </Modal>
      )}
    </>
  );
}

/* ---------- inputs ---------- */
export function TagInput({ value, onChange, max = 10, placeholder = 'Add a tag and press Enter' }) {
  const [t, setT] = useState('');
  const add = () => {
    const v = t.trim().toLowerCase().replace(/[^a-z0-9.+#-]/g, '-').replace(/-+/g, '-').slice(0, 24);
    if (v && !value.includes(v) && value.length < max) onChange([...value, v]);
    setT('');
  };
  return (
    <div class="stack" style={{ gap: 8 }}>
      <div class="tags">{value.map((x) => <button type="button" class="chip" key={x} onClick={() => onChange(value.filter((y) => y !== x))}>#{x} ✕</button>)}</div>
      <input value={t} onInput={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } }} onBlur={add} placeholder={placeholder} />
    </div>
  );
}
export function LinkListEditor({ value, onChange, max = 20, labelPh = 'Label', urlPh = 'https://…', suggestions }) {
  const list = value || [];
  const set = (i, k, v) => onChange(list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <div class="list-editor">
      {list.map((l, i) => (
        <div class="item" key={i}>
          <input value={l.label || l.name || ''} placeholder={labelPh} list={suggestions ? 'tool-sugg' : undefined}
            onInput={(e) => set(i, l.name !== undefined ? 'name' : 'label', e.target.value)} maxLength={60} />
          <input value={l.url || ''} placeholder={urlPh} onInput={(e) => set(i, 'url', e.target.value.trim())} maxLength={500}
            style={l.url && !isHttps(l.url) ? { borderColor: 'var(--red)' } : null} />
          <button type="button" class="btn ghost sm" onClick={() => onChange(list.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      {suggestions && <datalist id="tool-sugg">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
      {list.length < max && <button type="button" class="btn ghost sm" onClick={() => onChange([...list, suggestions ? { name: '', url: '' } : { label: '', url: '' }])}>＋ Add</button>}
    </div>
  );
}
export const cleanLinks = (list, key = 'label') => (list || []).filter((l) => (l[key] || '').trim() || isHttps(l.url))
  .map((l) => ({ [key]: (l[key] || '').trim().slice(0, 60), url: isHttps(l.url) ? l.url.trim() : '' }));

export function LinkList({ links, keyName = 'label', icon = '🔗' }) {
  const list = (links || []).filter((l) => isHttps(l.url) || l[keyName]);
  if (!list.length) return null;
  return <div class="link-list">{list.map((l, i) => isHttps(l.url)
    ? <a key={i} href={l.url} target="_blank" rel="noopener nofollow ugc">{iconFor(l.url, icon)} {l[keyName] || hostOf(l.url)}<span class="u">{hostOf(l.url)}</span></a>
    : <span key={i} class="chip">{icon} {l[keyName]}</span>)}</div>;
}
export function iconFor(url, fallback = '🔗') {
  const h = hostOf(url);
  if (h.includes('github.com')) return '🐙';
  if (h.endsWith('vercel.app')) return '▲';
  if (h.includes('itch.io')) return '🎮';
  if (h.includes('youtube') || h.includes('youtu.be')) return '📺';
  if (h.includes('x.com') || h.includes('twitter')) return '𝕏';
  if (h.includes('discord')) return '💬';
  if (h.includes('huggingface')) return '🤗';
  return fallback;
}

/* ---------- code editor (textarea with tab support) ---------- */
export function CodeArea({ value, onInput, placeholder, rows = 16, label }) {
  const ref = useRef();
  function key(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const t = ref.current, s = t.selectionStart, en = t.selectionEnd;
      t.value = t.value.slice(0, s) + '  ' + t.value.slice(en);
      t.selectionStart = t.selectionEnd = s + 2;
      onInput(t.value);
    }
  }
  return <textarea ref={ref} class="code" rows={rows} spellcheck={false} aria-label={label} value={value} placeholder={placeholder}
    onKeyDown={key} onInput={(e) => onInput(e.target.value)} />;
}

/* ---------- sandboxed preview via the play origin ---------- */
import { PLAY } from './lib.js';
export function SandboxPreview({ html, height = 560, title = 'Preview' }) {
  const ref = useRef();
  const [key, setKey] = useState(0);
  const latest = useRef(html);
  latest.current = html;
  useEffect(() => { const t = setTimeout(() => setKey((k) => k + 1), 450); return () => clearTimeout(t); }, [html]);
  useEffect(() => {
    function onMsg(e) {
      if (e.origin !== PLAY || e.source !== ref.current?.contentWindow) return;
      if (e.data?.type === 'preview-ready') ref.current.contentWindow.postMessage({ type: 'aig-render', html: latest.current }, PLAY);
    }
    addEventListener('message', onMsg);
    return () => removeEventListener('message', onMsg);
  }, []);
  return <iframe key={key} ref={ref} class="preview-frame" style={{ height }} title={title} src={`${PLAY}/preview.html`}
    sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-modals" />;
}

/* ---------- follow button ---------- */
export function FollowButton({ userId }) {
  const app = useApp();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!app.user || app.user.id === userId) return;
    sb.from('follows').select('followee_id').eq('follower_id', app.user.id).eq('followee_id', userId).maybeSingle().then(({ data }) => setOn(!!data));
  }, [app.user?.id, userId]);
  if (app.user?.id === userId) return null;
  async function toggle() {
    if (!needUser()) return;
    if (on) { await run(async () => must(await sb.from('follows').delete().eq('follower_id', app.user.id).eq('followee_id', userId))); setOn(false); }
    else { const r = await run(async () => must(await sb.from('follows').insert({ follower_id: app.user.id, followee_id: userId }))); if (r !== undefined) { setOn(true); blip('like'); } }
  }
  return <button class={`btn ${on ? 'ghost on' : 'cyan'} sm`} onClick={toggle}>{on ? '✓ Following' : '＋ Follow'}</button>;
}

export function CategoryChip({ c }) { return <span class="chip">{CATEGORIES[c] || c}</span>; }
export function Time({ d }) { return <time dateTime={d} title={new Date(d).toLocaleString()}>{ago(d)}</time>; }
