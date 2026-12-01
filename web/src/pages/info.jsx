import { useEffect, useState } from 'preact/hooks';
import { sb, useApp, title, query, navigate, toast, run, must, n, SITE, SB_URL, SB_KEY } from '../lib.js';
import { Empty, Time, Avatar } from '../components.jsx';

export function SignIn() {
  const app = useApp();
  const next = query().next || '/';
  const [mode, setMode] = useState('magic');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [providers, setProviders] = useState({});
  title('Sign in');
  useEffect(() => { fetch(`${SB_URL}/auth/v1/settings`, { headers: { apikey: SB_KEY } }).then((r) => r.json()).then((s) => setProviders(s.external || {})).catch(() => {}); }, []);
  useEffect(() => { if (app.user) navigate(next.startsWith('/') ? next : '/', { replace: true }); }, [app.user]);
  const redirect = `${location.origin}${next.startsWith('/') ? next : '/'}`;
  async function go(e) {
    e.preventDefault(); setBusy(true);
    if (mode === 'magic') {
      const r = await run(async () => must(await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } })));
      if (r !== undefined) setSent(true);
    } else if (mode === 'signup') {
      const r = await run(async () => must(await sb.auth.signUp({ email, password: pw, options: { emailRedirectTo: redirect } })));
      if (r && !r.session) setSent(true);
    } else {
      await run(async () => must(await sb.auth.signInWithPassword({ email, password: pw })), 'Welcome back!');
    }
    setBusy(false);
  }
  async function oauth(provider) { await run(async () => must(await sb.auth.signInWithOAuth({ provider, options: { redirectTo: redirect } }))); }
  return (
    <div class="wrap" style={{ maxWidth: 480, marginTop: 50 }}>
      <div class="panel" style={{ padding: 30 }}>
        <div class="center"><img src="/favicon.svg" width="64" height="64" alt="" style={{ margin: '0 auto 12px' }} /><h1 style={{ fontSize: '1.8rem' }}>Player 1, ready?</h1>
          <p class="muted">Sign in to post games, follow creators, vote in polls and build your page.</p></div>
        {sent ? <div class="notice info center">📬 Check <b>{email}</b> for your sign-in link. It can take a minute (peek in spam too).</div> : <>
          {(providers.github || providers.google || providers.discord) && <>
            <div class="stack">
              {providers.github && <button class="btn block ghost" onClick={() => oauth('github')}>🐙 Continue with GitHub</button>}
              {providers.google && <button class="btn block ghost" onClick={() => oauth('google')}>🟢 Continue with Google</button>}
              {providers.discord && <button class="btn block ghost" onClick={() => oauth('discord')}>💬 Continue with Discord</button>}
            </div>
            <p class="center dim small" style={{ margin: '16px 0' }}>or use email</p>
          </>}
          <form class="stack" onSubmit={go}>
            <input type="email" required value={email} onInput={(e) => setEmail(e.target.value)} placeholder="you@example.com" autocomplete="email" />
            {mode !== 'magic' && <input type="password" required minLength={8} value={pw} onInput={(e) => setPw(e.target.value)} placeholder="Password (8+ characters)" autocomplete={mode === 'signup' ? 'new-password' : 'current-password'} />}
            <button class="btn block lg" disabled={busy}>{mode === 'magic' ? '✨ Email me a magic link' : mode === 'signup' ? 'Create account' : 'Sign in'}</button>
          </form>
          <p class="center small mt">{mode === 'magic' ? <><a href="#" onClick={(e) => { e.preventDefault(); setMode('password'); }}>Use a password</a> · <a href="#" onClick={(e) => { e.preventDefault(); setMode('signup'); }}>Sign up with password</a></>
            : <a href="#" onClick={(e) => { e.preventDefault(); setMode('magic'); }}>Use a magic link instead</a>}</p>
        </>}
        <p class="dim tiny center" style={{ marginBottom: 0 }}>By joining you agree to the <a href="/rules">community rules</a>.</p>
      </div>
    </div>
  );
}

export function Docs() {
  title('Make games');
  return (
    <div class="wrap prose" style={{ maxWidth: 860, marginTop: 28 }}>
      <span class="kicker">Creator guide</span>
      <h1>Make games for ai-games.dev</h1>
      <p class="muted" style={{ fontSize: '1.1rem' }}>If it runs in a browser, it runs here. One HTML file, a zipped build, a folder or a GitHub repo all work.</p>
      <h2>1. Post your game</h2>
      <ul>
        <li><b>Single HTML file:</b> the classic AI-made game. Everything inline, done.</li>
        <li><b>Zip or folder:</b> any static build (Three.js, Phaser, Godot web export, Unity WebGL…). We find your <code>index.html</code>.</li>
        <li><b>GitHub repo:</b> play live from a public repo, so every push updates the game, or copy a snapshot.</li>
        <li><b>Write code:</b> paste HTML straight into the in-browser editor with live preview.</li>
        <li><b>Link a site:</b> for AI agents, tools and apps that live elsewhere (like Vercel).</li>
      </ul>
      <p>Limits: 25 MB per file, 100 MB and 500 files per game. <a class="btn sm" href="/new">＋ Upload a game</a></p>
      <h2>2. The Game SDK</h2>
      <p>Every hosted game gets <code>window.AIGames</code> automatically. No script tag needed.</p>
      <pre>{`// Post a score to your game's leaderboard (player must be signed in)
AIGames.submitScore(4200);
AIGames.submitScore(83.2, 'speedrun');   // named boards

// Pop an achievement toast (with confetti!)
AIGames.achievement('Dragon Slayer', '🐉');

// Per-game local saves
AIGames.save('slot1', { level: 3, hp: 12 });
const save = AIGames.load('slot1');`}</pre>
      <p class="small muted">Scores are client-reported, so leaderboards are for fun rather than prize money. Rate limits apply.</p>
      <h2>3. Permissions & remixing</h2>
      <p>You choose, per game: whether others can <b>fork & remix</b> it, whether players can <b>download</b> the files, and whether the <b>community board</b> is open for polls, ideas and bug reports. Forks always credit the original and show up in its <b>remix tree</b>.</p>
      <h2>4. Custom pages</h2>
      <p>Pick a theme for your game page or profile, or switch on <b>custom HTML/CSS/JS</b>. Use template tags like <code>{'{{player}}'}</code>, <code>{'{{games}}'}</code>, <code>{'{{friends}}'}</code> and <code>{'{{guestbook}}'}</code>, or read everything from <code>window.AIGAMES</code>.</p>
      <h2>5. Safety</h2>
      <p>Games and custom pages run on a separate, sandboxed domain. They can't read your ai-games.dev session, cookies or account. Please still don't post anything that tries to trick players. See the <a href="/rules">rules</a>.</p>
    </div>
  );
}

