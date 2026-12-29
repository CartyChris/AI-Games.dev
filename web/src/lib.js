import { createClient } from '@supabase/supabase-js';
import { useEffect, useState } from 'preact/hooks';

export const SB_URL = 'https://bxmnfqauxenftmwjtras.supabase.co';
export const SB_KEY = 'sb_publishable_bI-J2d5uAdTLcOsHmdqv3A_fHLTIi3G';
export const PLAY = 'https://ai-games-play.vercel.app';
export const SITE = location.origin;

export const sb = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });

/* ---------- tiny global store ---------- */
const listeners = new Set();
export const state = { session: null, user: null, profile: null, ready: false, unread: 0 };
export function setState(patch) { Object.assign(state, patch); listeners.forEach((l) => l({ ...state })); }
export function useApp() {
  const [s, set] = useState({ ...state });
  useEffect(() => { listeners.add(set); return () => listeners.delete(set); }, []);
  return s;
}

export async function loadProfile() {
  if (!state.user) return setState({ profile: null });
  const { data } = await sb.from('profiles').select('*').eq('id', state.user.id).maybeSingle();
  setState({ profile: data });
  refreshUnread();
  return data;
}
export async function refreshUnread() {
  if (!state.user) return;
  const seen = localStorage.getItem('aig_seen_' + state.user.id) || '1970-01-01';
  const { count } = await sb.from('activity').select('id', { count: 'exact', head: true })
    .eq('target_user_id', state.user.id).gt('created_at', seen);
  setState({ unread: count || 0 });
}
export function markSeen() {
  if (!state.user) return;
  try { localStorage.setItem('aig_seen_' + state.user.id, new Date().toISOString()); } catch {}
  setState({ unread: 0 });
}

sb.auth.onAuthStateChange((_e, session) => {
  const changed = (session?.user?.id || null) !== (state.user?.id || null);
  setState({ session, user: session?.user || null, ready: true });
  if (changed) loadProfile();
});
sb.auth.getSession().then(({ data }) => {
  setState({ session: data.session, user: data.session?.user || null, ready: true });
  loadProfile();
});

/* ---------- router ---------- */
const routeListeners = new Set();
export function navigate(to, { replace = false } = {}) {
  if (to === location.pathname + location.search) return;
  history[replace ? 'replaceState' : 'pushState']({}, '', to);
  routeListeners.forEach((l) => l(location.pathname + location.search));
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}
addEventListener('popstate', () => routeListeners.forEach((l) => l(location.pathname + location.search)));
export function useRoute() {
  const [r, set] = useState(location.pathname + location.search);
  useEffect(() => { routeListeners.add(set); return () => routeListeners.delete(set); }, []);
  return r;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = a.getAttribute('href');
  if (!href || !href.startsWith('/') || href.startsWith('//') || a.target === '_blank' || a.hasAttribute('download')) return;
  e.preventDefault();
  navigate(href);
});
export const query = () => Object.fromEntries(new URLSearchParams(location.search));

/* ---------- formatting ---------- */
export function n(x) {
  x = Number(x || 0);
  if (x >= 1e6) return (x / 1e6).toFixed(x >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (x >= 1e3) return (x / 1e3).toFixed(x >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k';
  return String(x);
}
export function ago(d) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now';
  const u = [[31536000, 'y'], [2592000, 'mo'], [604800, 'w'], [86400, 'd'], [3600, 'h'], [60, 'm']];
  for (const [sec, l] of u) if (s >= sec) return Math.floor(s / sec) + l + ' ago';
  return 'just now';
}
export function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'game';
}
export const isHttps = (u) => /^https:\/\/[^\s]+$/i.test(String(u || '').trim());
export function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } }
export function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/* ---------- player URLs ---------- */
export function playerUrl(g) {
  if (!g) return '';
  if (g.kind === 'upload' && g.storage_prefix) return `${PLAY}/g/${g.storage_prefix}/${encodePath(g.entry_path || 'index.html')}`;
  if (g.kind === 'github' && g.github_repo) return `${PLAY}/gh/${g.id}/${encodePath(g.entry_path || 'index.html')}`;
  return '';
}
export const encodePath = (p) => String(p).split('/').map(encodeURIComponent).join('/');
export const SANDBOX = 'allow-scripts allow-same-origin allow-pointer-lock allow-forms allow-modals allow-popups allow-downloads allow-orientation-lock allow-presentation';
export const PAGE_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-top-navigation-by-user-activation';

