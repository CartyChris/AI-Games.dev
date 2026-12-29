import { render } from 'preact';
import { useEffect } from 'preact/hooks';
import { useRoute, useApp, refreshUnread, navigate } from './lib.js';
import { Nav, Footer, Toasts } from './components.jsx';
import { Explore, Lab, RandomGame } from './pages/browse.jsx';
import { Home } from './pages/home.jsx';
import { GamePage, EmbedPage } from './pages/game.jsx';
import { Editor } from './pages/editor.jsx';
import { ProfilePage, Studio } from './pages/profile.jsx';
import { Community, Jams, JamPage } from './pages/community.jsx';
import { Spaces, SpacePage } from './pages/spaces.jsx';
import { SignIn, Docs, Rules, About, Admin, NotFound } from './pages/info.jsx';

const routes = [
  [/^\/$/, () => <Home />],
  [/^\/explore$/, (m, r) => <Explore route={r} />],
  [/^\/lab$/, () => <Lab />],
  [/^\/random$/, () => <RandomGame />],
  [/^\/new$/, () => <Editor />],
  [/^\/g\/([a-z0-9-]+)\/edit$/, (m) => <Editor slug={m[1]} />],
  [/^\/g\/([a-z0-9-]+)$/, (m, r) => <GamePage slug={m[1]} route={r} />],
  [/^\/u\/([A-Za-z0-9_]+)$/, (m) => <ProfilePage username={m[1]} />],
  [/^\/u\/([A-Za-z0-9_]+)\/([a-z0-9][a-z0-9-]{0,39})$/, (m) => <SpacePage username={m[1]} slug={m[2]} />],
  [/^\/spaces$/, () => <Spaces />],
  [/^\/me$/, () => <Me />],
  [/^\/studio$/, () => <Studio />],
  [/^\/community$/, () => <Community />],
  [/^\/jams$/, () => <Jams />],
  [/^\/jams\/([a-z0-9-]+)$/, (m) => <JamPage slug={m[1]} />],
  [/^\/signin$/, () => <SignIn />],
  [/^\/docs$/, () => <Docs />],
  [/^\/rules$/, () => <Rules />],
  [/^\/about$/, () => <About />],
  [/^\/admin$/, () => <Admin />],
];

function Me() {
  const app = useApp();
  useEffect(() => { if (app.ready) navigate(app.profile ? `/u/${app.profile.username}` : '/signin?next=/me', { replace: true }); }, [app.ready, app.profile]);
  return null;
}

function App() {
  const route = useRoute();
  const path = route.split('?')[0].replace(/\/+$/, '') || '/';
  useEffect(() => { const t = setInterval(refreshUnread, 60000); return () => clearInterval(t); }, []);
  const embed = path.match(/^\/embed\/([a-z0-9-]+)$/);
  if (embed) return <EmbedPage slug={embed[1]} />;
  let page = <NotFound />;
  for (const [re, fn] of routes) { const m = path.match(re); if (m) { page = fn(m, route); break; } }
  return (
    <>
      <Nav route={path} />
      <main key={path}>{page}</main>
      <Footer />
      <Toasts />
    </>
  );
}

render(<App />, document.getElementById('app'));
