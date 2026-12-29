import { useEffect, useState } from 'preact/hooks';
import { sb, useApp, title, toast, run, must, navigate, confetti, slugify, isHttps, CATEGORIES, LICENSES, TOOL_SUGGESTIONS, query, PLAY } from '../lib.js';
import { Empty, TagInput, LinkListEditor, cleanLinks, CodeArea, SandboxPreview, needUser } from '../components.jsx';
import { fromFiles, fromHtmlText, inspectGitHub, fetchGitHubFiles, uploadEntries, uploadImage, uniqueSlug, pickEntry, validate, readText } from '../upload.js';
import { composeCustomPage } from '../compose.js';
import { THEMES, ThemePicker } from './themes.jsx';

export const STARTER = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Neon Clicker</title>
<style>
  body { margin:0; height:100vh; display:grid; place-items:center; background:#0a0a18; color:#fff; font:20px system-ui; overflow:hidden; }
  #t { position:absolute; width:70px; height:70px; border-radius:50%; background:radial-gradient(circle,#ff3ea5,#8b5cf6); box-shadow:0 0 30px #ff3ea5; cursor:pointer; }
  #hud { position:fixed; top:12px; left:16px; }
</style>
</head>
<body>
<div id="hud">Score: <b id="s">0</b> · Time: <b id="time">20</b></div>
<div id="t"></div>
<script>
  // Hit the orb as many times as you can in 20 seconds!
  let score = 0, left = 20;
  const t = document.getElementById('t');
  function move() { t.style.left = Math.random() * (innerWidth - 70) + 'px'; t.style.top = Math.random() * (innerHeight - 70) + 'px'; }
  t.onclick = () => { score++; document.getElementById('s').textContent = score; move(); };
  move();
  const timer = setInterval(() => {
    document.getElementById('time').textContent = --left;
    if (left <= 0) {
      clearInterval(timer); t.remove();
      document.body.insertAdjacentHTML('beforeend', '<h1>Game over! Score: ' + score + '</h1>');
      // ai-games.dev SDK: posts your score to the leaderboard
      window.AIGames && AIGames.submitScore(score);
      if (score >= 25) window.AIGames && AIGames.achievement('Orb Master', '🔮');
    }
  }, 1000);
</script>
</body>
</html>
`;

export const PAGE_STARTER_GAME = `<div class="hero">
  <h1>{{title}}</h1>
  <p>{{tagline}}</p>
</div>
{{player}}
<section>
  <h2>About this game</h2>
  <p>{{description}}</p>
  <p>Made by <a href="{{profile_url}}">{{display_name}}</a> · {{plays}} plays · {{likes}} likes</p>
</section>`;
export const PAGE_STARTER_CSS = `body { font-family: Georgia, serif; background: #111; color: #eee; margin: 0; padding: 24px; }
.hero { text-align: center; padding: 40px 0; background: linear-gradient(90deg, #ff3ea5, #29e7ff); border-radius: 16px; margin-bottom: 20px; }
h1 { font-size: 3rem; margin: 0; }
a { color: #29e7ff; }`;

const BLANK = { title: '', slug: '', tagline: '', description: '', category: 'game', tags: [], cover_url: '', engine: '', ai_models: '', aspect: '16:9', controls: '',
  repo_url: '', tools: [], links: [], allow_download: false, allow_fork: true, allow_community: true, license: 'remix-ok',
  page_mode: 'theme', page_theme: 'neon', page_html: '', page_css: '', page_js: '', status: 'published', kind: 'upload', external_url: '' };

const SOURCES = [
  ['html', '📄', 'HTML file', 'One self-contained .html game'],
  ['zip', '🗜️', 'Zip file', 'A zipped build with assets'],
  ['folder', '📁', 'Folder', 'Pick your build folder'],
  ['github', '🐙', 'GitHub repo', 'Live from a public repo'],
  ['code', '✍️', 'Write code', 'Paste or write HTML right here'],
  ['link', '🔗', 'Link a site', 'Agents, tools, Vercel apps'],
];

export function Editor({ slug }) {
  const app = useApp();
  const editing = !!slug;
  const [g, setG] = useState(editing ? null : { ...BLANK });
  const [orig, setOrig] = useState(null);
  const [source, setSource] = useState(editing ? null : 'html');
  const [entries, setEntries] = useState(null);
  const [code, setCode] = useState(STARTER);
  const [ghInput, setGhInput] = useState('');
  const [ghInfo, setGhInfo] = useState(null);
  const [ghMode, setGhMode] = useState('live');
  const [entry, setEntry] = useState('');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState(0);
  const [slugTouched, setSlugTouched] = useState(editing);
  const [err, setErr] = useState('');
  title(editing ? 'Edit game' : 'Post a game');

  useEffect(() => {
    if (!editing) return;
    sb.from('games').select('*').eq('slug', slug).maybeSingle().then(async ({ data }) => {
      if (!data) return setG(false);
      setG({ ...BLANK, ...data, tools: data.tools || [], links: data.links || [], tags: data.tags || [] }); setOrig(data);
      if (query().forked === '1' || query().code === '1') { const t = await readText(data); if (t != null) { setCode(t); setSource('code'); } }
    });
  }, [slug]);

  if (!app.ready) return null;
  if (!app.user) return <div class="wrap section"><Empty icon="🔐" text="Sign in to post a game. It's free."><a class="btn" href={`/signin?next=${encodeURIComponent(location.pathname)}`}>Sign in</a></Empty></div>;
  if (g === false) return <div class="wrap section"><Empty icon="🕳️" text="Game not found." /></div>;
  if (!g) return <div class="wrap section"><div class="skeleton" style={{ height: 400 }} /></div>;
  if (editing && orig && orig.owner_id !== app.user.id) return <div class="wrap section"><Empty icon="🙅" text="You can only edit your own games." /></div>;

  const set = (k, v) => setG((x) => ({ ...x, [k]: v }));
  const setTitle = (v) => setG((x) => ({ ...x, title: v, slug: slugTouched ? x.slug : slugify(v) }));

  async function pickFiles(list) {
    setErr('');
    try {
      const e = await fromFiles(list);
      validate(e);
      setEntries(e);
      const ent = pickEntry(e.map((x) => x.path));
      setEntry(ent || '');
      if (!ent) setErr('No .html file found. Your game needs an HTML entry file.');
      if (!g.title) { const n = (list[0]?.name || '').replace(/\.(html?|zip)$/i, '').replace(/[-_]+/g, ' '); if (n) setTitle(n.slice(0, 80)); }
    } catch (x) { setErr(x.message); setEntries(null); }
  }
  async function lookGitHub() {
    setErr(''); setGhInfo(null); setBusy(true);
    try {
      const info = await inspectGitHub(ghInput);
      setGhInfo(info); setEntry(info.entry || '');
      if (!info.entry) setErr('No .html file in that repo. Point at the folder with your index.html.');
      setG((x) => ({ ...x, title: x.title || info.repo.split('/')[1].replace(/[-_]+/g, ' '), slug: slugTouched ? x.slug : slugify(x.title || info.repo.split('/')[1]),
        tagline: x.tagline || (info.description || '').slice(0, 140), repo_url: x.repo_url || info.html_url }));
    } catch (x) { setErr(x.message); }
    setBusy(false);
  }

  async function save(e) {
    e?.preventDefault();
    setErr('');
    if (!g.title.trim()) return setErr('Give it a title.');
    if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(g.slug)) return setErr('The URL name can only use lowercase letters, numbers and dashes.');
    if (g.kind === 'link' && !isHttps(g.external_url)) return setErr('Add the https:// link to the site.');
    for (const l of [...g.tools, ...g.links]) if (l.url && !isHttps(l.url)) return setErr(`Links must start with https:// (check "${l.url}")`);
    if (g.repo_url && !isHttps(g.repo_url)) return setErr('The source code link must start with https://');
    setBusy(true); setProg(0);
    const res = await run(async () => {
      const id = editing ? orig.id : crypto.randomUUID();
      const rev = editing ? (orig.version || 1) + 1 : 1;
      const row = {
        title: g.title.trim(), slug: g.slug, tagline: g.tagline.trim() || null, description: g.description.trim() || null, category: g.category, tags: g.tags,
        cover_url: g.cover_url || null, engine: g.engine.trim() || null, ai_models: g.ai_models.trim() || null, aspect: g.aspect, controls: g.controls.trim() || null,
        repo_url: g.repo_url.trim() || null, tools: cleanLinks(g.tools, 'name'), links: cleanLinks(g.links), allow_download: g.allow_download, allow_fork: g.allow_fork,
        allow_community: g.allow_community, license: g.license, page_mode: g.page_mode, page_theme: g.page_theme,
        page_html: g.page_html || null, page_css: g.page_css || null, page_js: g.page_js || null, status: g.status,
      };
      // build source
      if (source === 'link' || (!source && g.kind === 'link')) {
        Object.assign(row, { kind: 'link', external_url: g.external_url.trim(), storage_prefix: null, github_repo: null });
      } else if (source === 'github' && ghInfo && ghMode === 'live') {
        if (!entry) throw new Error('Pick the HTML entry file.');
        Object.assign(row, { kind: 'github', github_repo: ghInfo.repo, github_ref: ghInfo.ref, entry_path: entry, storage_prefix: null, files: [] });
      } else if (source) {
        let list = entries;
        if (source === 'code') list = await fromHtmlText(code);
        if (source === 'github') {
          if (!ghInfo) throw new Error('Look up the repo first.');
          list = await fetchGitHubFiles(ghInfo, (p) => setProg(p * 0.5));
        }
        if (!list?.length) { if (!editing) throw new Error('Add your game files first.'); }
        else {
          const ent = source === 'code' ? 'index.html' : source === 'github' ? (ghInfo.sub ? entry.slice(ghInfo.sub.length + 1) : entry) : entry;
          if (!ent) throw new Error('Pick the HTML entry file.');
          const up = await uploadEntries(app.user.id, id, rev, list, (p) => setProg(source === 'github' ? 0.5 + p * 0.5 : p));
          Object.assign(row, { kind: 'upload', storage_prefix: up.prefix, files: up.files, entry_path: ent, github_repo: null });
        }
      }
      if (editing) {
        must(await sb.from('games').update(row).eq('id', id));
      } else {
        if (!row.kind) throw new Error('Add your game files first.');
        row.slug = await uniqueSlug(row.slug);
        must(await sb.from('games').insert({ ...row, id, owner_id: app.user.id }));
      }
      return row;
    });
    setBusy(false);
    if (res) {
      if (!editing) { confetti(140); toast('🎉 Your game is live!', 'ach'); } else toast('Saved!');
      navigate(`/g/${res.slug}`);
    }
  }
  async function del() {
    if (!confirm(`Delete "${orig.title}" forever? Comments, polls and scores go with it.`)) return;
    const r = await run(async () => must(await sb.from('games').delete().eq('id', orig.id)), 'Deleted');
    if (r !== undefined) navigate('/u/' + app.profile?.username);
  }
  async function cover(file) {
    const url = await run(() => uploadImage(app.user.id, file, 'cover'));
    if (url) set('cover_url', url);
  }

  return (
    <form class="wrap" onSubmit={save} style={{ marginTop: 28 }}>
      <span class="kicker">{editing ? 'Creator tools' : 'New upload'}</span>
      <h1>{editing ? `Edit ${orig?.title}` : 'Post a game'}</h1>
      {query().forked === '1' && <div class="notice mb">⑂ This is your fork. Change anything you like below, then save to publish your version.</div>}

      <section class="panel stack">
        <h2 style={{ marginBottom: 0 }}>{editing ? '1. Update the build' : '1. Add your game'}</h2>
        {editing && <p class="muted small" style={{ margin: 0 }}>Current build: {orig.kind === 'link' ? `link to ${orig.external_url}` : orig.kind === 'github' ? `live from github.com/${orig.github_repo} (${orig.github_ref})` : `${(orig.files || []).length} uploaded file(s), version ${orig.version}`}. Pick a source below only if you want to replace it.</p>}
        <div class="source-picker">
          {SOURCES.map(([k, i, t, d]) => <button type="button" key={k} class={source === k ? 'on' : ''} onClick={() => { setSource(source === k && editing ? null : k); setErr(''); if (k === 'link') set('category', g.category === 'game' ? 'tool' : g.category); }}>
            <span style={{ fontSize: '1.6rem' }}>{i}</span><b>{t}</b><small>{d}</small></button>)}
        </div>
        {(source === 'html' || source === 'zip' || source === 'folder') && <Drop source={source} onFiles={pickFiles} entries={entries} entry={entry} setEntry={setEntry} />}
        {source === 'github' && <div class="stack">
          <div class="row"><input value={ghInput} onInput={(e) => setGhInput(e.target.value)} placeholder="https://github.com/you/your-game (or …/tree/main/subfolder)" style={{ flex: 1 }} />
            <button type="button" class="btn cyan" onClick={lookGitHub} disabled={busy || !ghInput.trim()}>Look up</button></div>
          {ghInfo && <>
            <p class="ok small" style={{ margin: 0 }}>✓ Found {ghInfo.repo} @ {ghInfo.ref} · {ghInfo.files.length} files</p>
            <label class="field">Entry file<select value={entry} onChange={(e) => setEntry(e.target.value)}>{ghInfo.files.filter((f) => /\.html?$/i.test(f.path)).map((f) => <option key={f.path} value={f.path}>{f.path}</option>)}</select></label>
            <div class="form-grid">
              <label class="check"><input type="radio" checked={ghMode === 'live'} onChange={() => setGhMode('live')} /><span><b>Play live from GitHub</b><span class="small muted">Every push updates the game automatically. Best for single-file games.</span></span></label>
              <label class="check"><input type="radio" checked={ghMode === 'copy'} onChange={() => setGhMode('copy')} /><span><b>Copy files to ai-games.dev</b><span class="small muted">A frozen snapshot. Best for bigger builds with lots of assets.</span></span></label>
            </div>
          </>}
        </div>}
        {source === 'code' && <div class="split">
          <div class="stack"><b class="small">index.html</b><CodeArea value={code} onInput={setCode} rows={24} label="Game code" />
            <span class="dim tiny">Starter: a tiny clicker that posts to the leaderboard with <code>AIGames.submitScore()</code>.</span></div>
          <div class="stack"><b class="small">Live preview</b><SandboxPreview html={code} height={520} /></div>
        </div>}
        {(source === 'link' || (!source && g.kind === 'link')) && <label class="field">Site URL <small>Your agent, tool, app or Vercel site. It opens in a new tab.</small>
          <input value={g.external_url || ''} onInput={(e) => set('external_url', e.target.value.trim())} placeholder="https://my-agent.vercel.app" /></label>}
        {busy && prog > 0 && <div class="progress"><i style={{ width: `${Math.round(prog * 100)}%` }} /></div>}
      </section>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>2. Details</h2>
        <div class="form-grid">
          <label class="field">Title<input required value={g.title} onInput={(e) => setTitle(e.target.value)} maxLength={80} placeholder="Super Neon Racer" /></label>
          <label class="field">URL name <small>ai-games.dev/g/<b>{g.slug || '…'}</b></small>
            <input value={g.slug} onInput={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')); }} maxLength={61} /></label>
          <label class="field full">Tagline <small>One punchy line</small><input value={g.tagline} onInput={(e) => set('tagline', e.target.value)} maxLength={140} placeholder="Drift through a synthwave city at 300 mph." /></label>
          <label class="field">Category<select value={g.category} onChange={(e) => set('category', e.target.value)}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label class="field">Player shape<select value={g.aspect} onChange={(e) => set('aspect', e.target.value)}>
            <option value="16:9">Widescreen 16:9</option><option value="4:3">Classic 4:3</option><option value="1:1">Square</option><option value="9:16">Phone (tall)</option><option value="full">Tall / full page</option></select></label>
          <label class="field full">Description<textarea value={g.description} onInput={(e) => set('description', e.target.value)} maxLength={20000} rows={6} placeholder="What's it about? What's new? Any tips?" /></label>
          <label class="field full">Controls <small>optional</small><input value={g.controls} onInput={(e) => set('controls', e.target.value)} maxLength={2000} placeholder="WASD to move · Space to jump · Mouse to aim" /></label>
          <div class="field full">Tags<TagInput value={g.tags} onChange={(v) => set('tags', v)} /></div>
          <div class="field full">Cover image <small>16:10 looks best. No cover? We'll generate one.</small>
            <div class="row">{g.cover_url && <img src={g.cover_url} alt="" style={{ width: 160, aspectRatio: '16/10', objectFit: 'cover', borderRadius: 10 }} />}
              <label class="btn ghost sm">Upload image<input type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && cover(e.target.files[0])} /></label>
              <input value={g.cover_url} onInput={(e) => set('cover_url', e.target.value.trim())} placeholder="…or paste an https:// image URL" style={{ flex: 1, minWidth: 200 }} />
              {g.cover_url && <button type="button" class="btn ghost sm" onClick={() => set('cover_url', '')}>Remove</button>}</div></div>
        </div>
      </section>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>3. How you made it</h2>
        <p class="muted small" style={{ margin: 0 }}>Show off your stack. Link the repo, every tool, model and library you used, and your other projects.</p>
        <div class="form-grid">
          <label class="field">Engine / framework<input value={g.engine} onInput={(e) => set('engine', e.target.value)} maxLength={60} placeholder="Three.js, Phaser, vanilla JS…" list="engines" />
            <datalist id="engines">{['Three.js', 'Phaser', 'PixiJS', 'Babylon.js', 'Godot (web)', 'Unity WebGL', 'Kaboom', 'p5.js', 'Vanilla JS', 'React'].map((x) => <option key={x} value={x} />)}</datalist></label>
          <label class="field">AI models used <small>comma separated</small><input value={g.ai_models} onInput={(e) => set('ai_models', e.target.value)} maxLength={200} placeholder="Claude, GPT-5, Gemini…" /></label>
          <label class="field full">Source code repo<input value={g.repo_url} onInput={(e) => set('repo_url', e.target.value.trim())} placeholder="https://github.com/you/your-game" /></label>
          <div class="field full">Tools & repos used to make it <small>e.g. Claude Code → https://github.com/anthropics/claude-code</small>
            <LinkListEditor value={g.tools} onChange={(v) => set('tools', v)} labelPh="Tool or library" urlPh="https://github.com/… (optional)" suggestions={TOOL_SUGGESTIONS} /></div>
          <div class="field full">More links <small>Your other projects, Vercel sites, devlogs, trailers…</small>
            <LinkListEditor value={g.links} onChange={(v) => set('links', v)} labelPh="Label" urlPh="https://…" /></div>
        </div>
      </section>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>4. What can players do with it?</h2>
        <div class="form-grid">
          <label class="check"><input type="checkbox" checked={g.allow_fork} onChange={(e) => set('allow_fork', e.target.checked)} /><span><b>⑂ Open to forks & remixes</b><span class="small muted">Others can copy it, change it and publish an updated version. You're always credited.</span></span></label>
          <label class="check"><input type="checkbox" checked={g.allow_download} onChange={(e) => set('allow_download', e.target.checked)} /><span><b>⬇ Allow downloads</b><span class="small muted">Players can download the files to play offline or study them.</span></span></label>
          <label class="check"><input type="checkbox" checked={g.allow_community} onChange={(e) => set('allow_community', e.target.checked)} /><span><b>🗳️ Community polls & feedback</b><span class="small muted">Players can post ideas, bug reports, feedback and polls about updates.</span></span></label>
          <label class="field">License<select value={g.license} onChange={(e) => set('license', e.target.value)}>{Object.entries(LICENSES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            <small>{LICENSES[g.license]?.desc}</small></label>
        </div>
      </section>

      <section class="panel stack mt">
        <h2 style={{ marginBottom: 0 }}>5. Style the game page</h2>
        <div class="row"><button type="button" class={`btn sm ${g.page_mode === 'theme' ? '' : 'ghost'}`} onClick={() => set('page_mode', 'theme')}>🎨 Pick a theme</button>
          <button type="button" class={`btn sm ${g.page_mode === 'custom' ? '' : 'ghost'}`} onClick={() => { set('page_mode', 'custom'); if (!g.page_html) setG((x) => ({ ...x, page_mode: 'custom', page_html: PAGE_STARTER_GAME, page_css: PAGE_STARTER_CSS })); }}>{'</>'} Custom HTML/CSS/JS</button></div>
        {g.page_mode === 'theme' ? <ThemePicker value={g.page_theme} onChange={(v) => set('page_theme', v)} /> : <CustomCode kind="game" g={g} set={set} />}
      </section>

      <section class="panel mt">
        <div class="row between">
          <label class="row" style={{ gap: 8 }}><select value={g.status} onChange={(e) => set('status', e.target.value)} style={{ width: 'auto' }}>
            <option value="published">🌍 Published</option><option value="draft">📝 Draft (only you)</option></select></label>
          <div class="row">
            {editing && <button type="button" class="btn ghost red" onClick={del}>Delete</button>}
            {editing && <a class="btn ghost" href={`/g/${orig.slug}`}>Cancel</a>}
            <button class="btn lg lime" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : '🚀 Publish'}</button>
          </div>
        </div>
        {err && <p class="err mt" style={{ marginBottom: 0 }}>{err}</p>}
        <p class="dim tiny mt" style={{ marginBottom: 0 }}>By posting you confirm you have the right to share this and that it follows the <a href="/rules">community rules</a>. Games run in a sandbox on a separate domain.</p>
      </section>
    </form>
  );
}

function Drop({ source, onFiles, entries, entry, setEntry }) {
  const [over, setOver] = useState(false);
  const accept = source === 'html' ? '.html,.htm' : source === 'zip' ? '.zip' : undefined;
  const htmls = (entries || []).map((e) => e.path).filter((p) => /\.html?$/i.test(p));
  return (
    <div class={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); e.dataTransfer.files.length && onFiles(e.dataTransfer.files); }}>
      <div style={{ fontSize: '2.4rem' }}>{source === 'zip' ? '🗜️' : source === 'folder' ? '📁' : '📄'}</div>
      <p><b>Drop it here</b> or <label class="btn sm cyan" style={{ marginLeft: 6 }}>choose {source === 'folder' ? 'a folder' : 'a file'}
        <input type="file" hidden accept={accept} {...(source === 'folder' ? { webkitdirectory: '', directory: '', multiple: true } : {})} onChange={(e) => e.target.files.length && onFiles(e.target.files)} /></label></p>
      <p class="dim tiny" style={{ margin: 0 }}>Up to 25 MB per file, 100 MB and 500 files per game.</p>
      {entries && <div class="stack mt" style={{ textAlign: 'left' }}>
        <p class="ok small" style={{ margin: 0 }}>✓ {entries.length} file{entries.length === 1 ? '' : 's'} ready ({(entries.reduce((s, e) => s + e.blob.size, 0) / 1048576).toFixed(2)} MB)</p>
        {htmls.length > 1 && <label class="field">Which file starts the game?<select value={entry} onChange={(e) => setEntry(e.target.value)}>{htmls.map((h) => <option key={h}>{h}</option>)}</select></label>}
      </div>}
    </div>
  );
}

export function CustomCode({ kind, g, set, profile }) {
  const [tab, setTab] = useState('html');
  const keys = kind === 'game' ? ['page_html', 'page_css', 'page_js'] : ['custom_html', 'custom_css', 'custom_js'];
  const k = { html: keys[0], css: keys[1], js: keys[2] }[tab];
  const doc = composeCustomPage(kind, kind === 'game'
    ? { game: g, profile: profile || {}, playerUrl: '' }
    : kind === 'space'
      ? { profile: profile || {}, page: g, blocks: g.blocks || [], games: profile?.__games || [], pages: [{ slug: g.slug, title: g.title }] }
      : { profile: g, games: g.__games || [], friends: g.__friends || [], guestbook: [], stats: g.__stats, pages: g.__pages || [] },
  { html: g[keys[0]], css: g[keys[1]], js: g[keys[2]] }, location.origin);
  const vars = kind === 'game' ? ['title', 'tagline', 'description', 'cover', 'player', 'plays', 'likes', 'display_name', 'profile_url']
    : kind === 'space' ? ['page_title', 'blocks', 'pages', 'display_name', 'username', 'avatar', 'profile_url', 'games', 'links']
    : ['display_name', 'username', 'bio', 'avatar', 'banner', 'mood', 'now_playing', 'location', 'github', 'games', 'friends', 'guestbook', 'links', 'blocks', 'pages', 'followers'];
  return (
    <div class="split">
      <div class="stack">
        <div class="tabs" style={{ marginBottom: 0 }}>{['html', 'css', 'js'].map((t) => <button type="button" key={t} class={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t.toUpperCase()}</button>)}</div>
        <CodeArea value={g[k] || ''} onInput={(v) => set(k, v)} rows={20} label={`${tab} code`} placeholder={tab === 'js' ? '// JavaScript runs sandboxed on a separate domain' : ''} />
        <div class="dim tiny">Template tags: {vars.map((v) => <code key={v} style={{ marginRight: 6 }}>{`{{${v}}}`}</code>)}. Your data is also at <code>window.AIGAMES</code>.
          {kind === 'game' && <> The <code>{'{{player}}'}</code> tag only fills in on the live page.</>}</div>
      </div>
      <div class="stack"><b class="small">Live preview</b><SandboxPreview html={doc} height={560} /></div>
    </div>
  );
}