/* ---------- toasts ---------- */
const toastL = new Set();
let toastId = 0;
export function toast(msg, kind = 'ok', ms = 3800) {
  const t = { id: ++toastId, msg, kind };
  toastL.forEach((l) => l((arr) => [...arr, t]));
  setTimeout(() => toastL.forEach((l) => l((arr) => arr.filter((x) => x.id !== t.id))), ms);
}
export function useToasts() {
  const [arr, set] = useState([]);
  useEffect(() => { toastL.add(set); return () => toastL.delete(set); }, []);
  return arr;
}
export function errMsg(e) {
  const m = e?.message || String(e || 'Something went wrong');
  if (/duplicate key.*slug/i.test(m)) return 'That URL name is taken. Try another.';
  if (/duplicate key.*username/i.test(m)) return 'That username is taken.';
  if (/JWT|not authenticated|permission denied/i.test(m)) return 'Please sign in first.';
  return m.replace(/^.*?ERROR:\s*/, '');
}
export async function run(fn, okMsg) {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) { console.error(e); toast(errMsg(e), 'err', 5500); return undefined; }
}
export function must({ error, data }) { if (error) throw error; return data; }

/* ---------- arcade sfx (opt-in) ---------- */
let actx = null;
export const sfxOn = () => { try { return localStorage.getItem('aig_sfx') === '1'; } catch { return false; } };
export function setSfx(on) { try { localStorage.setItem('aig_sfx', on ? '1' : '0'); } catch {} if (on) blip('coin'); }
export function blip(kind = 'click') {
  if (!sfxOn()) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime;
    const seq = { click: [[660, .04]], coin: [[988, .08], [1319, .25]], like: [[523, .06], [784, .12]], error: [[200, .15]], up: [[440, .05], [660, .05], [880, .1]] }[kind] || [[660, .04]];
    o.type = 'square'; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(.05, t);
    let at = t; for (const [f, d] of seq) { o.frequency.setValueAtTime(f, at); at += d; }
    g.gain.exponentialRampToValueAtTime(.0001, at); o.start(t); o.stop(at);
  } catch {}
}

/* ---------- confetti & konami ---------- */
export function confetti(count = 80) {
  const colors = ['#ff3ea5', '#29e7ff', '#b6ff3b', '#ffd23f', '#8b5cf6'];
  for (let i = 0; i < count; i++) {
    const d = document.createElement('div');
    d.className = 'confetti';
    d.style.left = Math.random() * 100 + 'vw';
    d.style.background = colors[i % colors.length];
    d.style.animationDuration = 1.6 + Math.random() * 1.8 + 's';
    d.style.animationDelay = Math.random() * .4 + 's';
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 4000);
  }
}
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let kpos = 0;
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input,textarea,select')) return;
  kpos = e.key === KONAMI[kpos] ? kpos + 1 : (e.key === KONAMI[0] ? 1 : 0);
  if (kpos === KONAMI.length) {
    kpos = 0; document.body.classList.toggle('eightbit'); confetti(120); blip('up');
    toast(document.body.classList.contains('eightbit') ? '8-BIT MODE UNLOCKED' : 'Back to HD', 'ach');
  }
});

/* ---------- misc ---------- */
export const CATEGORIES = { game: '🎮 Game', agent: '🤖 AI Agent', tool: '🛠️ Tool', experiment: '🧪 Experiment' };
export const LICENSES = {
  'remix-ok': { label: 'Remix friendly', desc: 'Anyone can fork and remix. Credit is shown automatically.' },
  'remix-credit': { label: 'Remix with credit', desc: 'Forks must keep the credit and link back to the original.' },
  'all-rights': { label: 'All rights reserved', desc: 'Play only. No copying or remixing.' },
  mit: { label: 'MIT', desc: 'Open source, very permissive.' },
  'cc-by': { label: 'CC BY 4.0', desc: 'Share and adapt with attribution.' },
  'cc-by-sa': { label: 'CC BY-SA 4.0', desc: 'Share alike with attribution.' },
  cc0: { label: 'CC0 / Public domain', desc: 'No rights reserved.' },
};
export const TOOL_SUGGESTIONS = ['Claude', 'Claude Code', 'ChatGPT', 'Codex', 'Cursor', 'Gemini', 'Grok', 'DeepSeek', 'Copilot', 'v0', 'Bolt', 'Lovable', 'Replit',
  'Three.js', 'Phaser', 'PixiJS', 'Babylon.js', 'Godot', 'Unity', 'Kaboom', 'p5.js', 'Meshy', 'Suno', 'Midjourney'];
export function title(t) { document.title = t ? `${t} · ai-games.dev` : 'ai-games.dev · The social game-dev network for AI devs'; }
