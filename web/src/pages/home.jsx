import { useEffect, useState } from 'preact/hooks';
import { sb, n, title, blip } from '../lib.js';
import { CardGrid, Cover, Avatar } from '../components.jsx';
import { useGames, ACTIVITY_SELECT, activityText, activityHref } from './browse.jsx';
import { FALLBACK_GAMES } from '../fallback.js';

const IDEAS = ['a roguelike written by Claude', 'a one-file Three.js racer', 'a Phaser platformer', 'an AI dungeon master', 'a cozy farming sim', 'a rhythm game', 'a multiplayer snake', 'a puzzle a day'];

export function Home() {
  title('');
  const featured = useGames((q) => q.eq('featured', true).order('created_at', { ascending: false }).limit(8), [], (l) => l.filter((g) => g.featured));
  const lab = useGames((q) => q.eq('is_official', true).neq('category', 'game').order('featured', { ascending: false }).limit(8), [], (l) => l.filter((g) => g.category !== 'game').slice(0, 8));
  const community = useGames((q) => q.eq('is_official', false).order('hot', { ascending: false }).limit(8), [], () => []);
  const fresh = useGames((q) => q.eq('is_official', false).order('created_at', { ascending: false }).limit(8), [], () => []);
  const [stats, setStats] = useState(null);
  const [feed, setFeed] = useState([]);
  const [slide, setSlide] = useState(0);
  const [idea, setIdea] = useState(0);
  useEffect(() => {
    sb.rpc('site_stats').then(({ data }) => setStats(data?.[0] || null), () => {});
    sb.from('activity').select(ACTIVITY_SELECT).not('actor_id', 'is', null).order('created_at', { ascending: false }).limit(20).then(({ data }) => setFeed(data || []), () => {});
    const t = setInterval(() => { setSlide((s) => s + 1); setIdea((i) => i + 1); }, 4200);
    return () => clearInterval(t);
  }, []);
  const show = featured.games.length ? featured.games : FALLBACK_GAMES.filter((g) => g.featured);
  const cur = show[slide % show.length];
  const spotlight = featured.games.find((g) => g.category === 'game' && g.kind !== 'link') || FALLBACK_GAMES[0];

  return (
    <div>
      <section class="hero wrap">
        <div class="hero-grid">
          <div>
            <span class="kicker">★ The social game-dev network for AI devs ★</span>
            <h1><span class="l1">Build it with AI.</span><span class="l2">Share it. Remix it.</span></h1>
            <p class="lead">Your home base as an AI game dev. Share your builds and the stack behind them, follow other devs, fork what's open, and get real feedback through polls and playtests. Your page is yours, right down to your own HTML.</p>
            <div class="row hero-cta">
              <a class="btn lg" href="/explore">▶ Start playing</a>
              <a class="btn lg cyan" href="/new">＋ Share your build</a>
              <a class="btn lg ghost hide-sm" href="/random" onClick={() => blip('coin')}><span class="coin">INSERT COIN</span></a>
            </div>
            {stats && Number(stats.games) > 0 ? (
              <div class="stats">
                <div><b>{n(stats.games)}</b><span>games & builds</span></div>
                <div><b>{n(stats.creators)}</b><span>creators</span></div>
                <div><b>{n(stats.plays)}</b><span>plays</span></div>
                <div><b>{n(stats.forks)}</b><span>remixes</span></div>
              </div>
            ) : (
              <div class="pill-row"><span class="chip">👥 Follow devs</span><span class="chip">⑂ Fork with permission</span><span class="chip">🗳️ Polls & feedback</span><span class="chip">🎨 Custom HTML pages</span><span class="chip">🔒 Sandboxed games</span></div>
            )}
          </div>
          <a class="cabinet float" href={cur ? `/g/${cur.slug}` : '/explore'} aria-label={cur ? `Now showing: ${cur.title}` : 'Explore games'}>
            <div class="marq">★ NOW SHOWING ★</div>
            <div class="screen">{cur && <Cover g={cur} />}</div>
            <div class="controls">
              <span class="joy" /><b class="cab-title">{cur?.title || ''}</b>
              <span class="abtn"><i /><i /><i /></span>
            </div>
          </a>
        </div>
      </section>

      {feed.length > 3 && (
        <div class="marquee"><div class="marquee-track">
          {[...feed, ...feed].map((a, i) => (
            <a class="marquee-item" key={i} href={activityHref(a)}><Avatar p={a.actor} size="sm" /><b>@{a.actor?.username}</b> {activityText(a)}</a>
          ))}
        </div></div>
      )}

      <div class="wrap">
        <section class="section spotlight">
          <a class="spot-art" href={`/g/${spotlight.slug}?play=1`}><Cover g={spotlight} /><span class="spot-play"><span class="coin">▶ PLAY NOW</span></span></a>
          <div class="spot-body">
            <span class="kicker">🌟 Spotlight</span>
            <h2>{spotlight.title}</h2>
            <p class="muted">{spotlight.tagline}</p>
            {spotlight.description && <p class="small spot-desc">{spotlight.description}</p>}
            <div class="tags">{(spotlight.tags || []).slice(0, 5).map((t) => <a key={t} class="chip" href={`/explore?tag=${encodeURIComponent(t)}`}>#{t}</a>)}</div>
            <div class="row mt">
              <a class="btn yellow" href={`/g/${spotlight.slug}?play=1`}>▶ Play in your browser</a>
              {spotlight.allow_fork && <a class="btn ghost" href={`/g/${spotlight.slug}`}>⑂ Open to remixes</a>}
            </div>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><span class="kicker">Hand-picked</span><h2>Featured</h2></div><a href="/explore?featured=1">See all →</a></div>
          <CardGrid games={show} loading={featured.loading} />
        </section>

        <section class="section">
          <span class="kicker">How it works</span>
          <h2>From prompt to arcade in three moves</h2>
          <div class="steps-3">
            <div class="step"><b>1</b><h3>Make something</h3><p>Prompt it with Claude, Cursor, Codex or anything else. One HTML file is plenty.</p></div>
            <div class="step"><b>2</b><h3>Drop it in</h3><p>Upload a file, a zip or a folder, or point at a GitHub repo. It plays instantly in a safe sandbox.</p></div>
            <div class="step"><b>3</b><h3>Grow it together</h3><p>Players vote in polls, file ideas and bugs, and fork open games into new versions.</p></div>
          </div>
        </section>

        <section class="section">
          <div class="section-head"><div><span class="kicker">🔥 From the community</span><h2>Trending games</h2></div>{community.games.length > 0 && <a href="/explore?sort=hot">More →</a>}</div>
          {community.loading || community.games.length > 0 ? <CardGrid {...community} /> : (
            <div class="first-panel">
              <div>
                <span class="coin" style={{ color: 'var(--lime)' }}>PLAYER 1 SLOT OPEN</span>
                <h3>The shelf is waiting for <span class="idea" key={idea}>{IDEAS[idea % IDEAS.length]}</span>.</h3>
                <p class="muted">Be one of the first creators on ai-games.dev. Early games get featured on the homepage.</p>
                <div class="row"><a class="btn lime" href="/new">＋ Post the first game</a><a class="btn ghost" href="/docs">How to make one</a></div>
              </div>
              <div class="ghost-cards" aria-hidden="true"><i /><i /><i /></div>
            </div>
          )}
        </section>

        <section class="section">
          <div class="section-head"><div><span class="kicker">From the creator of ai-games.dev</span><h2>The Lab: agents, harnesses & tools</h2></div><a href="/lab">Visit the Lab →</a></div>
          <CardGrid {...lab} />
        </section>

        <section class="section">
          <span class="kicker">Built for AI devs</span>
          <h2>A community, not just a game shelf</h2>
          <div class="features mt">
            {[
              ['🚀', 'Post in seconds', 'HTML file, zip, folder or GitHub repo. It plays instantly in a sandbox.', '--pink'],
              ['⑂', 'Fork & remix', 'You choose if your game is open. Forks keep credit and grow a remix tree.', '--cyan'],
              ['🎨', 'Your page, your rules', 'Pick a theme and layout, or go full MySpace with your own HTML, CSS and JS.', '--lime'],
              ['🗳️', 'Polls & roadmaps', 'Players vote on what comes next. Move ideas from planned to shipped.', '--yellow'],
              ['🏆', 'Leaderboards', 'One line, AIGames.submitScore(), gives your game a global high-score table.', '--purple'],
              ['⚡', 'Game jams', 'Host a jam with a theme and a deadline. Everyone ships, everyone plays.', '--orange'],
              ['🐙', 'Show your stack', 'Link your GitHub, the repo, and every tool and model you used.', '--cyan'],
              ['🧩', 'Embed anywhere', 'Every game gets an embed code for your blog, portfolio or Discord.', '--pink'],
            ].map(([i, h, p, c]) => <div class="feature" key={h} style={{ '--c': `var(${c})` }}><span class="ico">{i}</span><h3>{h}</h3><p>{p}</p></div>)}
          </div>
        </section>

        {fresh.games.length > 0 && <section class="section">
          <div class="section-head"><div><span class="kicker">Just landed</span><h2>New on the shelf</h2></div><a href="/explore?sort=new">More →</a></div>
          <CardGrid {...fresh} />
        </section>}

        <section class="section panel final-cta">
          <span class="kicker">Player 2 has entered the game</span>
          <h2>Building games with AI? Come build in public.</h2>
          <p class="muted">Free to join. Share your work, find your people, and you decide who can fork it.</p>
          <div class="row" style={{ justifyContent: 'center' }}><a class="btn lg lime" href="/new">＋ Upload a game</a><a class="btn lg ghost" href="/studio">🎨 Make my page</a></div>
        </section>
      </div>
    </div>
  );
}