export function Rules() {
  title('Community rules');
  return (
    <div class="wrap prose" style={{ maxWidth: 820, marginTop: 28 }}>
      <span class="kicker">Keep it fun</span><h1>Community rules</h1>
      <ol>
        <li><b>Post what you have the right to post.</b> Your own work, or work whose license lets you share it. Credit what you build on.</li>
        <li><b>No malware, phishing or scams.</b> No crypto miners, no fake login screens, no tricking players into anything.</li>
        <li><b>Keep it SFW.</b> No sexual content, no gore for shock value.</li>
        <li><b>Be decent.</b> No harassment, hate or targeting people. Critique the game, not the person.</li>
        <li><b>Respect permissions.</b> Only remix games that are open to forks, and keep the credit.</li>
        <li><b>No spam.</b> No mass-posting, vote-stuffing or fake accounts.</li>
      </ol>
      <p>Spot something off? Hit <b>⚑ Report</b> on any game, profile, post or comment. Moderators can hide content and ban accounts.</p>
    </div>
  );
}

export function About() {
  title('About');
  return (
    <div class="wrap prose" style={{ maxWidth: 820, marginTop: 28 }}>
      <span class="kicker">Hi there</span><h1>About ai-games.dev</h1>
      <p>ai-games.dev is an open arcade for games made with AI and the people who make them. It's part itch.io, part MySpace, part GitHub: post your games, play everyone's, fork the ones that are open, vote on what comes next, and build a page that's unmistakably yours.</p>
      <p>It was started by <b>Chris</b>, who builds games, AI agents and creative tools. You'll find his projects in <a href="/lab">The Lab</a>.</p>
      <p>This is for everyone: first-timers who just prompted their first game into existence, and seasoned devs shipping engines. Welcome. Press start.</p>
    </div>
  );
}

export function Admin() {
  const app = useApp();
  const [reports, setReports] = useState(null);
  title('Moderation');
  const load = () => sb.from('reports').select('*, reporter:profiles!reports_reporter_id_fkey(username)').eq('status', 'open').order('created_at', { ascending: false }).limit(200).then(({ data }) => setReports(data || []));
  useEffect(() => { if (app.profile?.is_admin) load(); }, [app.profile?.is_admin]);
  if (!app.profile?.is_admin) return <div class="wrap section"><Empty icon="🛡️" text="Moderators only." /></div>;
  const resolve = async (r, status) => { await run(async () => must(await sb.from('reports').update({ status }).eq('id', r.id))); load(); };
  async function open(r) {
    if (r.target_type === 'game') { const { data } = await sb.from('games').select('slug').eq('id', r.target_id).maybeSingle(); data ? navigate('/g/' + data.slug) : toast('Already gone', 'err'); }
    else if (r.target_type === 'profile') { const { data } = await sb.from('profiles').select('username').eq('id', r.target_id).maybeSingle(); data ? navigate('/u/' + data.username) : toast('Already gone', 'err'); }
    else toast('Open the game page to find this ' + r.target_type);
  }
  async function ban(r) {
    if (r.target_type !== 'profile' || !confirm('Ban this user and hide all their games?')) return;
    await run(async () => must(await sb.rpc('admin_ban', { p_user: r.target_id, p_banned: true })), 'Banned');
    resolve(r, 'resolved');
  }
  return (
    <div class="wrap" style={{ marginTop: 28 }}>
      <h1>🛡️ Moderation queue</h1>
      {reports === null ? <div class="skeleton" style={{ height: 200 }} /> : !reports.length ? <Empty icon="✨" text="All clear. No open reports." /> :
        <div class="stack">{reports.map((r) => (
          <div class="panel tight row between" key={r.id}>
            <div><b>{r.reason}</b> · {r.target_type} · by @{r.reporter?.username || '?'} · <Time d={r.created_at} />{r.details && <div class="small muted">{r.details}</div>}</div>
            <div class="row"><button class="btn sm ghost" onClick={() => open(r)}>Open</button>{r.target_type === 'profile' && <button class="btn sm red" onClick={() => ban(r)}>Ban</button>}
              <button class="btn sm lime" onClick={() => resolve(r, 'resolved')}>Resolved</button><button class="btn sm ghost" onClick={() => resolve(r, 'dismissed')}>Dismiss</button></div>
          </div>))}</div>}
    </div>
  );
}

export function NotFound() {
  title('Not found');
  return <div class="wrap section"><Empty icon="🕹️" text="GAME OVER. That page doesn't exist."><div class="row" style={{ justifyContent: 'center' }}><a class="btn" href="/">Continue? ▶</a><a class="btn ghost" href="/random">🎲 Random game</a></div></Empty></div>;
}
