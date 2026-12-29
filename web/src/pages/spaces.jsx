// Spaces: MySpace-style pages. No-code embed blocks, extra pages, and full custom HTML (sandboxed on the play origin).
import { useEffect, useRef, useState } from 'preact/hooks';
import { sb, useApp, n, title, toast, run, must, PLAY, PAGE_SANDBOX } from '../lib.js';
import { Avatar, Empty, FollowButton, ReportButton, Time } from '../components.jsx';
import { ThemePicker } from './themes.jsx';
import { CustomCode } from './editor.jsx';
import { blocksHtml, embedFor, repoOf, BLOCK_TYPES } from '../compose.js';

export const MAX_BLOCKS = 40;
export const MAX_PAGES = 12;

/* ---------- rendering ---------- */
// blocksHtml escapes every value and only frames a short allow-list of players, so this markup carries no user script.
export function SpaceBlocks({ blocks, empty }) {
  const html = blocksHtml(blocks || [], location.origin);
  if (!html) return empty || null;
  return <div class="space-blocks" dangerouslySetInnerHTML={{ __html: html }} />;
}

export function CustomFrame({ src, label }) {
  const ref = useRef();
  const [h, setH] = useState(900);
  useEffect(() => {
    const onMsg = (e) => { if (e.origin === PLAY && e.source === ref.current?.contentWindow && e.data?.type === 'height') setH(Math.min(Math.max(e.data.h, 300), 12000)); };
    addEventListener('message', onMsg); return () => removeEventListener('message', onMsg);
  }, []);
  return <iframe ref={ref} class="custom-frame" style={{ height: h }} src={src} sandbox={PAGE_SANDBOX} title={label} />;
}

export function PageTabs({ username, pages, current }) {
  if (!pages?.length) return null;
  return (
    <nav class="space-tabs" aria-label="Pages">
      <a class={!current ? 'on' : ''} href={`/u/${username}`}>🏠 Home</a>
      {pages.map((x) => <a key={x.slug} class={current === x.slug ? 'on' : ''} href={`/u/${username}/${x.slug}`}>{x.title}</a>)}
    </nav>
  );
}

export const usePages = (ownerId) => {
  const [pages, setPages] = useState([]);
  useEffect(() => {
    if (!ownerId) return;
    sb.from('space_pages').select('slug,title').eq('owner_id', ownerId).eq('is_public', true).order('position').order('created_at').limit(MAX_PAGES)
      .then(({ data }) => setPages(data || []));
  }, [ownerId]);
  return pages;
};

/* ---------- /u/:name/:page ---------- */
export function SpacePage({ username, slug }) {
  const app = useApp();
  const [p, setP] = useState(null);
  const [page, setPage] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    setP(null); setPage(null); setMissing(false);
    (async () => {
      const { data: prof } = await sb.from('profiles').select('id,username,display_name,avatar_url,banner_url,theme,layout,accent,is_banned').eq('username', username).maybeSingle();
      if (!prof || prof.is_banned) return setMissing(true);
      const { data: pg } = await sb.from('space_pages').select('*').eq('owner_id', prof.id).eq('slug', slug).maybeSingle();
      if (!pg) return setMissing(true);
      setP(prof); setPage(pg); title(`${pg.title} · ${prof.display_name || prof.username}`);
    })();
  }, [username, slug]);
  const pages = usePages(p?.id);
  if (missing) return <div class="wrap section"><Empty icon="🛰️" text={`@${username} has no page called “${slug}”.`}><a class="btn" href={`/u/${username}`}>Go to their Space</a></Empty></div>;
  if (!p) return <div class="wrap section"><div class="skeleton" style={{ height: 520 }} /></div>;
  const mine = app.user?.id === p.id;
  const header = (
    <div class="panel tight row between mb">
      <div class="row"><a href={`/u/${p.username}`}><Avatar p={p} size="md" /></a><div><b>{page.title}</b><div class="dim small">by <a href={`/u/${p.username}`}>@{p.username}</a>{!page.is_public && ' · only you can see this'}</div></div></div>
      <div class="row">{mine ? <a class="btn sm yellow" href={`/studio#pages`}>✎ Edit this page</a> : <><FollowButton userId={p.id} /><ReportButton type="profile" id={p.id} small /></>}</div>
    </div>
  );
  if (page.mode === 'custom' && page.custom_html) {
    return (
      <div class="wrap" style={{ marginTop: 20 }}>
        {header}<PageTabs username={p.username} pages={pages} current={slug} />
        {page.is_public ? <CustomFrame src={`${PLAY}/s/${p.username}/${page.slug}`} label={page.title} />
          : <div class="panel"><p class="small" style={{ margin: 0 }}>This page is private, so its custom code only shows in the preview in your studio. Make it public to see it live here.</p></div>}
      </div>
    );
  }
  const theme = page.theme || p.theme || 'neon';
  return (
    <div class="wrap" style={{ marginTop: 20 }}>
      {header}<PageTabs username={p.username} pages={pages} current={slug} />
      <div class={`pf theme-${theme} layout-${page.layout || p.layout || 'classic'}`}>
        <div class="pf-body" style={{ gridTemplateColumns: '1fr' }}>
          <div class="box"><h3>{page.title}</h3>
            <SpaceBlocks blocks={page.blocks} empty={<p class="small" style={{ margin: 0, opacity: .7 }}>{mine ? 'Nothing here yet. Add music, videos, games and links in your studio.' : 'Nothing here yet.'}</p>} /></div>
        </div>
      </div>
    </div>
  );
}

