# RESUME: ai-games.dev

Durable copy: /mnt/project-files/ai-games-dev (run ./sync.sh from the working copy to refresh it).
Git history: /mnt/project-files/ai-games-dev.bundle (`git clone ai-games-dev.bundle aigd`).

## State (2026-12-29)
- v1 site complete (web/ Preact+esbuild SPA, play/ sandboxed game server, supabase/ schema). Builds with `cd web && npm i && npm run build`.
- Launch polish pass: new home page (src/pages/home.jsx: spotlight, how-it-works, first-creator panel, Lab row),
  offline fallback showcase (src/fallback.js) so the site never renders empty, OG image, app icons, manifest, robots, sitemap, mobile CSS.
- Supabase project bxmnfqauxenftmwjtras was paused since ~Dec 8; restore requested Dec 29.
- Blockers: Vercel team CloudOps-Game-Time refuses project creation (403); GitHub refuses repo creation (403). Chris must create
  empty repo CartyChris/AI-Games.dev or reconnect Vercel with create rights.
- Domain: wait for Chris's yes before pointing ai-games.dev anywhere.

## Next
1. Push to github.com/CartyChris/AI-Games.dev (public, Chris chose to keep it public Dec 29). Then import two Vercel projects (root web, root play).
2. If play project URL != ai-games-play.vercel.app, update PLAY in web/src/lib.js, web/vercel.json frame-src, play/api/page.js, play/preview.html.
3. Supabase Auth URL config, make Chris admin, assign official games to his profile.

## Spaces (Dec 29, commit 30f3525)
- Migration 003_spaces.sql applied to Supabase: profiles.blocks (jsonb, <=40), space_pages table (<=12 per user, RLS, column grants, rate limit 10/hour), space_cards view.
- Security tests (rolled back) all passed: own-only insert/update/delete, owner_id not updatable, private pages hidden from others and anon, block and slug checks, rate limit, 12-page cap, is_admin still blocked.
- Web: /spaces browse, /u/:name/:page pages, Studio "Your Space" block editor (paste a link) and "More pages" manager. Blocks rendered by compose.js (blocksHtml) with an allow-list of players (YouTube nocookie, Vimeo, Twitch, Spotify, SoundCloud, CodePen); everything else is a link card.
- Play: /s/:name/:page serves custom-code pages sandboxed. Tags {{blocks}}, {{pages}}, {{page_title}}.
- web/vercel.json frame-src now allows those players.
