// Built-in copy of the official showcase. Used when the database can't be reached
// (offline, paused free-tier project, blocked network) so the arcade never looks empty.
const T = '2026-12-01T00:00:00Z';
const base = { kind: 'link', plays: 0, likes_count: 0, forks_count: 0, comments_count: 0, allow_fork: false, allow_download: false,
  allow_community: true, license: 'all-rights', is_official: true, featured: false, forked_from: null, created_at: T, updated_at: T,
  owner_id: null, owner_username: null, status: 'published', aspect: '16:9', entry_path: 'index.html', tools: [], links: [], version: 1, page_mode: 'theme', page_theme: 'neon' };
const g = (o) => ({ ...base, id: 'fallback-' + o.slug, ...o });
export const FALLBACK_GAMES = [
  g({ slug: 'shardfall', title: 'Shardfall', tagline: 'Single-file 3D voxel sandbox RPG with dragons, castles and shader skies.', category: 'game', kind: 'github',
    github_repo: 'CartyChris/Shardfall', github_ref: 'main', entry_path: 'shardfall-v14.html', repo_url: 'https://github.com/CartyChris/Shardfall',
    cover_url: 'https://raw.githubusercontent.com/CartyChris/Shardfall/main/screenshots/V14_GOLDEN_HOUR.jpg', tags: ['voxel', 'rpg', 'sandbox', 'three.js', '3d'],
    engine: 'Three.js', featured: true, allow_fork: true, allow_download: true, license: 'remix-credit',
    description: 'A 3D sandbox survival RPG in one self-contained HTML file built on Three.js: voxel world, crafting, combat, magic, castles, dragons and bosses. V14 "Lumen" adds shader skies, HDR bloom and god-rays, pixel-lit blocks, ogres, mimics and direwolves.',
    controls: 'WASD move · Mouse look · LMB mine/attack · RMB place · Space jump/glide · Shift sprint · 1-8 hotbar · E satchel. Click the canvas to capture the mouse.' }),
  g({ slug: 'web-aios', title: 'Web AIOS', tagline: 'A fully customizable AI agent desktop OS for the web.', category: 'agent', featured: true, external_url: 'https://web-aios.vercel.app',
    repo_url: 'https://github.com/CartyChris/web-aios', tags: ['agents', 'os', 'pwa'], engine: 'TypeScript',
    description: 'A fully customizable AI/agent desktop operating system for the web: 27 apps, 17 selectable OS profiles, 12 AI providers, installable as a PWA.' }),
  g({ slug: 'vibeapp-ai', title: 'VibeApp AI', tagline: 'Describe an app or game and watch it run on a phone simulator.', category: 'tool', featured: true,
    external_url: 'https://github.com/CartyChris/VibeApp-AI', repo_url: 'https://github.com/CartyChris/VibeApp-AI', tags: ['macos', 'game-dev', 'ai'], engine: 'Rust',
    description: 'Native macOS studio: describe an app or game and watch it run on an iPhone or Android simulator. 400+ AI models including local ones, three.js / Godot / Unity / Unreal 3D, Rust and Zig WebAssembly, MCP tools, plug-ins and 23 themes. Rust + Tauri 2.' }),
  g({ slug: 'forge-harness', title: 'Forge Harness', tagline: 'Single-file HTML AI harness.', category: 'agent', external_url: 'https://forge-harness-online.vercel.app', repo_url: 'https://github.com/CartyChris/forge-harness', tags: ['harness', 'agents', 'single-file'], engine: 'HTML' }),
  g({ slug: 'swarm-os', title: 'Swarm OS', category: 'agent', external_url: 'https://swarm-os-tau.vercel.app', repo_url: 'https://github.com/CartyChris/swarm-os-mac', tags: ['agents', 'swarm'], engine: 'HTML' }),
  g({ slug: 'harness-wasm', title: 'Harness WASM', tagline: 'Rust/WASM single-file AI harness.', category: 'agent', external_url: 'https://github.com/CartyChris/harness-wasm', repo_url: 'https://github.com/CartyChris/harness-wasm', tags: ['rust', 'wasm', 'harness'], engine: 'Rust', description: 'Rust/WASM single-file AI harness (Leptos) with an OpenRouter proxy.' }),
  g({ slug: 'vibeharness', title: 'VibeHarness', category: 'agent', external_url: 'https://github.com/CartyChris/VibeHarness', repo_url: 'https://github.com/CartyChris/VibeHarness', tags: ['harness'], engine: 'HTML' }),
  g({ slug: 'glassbox', title: 'Glassbox', category: 'tool', external_url: 'https://glassbox-jet.vercel.app', repo_url: 'https://github.com/CartyChris/glassbox', tags: ['ai'], engine: 'HTML' }),
  g({ slug: 'pulseforge-studio', title: 'PulseForge Studio', category: 'tool', external_url: 'https://pulseforge-studio-app.vercel.app', repo_url: 'https://github.com/CartyChris/PulseForge_Studio', tags: ['studio'], engine: 'TypeScript' }),
  g({ slug: 'omniforge-re', title: 'OmniForge RE', category: 'tool', external_url: 'https://omniforge-re.vercel.app', repo_url: 'https://github.com/CartyChris/omniforge-re', tags: ['ai'], engine: 'TypeScript' }),
  g({ slug: 'next-rs', title: 'Next.RS', tagline: 'Rust-native, Next.js-style React framework in one binary.', category: 'tool', external_url: 'https://github.com/CartyChris/Next.RS', repo_url: 'https://github.com/CartyChris/Next.RS', tags: ['rust', 'framework', 'mcp'], engine: 'Rust',
    description: 'Rust-native, Next.js-style React framework in one binary: SSR, static sites and single offline HTML files. Built-in UI kit with themes (incl. liquid glass), realtime, AI, n8n, and an MCP server for coding agents.' }),
  g({ slug: 'frame', title: 'Frame', tagline: 'Open-source film studio for editable animation, 3D, AI media and sound.', category: 'tool', external_url: 'https://github.com/CartyChris/frame-short-films', repo_url: 'https://github.com/CartyChris/frame-short-films', tags: ['film', 'animation', '3d'], engine: 'TypeScript' }),
  g({ slug: 'app-tester-studio', title: 'App Tester Studio', category: 'tool', external_url: 'https://app-tester-studio-update.vercel.app', repo_url: 'https://github.com/CartyChris/app-tester-studio', tags: ['testing'], engine: 'HTML' }),
  g({ slug: 'eigenstate', title: 'EIGENSTATE', tagline: 'A quantum-mechanically real reasoning app for macOS.', category: 'experiment', external_url: 'https://github.com/CartyChris/eigenstate-app', repo_url: 'https://github.com/CartyChris/eigenstate-app', tags: ['quantum', 'macos', 'rust'], engine: 'Rust',
    description: 'EIGENSTATE: a quantum-mechanically real reasoning app for macOS. Every metaphysical feature is a correct implementation of an actual QM result.' }),
];
export const fallbackBySlug = (slug) => FALLBACK_GAMES.find((x) => x.slug === slug) || null;