/* ---------- /spaces ---------- */
const SPACE_COLS = 'id,username,display_name,avatar_url,banner_url,mood,theme,custom_enabled,block_count,page_count,followers,updated_at';
export function Spaces() {
  const app = useApp();
  const [tab, setTab] = useState('fresh');
  const [list, setList] = useState(null);
  const [offline, setOffline] = useState(false);
  title('Spaces');
  useEffect(() => {
    setList(null);
    let q = sb.from('space_cards').select(SPACE_COLS);
    if (tab === 'popular') q = q.order('followers', { ascending: false });
    if (tab === 'custom') q = q.eq('custom_enabled', true);
    if (tab === 'embeds') q = q.gt('block_count', 0);
    q = q.order('updated_at', { ascending: false }).limit(60);
    const t = setTimeout(() => { setOffline(true); setList((l) => l || []); }, 7000);
    q.then(({ data, error }) => { clearTimeout(t); if (error) setOffline(true); setList(data || []); });
    return () => clearTimeout(t);
  }, [tab]);
  return (
    <div class="wrap section">
      <div class="spaces-hero">
        <span class="kicker">★ Spaces ★</span>
        <h1>Your corner of the internet.</h1>
        <p class="lead">A page that's all yours, like the MySpace days. Drop in your music, videos, games, best repos, sites and blogs by pasting links. Or open the HTML and write every pixel yourself.</p>
        <div class="row" style={{ justifyContent: 'center' }}>
          <a class="btn lg yellow" href={app.user ? '/studio#space' : '/signin?next=/studio'}>✦ Build my Space</a>
          {app.profile && <a class="btn lg ghost" href={`/u/${app.profile.username}`}>View mine</a>}
        </div>
        <div class="pill-row mt">{['🎵 Spotify & SoundCloud', '🎬 YouTube, Vimeo & Twitch', '🕹️ Playable games', '🐙 GitHub repos', '🌐 Sites & blogs', '</> Full HTML, CSS & JS', '📄 Up to 12 extra pages'].map((x) => <span key={x} class="chip">{x}</span>)}</div>
      </div>
      <div class="tabs">{[['fresh', '✨ Fresh'], ['popular', '🔥 Popular'], ['embeds', '🎛️ Embeds'], ['custom', '</> Custom code']].map(([k, l]) => <button key={k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      {list === null ? <div class="space-grid">{Array.from({ length: 6 }).map((_, i) => <div key={i} class="skeleton" style={{ height: 210 }} />)}</div>
        : list.length === 0 ? <Empty icon="🪐" text={offline ? 'Spaces are taking a moment to load. Try again in a bit.' : 'No Spaces here yet. Yours could be the first one people see.'}>
          <a class="btn yellow" href={app.user ? '/studio#space' : '/signin?next=/studio'}>Build my Space</a></Empty>
        : <div class="space-grid">{list.map((s) => <SpaceCard key={s.id} s={s} />)}</div>}
    </div>
  );
}

function SpaceCard({ s }) {
  return (
    <a class={`space-card pf theme-${s.theme || 'neon'}`} href={`/u/${s.username}`}>
      <div class="sc-banner" style={s.banner_url ? { backgroundImage: `url("${s.banner_url.replace(/"/g, '')}")` } : null} />
      <div class="sc-body">
        <Avatar p={s} size="md" />
        <div style={{ minWidth: 0 }}>
          <b>{s.display_name || s.username}</b>
          <div class="small dim">@{s.username}</div>
          {s.mood && <div class="small sc-mood">{s.mood}</div>}
        </div>
      </div>
      <div class="sc-meta small">
        {s.custom_enabled && <span class="chip">{'</>'} custom</span>}
        {s.block_count > 0 && <span class="chip">🎛️ {s.block_count}</span>}
        {s.page_count > 0 && <span class="chip">📄 {s.page_count + 1} pages</span>}
        <span class="dim">{n(s.followers)} followers · <Time d={s.updated_at} /></span>
      </div>
    </a>
  );
}

/* ---------- block editor ---------- */
export function guessBlock(raw) {
  const url = String(raw || '').trim();
  if (!/^https:\/\//i.test(url)) return null;
  const e = embedFor(url);
  if (e) return { type: e.kind === 'code' ? 'code' : e.kind, url };
  if (repoOf(url)) return { type: 'repo', url };
  const g = url.match(/^https:\/\/(?:www\.)?ai-games\.dev\/g\/([a-z0-9-]+)/i);
  if (g) return { type: 'game', slug: g[1].toLowerCase() };
  if (/\.(png|jpe?g|gif|webp|avif|svg)(\?.*)?$/i.test(url)) return { type: 'image', url };
  if (/\/(blog|posts?|articles?)\/|medium\.com|substack\.com|dev\.to|hashnode|mirror\.xyz/i.test(url)) return { type: 'blog', url };
  return { type: 'site', url };
}
const NEEDS = { music: 'url', video: 'url', code: 'url', repo: 'url', site: 'url', blog: 'url', image: 'url', game: 'slug', text: 'text', heading: 'title' };

export function BlocksEditor({ value, onChange }) {
  const blocks = Array.isArray(value) ? value : [];
  const [paste, setPaste] = useState('');
  const upd = (i, patch) => onChange(blocks.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= blocks.length) return; const c = blocks.slice(); [c[i], c[j]] = [c[j], c[i]]; onChange(c); };
  const del = (i) => onChange(blocks.filter((_, j) => j !== i));
  const add = (b) => { if (blocks.length >= MAX_BLOCKS) return toast(`A page holds up to ${MAX_BLOCKS} blocks.`, 'err'); onChange([...blocks, b]); };
  function addPaste(e) {
    e?.preventDefault?.();
    const b = guessBlock(paste);
    if (!b) return toast('Paste a link that starts with https://', 'err');
    add(b); setPaste('');
  }
  return (
    <div class="stack">
      <div class="row" style={{ flexWrap: 'nowrap' }}>
        <input value={paste} onInput={(e) => setPaste(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addPaste(e)}
          placeholder="Paste any link: YouTube, Spotify, SoundCloud, GitHub, your blog, an ai-games.dev game…" style={{ flex: 1 }} aria-label="Paste a link to add a block" />
        <button type="button" class="btn cyan" onClick={addPaste}>＋ Add</button>
      </div>
      <div class="tags">
        {[['heading', '🔤 Heading'], ['text', '✍️ Text'], ['game', '🕹️ Game'], ['music', '🎵 Music'], ['video', '🎬 Video'], ['repo', '🐙 Repo'], ['site', '🌐 Site'], ['blog', '📝 Blog'], ['image', '🖼️ Image'], ['code', '✏️ CodePen']]
          .map(([t, l]) => <button type="button" key={t} class="chip" onClick={() => add({ type: t })}>{l}</button>)}
      </div>
      {blocks.length === 0 && <p class="small dim" style={{ margin: 0 }}>No blocks yet. Paste a link above, or pick a block type.</p>}
      {blocks.map((b, i) => (
        <div class="block-row" key={i}>
          <div class="row between" style={{ gap: 6 }}>
            <select value={b.type} onChange={(e) => upd(i, { type: e.target.value })} aria-label="Block type">
              {Object.entries(BLOCK_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <div class="row" style={{ gap: 4 }}>
              <label class="small row" style={{ gap: 4 }}><input type="checkbox" checked={!!b.wide} onChange={(e) => upd(i, { wide: e.target.checked })} />wide</label>
              <button type="button" class="btn ghost sm" onClick={() => move(i, -1)} aria-label="Move up">↑</button>
              <button type="button" class="btn ghost sm" onClick={() => move(i, 1)} aria-label="Move down">↓</button>
              <button type="button" class="btn ghost sm" onClick={() => del(i)} aria-label="Remove block">✕</button>
            </div>
          </div>
          {NEEDS[b.type] === 'url' && <input value={b.url || ''} onInput={(e) => upd(i, { url: e.target.value.trim() })} placeholder="https://…" maxLength={500} />}
          {NEEDS[b.type] === 'slug' && <input value={b.slug || ''} onInput={(e) => upd(i, { slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} placeholder="game slug, e.g. shardfall" maxLength={60} />}
          {b.type !== 'text' && <input value={b.title || ''} onInput={(e) => upd(i, { title: e.target.value })} placeholder={b.type === 'heading' ? 'Heading text' : 'Title (optional)'} maxLength={120} />}
          {['text', 'site', 'blog', 'repo', 'image'].includes(b.type) && <textarea value={b.text || ''} onInput={(e) => upd(i, { text: e.target.value })} rows={b.type === 'text' ? 4 : 2}
            placeholder={b.type === 'text' ? 'Write anything…' : b.type === 'image' ? 'Describe the image (for screen readers)' : 'A line about it (optional)'} maxLength={b.type === 'text' ? 4000 : 300} />}
          {['music', 'video', 'code'].includes(b.type) && b.url && !embedFor(b.url) && <p class="tiny warn" style={{ margin: 0 }}>We can't play that link here, so it will show as a link card.</p>}
        </div>
      ))}
      <p class="tiny dim" style={{ margin: 0 }}>{blocks.length}/{MAX_BLOCKS} blocks. Players come from YouTube, Vimeo, Twitch, Spotify, SoundCloud and CodePen; everything else shows as a link card.</p>
    </div>
  );
}

export const cleanBlocks = (blocks) => (blocks || []).filter((b) => b && b.type && (b.url || b.slug || b.text || b.title))
  .map((b) => Object.fromEntries(Object.entries(b).filter(([k, v]) => ['type', 'url', 'slug', 'title', 'text', 'wide'].includes(k) && v !== '' && v != null)));

/* ---------- extra pages manager (studio) ---------- */
const PAGE_STARTER_HTML = `<div class="wrap">
  <h1>{{page_title}}</h1>
  {{pages}}
  <p>Made by <a href="{{profile_url}}" target="_top">{{display_name}}</a></p>
  {{blocks}}
</div>`;
const PAGE_STARTER_CSS = `body { margin: 0; background: #0b0820; color: #f4f0ff; font-family: system-ui, sans-serif; }
.wrap { max-width: 960px; margin: 0 auto; padding: 24px; }
h1 { font-size: 3rem; background: linear-gradient(90deg, #ff3ea5, #2de2e6); -webkit-background-clip: text; color: transparent; }
a { color: #2de2e6; }`;
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'page';

export function PagesManager() {
  const app = useApp();
  const [pages, setPages] = useState(null);
  const [edit, setEdit] = useState(null);
  const [games, setGames] = useState([]);
  const [saving, setSaving] = useState(false);
  const uid = app.user?.id;
  const load = () => sb.from('space_pages').select('*').eq('owner_id', uid).order('position').order('created_at').then(({ data }) => setPages(data || []));
  useEffect(() => {
    if (!uid) return; load();
    sb.from('games').select('slug,title,tagline,cover_url').eq('owner_id', uid).eq('status', 'published').limit(12).then(({ data }) => setGames(data || []));
  }, [uid]);
  if (!uid || pages === null) return null;
  async function create() {
    if (pages.length >= MAX_PAGES) return toast(`Up to ${MAX_PAGES} extra pages.`, 'err');
    const name = `Page ${pages.length + 1}`;
    let slug = slugify(name); const taken = new Set(pages.map((x) => x.slug)); let k = 2; while (taken.has(slug)) slug = `${slugify(name)}-${k++}`;
    const r = await run(async () => must(await sb.from('space_pages').insert({ owner_id: uid, slug, title: name, position: pages.length, blocks: [] }).select('*').single()));
    if (r) { await load(); setEdit({ ...r }); }
  }
  async function save() {
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(edit.slug)) return toast('The page address can use lowercase letters, numbers and dashes.', 'err');
    if (!edit.title.trim()) return toast('Give the page a name.', 'err');
    setSaving(true);
    const patch = { title: edit.title.trim().slice(0, 60), slug: edit.slug, mode: edit.mode, theme: edit.theme || null, is_public: edit.is_public,
      blocks: cleanBlocks(edit.blocks), custom_html: edit.custom_html || null, custom_css: edit.custom_css || null, custom_js: edit.custom_js || null };
    const r = await run(async () => must(await sb.from('space_pages').update(patch).eq('id', edit.id)), 'Page saved!');
    setSaving(false);
    if (r !== undefined) { load(); setEdit(null); }
  }
  async function remove(pg) {
    if (!confirm(`Delete the page “${pg.title}”? This can't be undone.`)) return;
    const r = await run(async () => must(await sb.from('space_pages').delete().eq('id', pg.id)), 'Page deleted.');
    if (r !== undefined) { if (edit?.id === pg.id) setEdit(null); load(); }
  }
  async function reorder(i, d) {
    const j = i + d; if (j < 0 || j >= pages.length) return;
    const a = pages[i], b = pages[j];
    await run(async () => { must(await sb.from('space_pages').update({ position: j }).eq('id', a.id)); must(await sb.from('space_pages').update({ position: i }).eq('id', b.id)); });
    load();
  }
  const set = (k, v) => setEdit((x) => ({ ...x, [k]: v }));
  const profile = { ...app.profile, __games: games };
  return (
    <section class="panel stack mt" id="pages">
      <div class="row between"><h2 style={{ margin: 0 }}>📄 More pages</h2>
        {!edit && <button type="button" class="btn cyan sm" onClick={create} disabled={pages.length >= MAX_PAGES}>＋ New page</button>}</div>
      <p class="muted small" style={{ margin: 0 }}>Give your Space extra pages, like a music room, a devlog, or a wall of your favorite repos. Each one gets its own link and can use blocks or your own code. ({pages.length}/{MAX_PAGES})</p>
      {!edit && pages.map((pg, i) => (
        <div class="block-row row between" key={pg.id}>
          <div><b>{pg.title}</b> <span class="dim small">/u/{app.profile.username}/{pg.slug} · {pg.mode === 'custom' ? 'custom code' : `${(pg.blocks || []).length} blocks`}{!pg.is_public && ' · private'}</span></div>
          <div class="row" style={{ gap: 4 }}>
            <button type="button" class="btn ghost sm" onClick={() => reorder(i, -1)} aria-label="Move up">↑</button>
            <button type="button" class="btn ghost sm" onClick={() => reorder(i, 1)} aria-label="Move down">↓</button>
            <a class="btn ghost sm" href={`/u/${app.profile.username}/${pg.slug}`}>View</a>
            <button type="button" class="btn sm" onClick={() => setEdit({ ...pg, blocks: pg.blocks || [] })}>Edit</button>
            <button type="button" class="btn ghost sm" onClick={() => remove(pg)} aria-label={`Delete ${pg.title}`}>✕</button>
          </div>
        </div>
      ))}
      {edit && <div class="stack">
        <div class="form-grid">
          <label class="field">Page name<input value={edit.title} onInput={(e) => set('title', e.target.value)} maxLength={60} /></label>
          <label class="field">Address <small>ai-games.dev/u/{app.profile.username}/{edit.slug}</small><input value={edit.slug} onInput={(e) => set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} maxLength={40} /></label>
        </div>
        <div class="row">
          <label class="row" style={{ gap: 6 }}><input type="radio" name="pmode" checked={edit.mode === 'blocks'} onChange={() => set('mode', 'blocks')} />Blocks, no code</label>
          <label class="row" style={{ gap: 6 }}><input type="radio" name="pmode" checked={edit.mode === 'custom'} onChange={() => setEdit((x) => ({ ...x, mode: 'custom', custom_html: x.custom_html || PAGE_STARTER_HTML, custom_css: x.custom_css || PAGE_STARTER_CSS }))} />My own HTML, CSS & JS</label>
          <label class="row" style={{ gap: 6 }}><input type="checkbox" checked={edit.is_public} onChange={(e) => set('is_public', e.target.checked)} />Public</label>
        </div>
        <b>Blocks</b>
        <BlocksEditor value={edit.blocks} onChange={(v) => set('blocks', v)} />
        {edit.mode === 'custom' ? <>
          <p class="muted small" style={{ margin: 0 }}>Your blocks show wherever you put <code>{'{{blocks}}'}</code>. The code runs in a sandbox on a separate domain.</p>
          <CustomCode kind="space" g={edit} set={set} profile={profile} />
        </> : <>
          <b>Theme</b><ThemePicker value={edit.theme || app.profile.theme} onChange={(v) => set('theme', v)} />
          <b class="small">Preview</b><div class={`pf theme-${edit.theme || app.profile.theme}`}><div class="pf-body" style={{ gridTemplateColumns: '1fr' }}><div class="box"><h3>{edit.title}</h3><SpaceBlocks blocks={cleanBlocks(edit.blocks)} empty={<p class="small dim" style={{ margin: 0 }}>Add a block to see it here.</p>} /></div></div></div>
        </>}
        <div class="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" class="btn ghost" onClick={() => setEdit(null)}>Cancel</button>
          <button type="button" class="btn lime" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save page'}</button>
        </div>
      </div>}
    </section>
  );
}

