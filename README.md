# ai-games.dev

An arcade for AI-made games: play in the browser, post your own, fork & remix with permission, run polls and feedback boards, and build a MySpace-style page with themes or your own HTML/CSS/JS.

## Layout

| Folder | What | Deploy |
| --- | --- | --- |
| `web/` | Main site (Preact + esbuild SPA, Supabase auth/db/storage) | Vercel project, root `web`, builds with `npm run build` → `dist` |
| `play/` | Sandboxed game & custom-page server (Vercel edge functions) on a **separate domain** | Vercel project, root `play`, no build |
| `supabase/` | Database schema, RLS policies, seed data | Applied to Supabase project `bxmnfqauxenftmwjtras` |

## Security model

* User games and custom pages are never served from the main origin. They load from the `play` origin inside sandboxed iframes, so they can't read the main site's session.
* Supabase row-level security on every table; column-level grants stop users from editing counters, `is_official`, `featured`, `is_admin` and `is_banned`.
* Per-user rate limits on games, posts, comments, guestbook, follows, jams and reports.
* Reports queue and admin tools at `/admin` (for profiles with `is_admin = true`).

## Local dev

```
cd web && npm install && npm run dev   # watches into web/dist
npx serve -s web/dist                  # any static server with SPA fallback
```

The Game SDK (`play/sdk.js`) is injected into every hosted game: `AIGames.submitScore(n)`, `AIGames.achievement(name)`, `AIGames.save/load`.
