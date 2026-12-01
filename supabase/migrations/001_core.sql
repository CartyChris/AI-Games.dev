-- ai-games.dev core schema
create extension if not exists citext;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username citext unique not null check (username ~ '^[A-Za-z0-9_]{3,24}$'),
  display_name text check (char_length(display_name) <= 50),
  bio text check (char_length(bio) <= 4000),
  avatar_url text check (char_length(avatar_url) <= 600),
  banner_url text check (char_length(banner_url) <= 600),
  mood text check (char_length(mood) <= 80),
  now_playing text check (char_length(now_playing) <= 120),
  location text check (char_length(location) <= 80),
  github_username text check (github_username ~ '^[A-Za-z0-9-]{1,39}$'),
  website text check (char_length(website) <= 300),
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 24),
  theme text not null default 'neon' check (char_length(theme) <= 30),
  layout text not null default 'classic' check (layout in ('classic','zine','arcade','minimal')),
  accent text default '#ff3ea5' check (accent ~ '^#[0-9a-fA-F]{6}$'),
  custom_enabled boolean not null default false,
  custom_html text check (octet_length(custom_html) <= 150000),
  custom_css text check (octet_length(custom_css) <= 100000),
  custom_js text check (octet_length(custom_js) <= 100000),
  top_friends uuid[] not null default '{}' check (cardinality(top_friends) <= 8),
  is_admin boolean not null default false,
  is_banned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- ---------- helpers ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and coalesce((select not is_banned from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end $$;

-- generic per-user rate limiter: rate_limit(author_column, max_rows, interval)
create or replace function public.rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; col text := tg_argv[0]; mx int := tg_argv[1]::int; win interval := tg_argv[2]::interval;
begin
  if public.is_admin() then return new; end if;
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2', tg_table_schema, tg_table_name, col)
    into n using auth.uid(), win;
  if n >= mx then
    raise exception 'Slow down! Rate limit reached (% per %). Try again soon.', mx, win using errcode = 'P0429';
  end if;
  return new;
end $$;

alter table public.profiles enable row level security;
create policy "profiles readable" on public.profiles for select using (true);
create policy "own profile update" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());
create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (username, display_name, bio, avatar_url, banner_url, mood, now_playing, location, github_username, website,
  links, theme, layout, accent, custom_enabled, custom_html, custom_css, custom_js, top_friends) on public.profiles to authenticated;

-- create a profile automatically for every new account
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare base text; candidate text; i int := 0;
begin
  base := regexp_replace(coalesce(new.raw_user_meta_data->>'username', new.raw_user_meta_data->>'user_name',
            split_part(coalesce(new.email,'player'), '@', 1)), '[^A-Za-z0-9_]', '', 'g');
  if char_length(base) < 3 then base := 'player' || base; end if;
  base := left(base, 18);
  candidate := base;
  while exists (select 1 from public.profiles where username = candidate) loop
    i := i + 1; candidate := base || floor(random()*9000+1000)::int::text;
    exit when i > 20;
  end loop;
  insert into public.profiles (id, username, display_name, avatar_url, github_username)
  values (new.id, candidate,
          left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', candidate), 50),
          new.raw_user_meta_data->>'avatar_url',
          case when new.raw_user_meta_data->>'user_name' ~ '^[A-Za-z0-9-]{1,39}$' and new.raw_app_meta_data->>'provider' = 'github'
               then new.raw_user_meta_data->>'user_name' end);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- games ----------
create table public.games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  slug citext unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  title text not null check (char_length(title) between 1 and 80),
  tagline text check (char_length(tagline) <= 140),
  description text check (char_length(description) <= 20000),
  category text not null default 'game' check (category in ('game','agent','tool','experiment')),
  kind text not null default 'upload' check (kind in ('upload','github','link')),
  storage_prefix text check (storage_prefix ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/r[0-9]+$'),
  entry_path text not null default 'index.html' check (entry_path !~ '\.\.' and char_length(entry_path) <= 300),
  github_repo text check (github_repo ~ '^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$'),
  github_ref text default 'main' check (github_ref ~ '^[A-Za-z0-9._/-]{1,100}$'),
  external_url text check (external_url ~ '^https://' and char_length(external_url) <= 500),
  repo_url text check (repo_url ~ '^https://' and char_length(repo_url) <= 500),
  tools jsonb not null default '[]' check (jsonb_typeof(tools) = 'array' and jsonb_array_length(tools) <= 20),
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 20),
  files jsonb not null default '[]' check (jsonb_typeof(files) = 'array' and jsonb_array_length(files) <= 500),
  cover_url text check (char_length(cover_url) <= 600),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  engine text check (char_length(engine) <= 60),
  ai_models text check (char_length(ai_models) <= 200),
  aspect text not null default '16:9' check (aspect in ('16:9','4:3','1:1','9:16','full')),
  controls text check (char_length(controls) <= 2000),
  allow_download boolean not null default false,
  allow_fork boolean not null default true,
  allow_community boolean not null default true,
  license text not null default 'remix-ok' check (license in ('remix-ok','remix-credit','all-rights','mit','cc-by','cc-by-sa','cc0')),
  forked_from uuid references public.games(id) on delete set null,
  root_id uuid references public.games(id) on delete set null,
  version int not null default 1,
  page_mode text not null default 'theme' check (page_mode in ('theme','custom')),
  page_theme text not null default 'neon' check (char_length(page_theme) <= 30),
  page_html text check (octet_length(page_html) <= 150000),
  page_css text check (octet_length(page_css) <= 100000),
  page_js text check (octet_length(page_js) <= 100000),
  status text not null default 'published' check (status in ('draft','published','hidden')),
  is_official boolean not null default false,
  featured boolean not null default false,
  plays int not null default 0,
  likes_count int not null default 0,
  forks_count int not null default 0,
  comments_count int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index games_owner_idx on public.games(owner_id);
create index games_forked_idx on public.games(forked_from);
create index games_root_idx on public.games(root_id);
create index games_tags_idx on public.games using gin(tags);
alter table public.games enable row level security;
create policy "games visible" on public.games for select
  using (status = 'published' or owner_id = auth.uid() or public.is_admin());
create policy "games insert own" on public.games for insert with check (owner_id = auth.uid() and public.is_active_user());
create policy "games update own" on public.games for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "games delete own" on public.games for delete using (owner_id = auth.uid() or public.is_admin());
revoke insert, update on public.games from anon, authenticated;
grant insert (id, owner_id, slug, title, tagline, description, category, kind, storage_prefix, entry_path, github_repo, github_ref,
  external_url, repo_url, tools, links, files, cover_url, tags, engine, ai_models, aspect, controls, allow_download, allow_fork,
  allow_community, license, forked_from, page_mode, page_theme, page_html, page_css, page_js, status) on public.games to authenticated;
grant update (slug, title, tagline, description, category, kind, storage_prefix, entry_path, github_repo, github_ref,
  external_url, repo_url, tools, links, files, cover_url, tags, engine, ai_models, aspect, controls, allow_download, allow_fork,
  allow_community, license, page_mode, page_theme, page_html, page_css, page_js, status) on public.games to authenticated;
create trigger games_touch before update on public.games for each row execute function public.touch_updated_at();
create trigger games_rate before insert on public.games for each row execute function public.rate_limit('owner_id', '15', '1 day');

create or replace function public.games_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare parent public.games;
begin
  if new.forked_from is not null then
    select * into parent from public.games where id = new.forked_from;
    if parent.id is null or parent.status <> 'published' then raise exception 'Original game not found'; end if;
    if not parent.allow_fork and parent.owner_id is distinct from new.owner_id then
      raise exception 'The creator has not opened this game to forks';
    end if;
    new.root_id := coalesce(parent.root_id, parent.id);
  else
    new.root_id := null;
  end if;
  return new;
end $$;
create trigger games_bi before insert on public.games for each row execute function public.games_before_insert();

create or replace function public.games_version_bump() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.storage_prefix is distinct from old.storage_prefix or new.github_ref is distinct from old.github_ref
     or new.entry_path is distinct from old.entry_path then
    new.version := old.version + 1;
  end if;
  return new;
end $$;
create trigger games_version before update on public.games for each row execute function public.games_version_bump();

-- ---------- activity feed (written only by triggers) ----------
create table public.activity (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete cascade,
  verb text not null,
  game_id uuid references public.games(id) on delete cascade,
  post_id uuid,
  target_user_id uuid references public.profiles(id) on delete cascade,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index activity_created_idx on public.activity(created_at desc);
create index activity_target_idx on public.activity(target_user_id, created_at desc);
alter table public.activity enable row level security;
create policy "activity readable" on public.activity for select using (true);
revoke insert, update, delete on public.activity from anon, authenticated;

create or replace function public.log_activity(p_actor uuid, p_verb text, p_game uuid, p_post uuid, p_target uuid, p_meta jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.activity(actor_id, verb, game_id, post_id, target_user_id, meta)
  values (p_actor, p_verb, p_game, p_post, nullif(p_target, p_actor), coalesce(p_meta,'{}'::jsonb));
$$;
revoke execute on function public.log_activity from public, anon, authenticated;

create or replace function public.games_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare parent_owner uuid;
begin
  if new.forked_from is not null then
    update public.games set forks_count = forks_count + 1 where id = new.forked_from returning owner_id into parent_owner;
    perform public.log_activity(new.owner_id, 'forked', new.id, null, parent_owner, jsonb_build_object('from', new.forked_from));
  elsif new.status = 'published' then
    perform public.log_activity(new.owner_id, 'published', new.id, null, null, '{}');
  end if;
  return new;
end $$;
create trigger games_ai after insert on public.games for each row execute function public.games_after_insert();

create or replace function public.games_after_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'published' and new.version > old.version then
    perform public.log_activity(new.owner_id, 'updated', new.id, null, null, jsonb_build_object('version', new.version));
  elsif new.status = 'published' and old.status = 'draft' then
    perform public.log_activity(new.owner_id, 'published', new.id, null, null, '{}');
  end if;
  return new;
end $$;
create trigger games_au after update on public.games for each row execute function public.games_after_update();

create or replace function public.games_after_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.forked_from is not null then
    update public.games set forks_count = greatest(forks_count - 1, 0) where id = old.forked_from;
  end if;
  return old;
end $$;
create trigger games_ad after delete on public.games for each row execute function public.games_after_delete();

-- plays
create or replace function public.record_play(p_game uuid) returns void
language sql security definer set search_path = public as $$
  update public.games set plays = plays + 1 where id = p_game and status = 'published';
$$;
grant execute on function public.record_play to anon, authenticated;

-- ---------- likes & follows ----------
create table public.game_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);
alter table public.game_likes enable row level security;
create policy "likes readable" on public.game_likes for select using (true);
create policy "like own" on public.game_likes for insert with check (user_id = auth.uid() and public.is_active_user());
create policy "unlike own" on public.game_likes for delete using (user_id = auth.uid());

create or replace function public.likes_count_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  if tg_op = 'INSERT' then
    update public.games set likes_count = likes_count + 1 where id = new.game_id returning owner_id into o;
    perform public.log_activity(new.user_id, 'liked', new.game_id, null, o, '{}');
  else
    update public.games set likes_count = greatest(likes_count - 1, 0) where id = old.game_id;
  end if;
  return null;
end $$;
create trigger likes_count after insert or delete on public.game_likes for each row execute function public.likes_count_trg();

create table public.follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followee_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows(followee_id);
alter table public.follows enable row level security;
create policy "follows readable" on public.follows for select using (true);
create policy "follow own" on public.follows for insert with check (follower_id = auth.uid() and public.is_active_user());
create policy "unfollow own" on public.follows for delete using (follower_id = auth.uid());
create or replace function public.follows_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.log_activity(new.follower_id, 'followed', null, null, new.followee_id, '{}'); return null; end $$;
create trigger follows_ai after insert on public.follows for each row execute function public.follows_trg();
create trigger follows_rate before insert on public.follows for each row execute function public.rate_limit('follower_id', '60', '1 hour');

-- ---------- community board: feedback, ideas, bugs, polls, devlogs ----------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('feedback','idea','bug','poll','devlog','question')),
  title text not null check (char_length(title) between 1 and 140),
  body text check (char_length(body) <= 8000),
  status text not null default 'open' check (status in ('open','planned','in_progress','done','declined')),
  pinned boolean not null default false,
  closes_at timestamptz,
  votes_count int not null default 0,
  replies_count int not null default 0,
  created_at timestamptz not null default now()
);
create index posts_game_idx on public.posts(game_id, created_at desc);
alter table public.posts enable row level security;
create policy "posts readable" on public.posts for select using (exists (select 1 from public.games g where g.id = game_id));
create policy "posts insert" on public.posts for insert with check (author_id = auth.uid() and public.is_active_user());
create policy "posts update own" on public.posts for update using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "posts delete" on public.posts for delete using (author_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.games g where g.id = game_id and g.owner_id = auth.uid()));
revoke insert, update on public.posts from anon, authenticated;
grant insert (game_id, author_id, kind, title, body, closes_at) on public.posts to authenticated;
grant update (title, body) on public.posts to authenticated;
create trigger posts_rate before insert on public.posts for each row execute function public.rate_limit('author_id', '20', '1 hour');

create or replace function public.posts_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  select * into g from public.games where id = new.game_id;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.owner_id is distinct from auth.uid() and not public.is_admin() then
    if not g.allow_community then raise exception 'This creator has community posts turned off'; end if;
    if new.kind = 'devlog' then raise exception 'Only the creator can post devlogs'; end if;
  end if;
  return new;
end $$;
create trigger posts_bi before insert on public.posts for each row execute function public.posts_before_insert();

create or replace function public.posts_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare o uuid;
begin
  select owner_id into o from public.games where id = new.game_id;
  perform public.log_activity(new.author_id, 'posted', new.game_id, new.id, o, jsonb_build_object('kind', new.kind, 'title', new.title));
  return null;
end $$;
create trigger posts_ai after insert on public.posts for each row execute function public.posts_after_insert();

-- creator (or admin) moderates status / pins
create or replace function public.set_post_status(p_post uuid, p_status text, p_pinned boolean)
returns void language plpgsql security definer set search_path = public as $$
declare g_owner uuid;
begin
  select g.owner_id into g_owner from public.posts p join public.games g on g.id = p.game_id where p.id = p_post;
  if g_owner is distinct from auth.uid() and not public.is_admin() then raise exception 'Only the game creator can do that'; end if;
  update public.posts set status = coalesce(p_status, status), pinned = coalesce(p_pinned, pinned) where id = p_post;
end $$;
grant execute on function public.set_post_status to authenticated;

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 100),
  position int not null default 0,
  votes_count int not null default 0
);
alter table public.poll_options enable row level security;
create policy "options readable" on public.poll_options for select using (true);
create policy "options by author" on public.poll_options for insert
  with check (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid() and p.kind = 'poll'));
revoke insert, update on public.poll_options from anon, authenticated;
grant insert (post_id, label, position) on public.poll_options to authenticated;

create table public.poll_votes (
  post_id uuid not null references public.posts(id) on delete cascade,
  option_id uuid not null references public.poll_options(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.poll_votes enable row level security;
create policy "votes readable" on public.poll_votes for select using (true);
create policy "vote own" on public.poll_votes for insert with check (user_id = auth.uid() and public.is_active_user());
create policy "unvote own" on public.poll_votes for delete using (user_id = auth.uid());
create or replace function public.poll_votes_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare closes timestamptz;
begin
  if tg_op = 'INSERT' then
    select closes_at into closes from public.posts where id = new.post_id;
    if closes is not null and closes < now() then raise exception 'This poll has closed'; end if;
    if not exists (select 1 from public.poll_options where id = new.option_id and post_id = new.post_id) then
      raise exception 'Invalid option'; end if;
    update public.poll_options set votes_count = votes_count + 1 where id = new.option_id;
    update public.posts set votes_count = votes_count + 1 where id = new.post_id;
    return new;
  else
    update public.poll_options set votes_count = greatest(votes_count - 1, 0) where id = old.option_id;
    update public.posts set votes_count = greatest(votes_count - 1, 0) where id = old.post_id;
    return old;
  end if;
end $$;
create trigger poll_votes_bi before insert on public.poll_votes for each row execute function public.poll_votes_trg();
create trigger poll_votes_ad after delete on public.poll_votes for each row execute function public.poll_votes_trg();

create table public.post_upvotes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (post_id, user_id)
);
alter table public.post_upvotes enable row level security;
create policy "upvotes readable" on public.post_upvotes for select using (true);
create policy "upvote own" on public.post_upvotes for insert with check (user_id = auth.uid() and public.is_active_user());
create policy "un-upvote own" on public.post_upvotes for delete using (user_id = auth.uid());
create or replace function public.upvotes_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select kind from public.posts where id = new.post_id) = 'poll' then raise exception 'Vote on the poll options instead'; end if;
    update public.posts set votes_count = votes_count + 1 where id = new.post_id;
  else update public.posts set votes_count = greatest(votes_count - 1, 0) where id = old.post_id; end if;
  return null;
end $$;
create trigger upvotes_cnt after insert or delete on public.post_upvotes for each row execute function public.upvotes_trg();

-- ---------- comments (on games or on posts) ----------
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid references public.games(id) on delete cascade,
  post_id uuid references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 3000),
  created_at timestamptz not null default now(),
  check ((game_id is not null) <> (post_id is not null))
);
create index comments_game_idx on public.comments(game_id, created_at desc);
create index comments_post_idx on public.comments(post_id, created_at);
alter table public.comments enable row level security;
create policy "comments readable" on public.comments for select using (true);
create policy "comment own" on public.comments for insert with check (author_id = auth.uid() and public.is_active_user());
create policy "comment delete" on public.comments for delete using (author_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.games g where g.id = game_id and g.owner_id = auth.uid()));
revoke update on public.comments from anon, authenticated;
create trigger comments_rate before insert on public.comments for each row execute function public.rate_limit('author_id', '30', '10 minutes');
create or replace function public.comments_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare o uuid; gid uuid;
begin
  if tg_op = 'INSERT' then
    if new.game_id is not null then
      update public.games set comments_count = comments_count + 1 where id = new.game_id returning owner_id into o;
      perform public.log_activity(new.author_id, 'commented', new.game_id, null, o, jsonb_build_object('excerpt', left(new.body, 120)));
    else
      update public.posts set replies_count = replies_count + 1 where id = new.post_id returning author_id, game_id into o, gid;
      perform public.log_activity(new.author_id, 'replied', gid, new.post_id, o, jsonb_build_object('excerpt', left(new.body, 120)));
    end if;
  else
    if old.game_id is not null then update public.games set comments_count = greatest(comments_count-1,0) where id = old.game_id;
    else update public.posts set replies_count = greatest(replies_count-1,0) where id = old.post_id; end if;
  end if;
  return null;
end $$;
create trigger comments_cnt after insert or delete on public.comments for each row execute function public.comments_trg();

-- ---------- guestbook ----------
create table public.guestbook (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index guestbook_profile_idx on public.guestbook(profile_id, created_at desc);
alter table public.guestbook enable row level security;
create policy "guestbook readable" on public.guestbook for select using (true);
create policy "sign guestbook" on public.guestbook for insert with check (author_id = auth.uid() and public.is_active_user());
create policy "guestbook delete" on public.guestbook for delete using (author_id = auth.uid() or profile_id = auth.uid() or public.is_admin());
revoke update on public.guestbook from anon, authenticated;
create trigger guestbook_rate before insert on public.guestbook for each row execute function public.rate_limit('author_id', '10', '10 minutes');
create or replace function public.guestbook_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.log_activity(new.author_id, 'signed_guestbook', null, null, new.profile_id, jsonb_build_object('excerpt', left(new.body,120))); return null; end $$;
create trigger guestbook_ai after insert on public.guestbook for each row execute function public.guestbook_trg();

-- ---------- leaderboards ----------
create table public.scores (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  board text not null default 'default' check (board ~ '^[a-z0-9_-]{1,32}$'),
  score double precision not null,
  created_at timestamptz not null default now()
);
create index scores_board_idx on public.scores(game_id, board, score desc);
alter table public.scores enable row level security;
create policy "scores readable" on public.scores for select using (true);
revoke insert, update, delete on public.scores from anon, authenticated;

create or replace function public.submit_score(p_game uuid, p_score double precision, p_board text default 'default')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_user() then raise exception 'Sign in to post scores'; end if;
  if p_score is null or p_score = 'NaN'::float8 or abs(p_score) > 1e15 then raise exception 'Bad score'; end if;
  if exists (select 1 from public.scores where user_id = auth.uid() and game_id = p_game and created_at > now() - interval '5 seconds') then
    raise exception 'Slow down' using errcode = 'P0429'; end if;
  insert into public.scores(game_id, user_id, board, score) values (p_game, auth.uid(), coalesce(p_board,'default'), p_score);
end $$;
grant execute on function public.submit_score to authenticated;

create or replace function public.leaderboard(p_game uuid, p_board text default 'default', p_limit int default 25)
returns table (user_id uuid, username citext, display_name text, avatar_url text, best double precision, at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.user_id, p.username, p.display_name, p.avatar_url, max(s.score) as best, max(s.created_at)
  from public.scores s join public.profiles p on p.id = s.user_id
  where s.game_id = p_game and s.board = coalesce(p_board,'default') and not p.is_banned
  group by s.user_id, p.username, p.display_name, p.avatar_url
  order by best desc limit least(coalesce(p_limit,25), 100);
$$;
grant execute on function public.leaderboard to anon, authenticated;

-- ---------- game jams ----------
create table public.jams (
  id uuid primary key default gen_random_uuid(),
  slug citext unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
  title text not null check (char_length(title) between 1 and 80),
  theme text check (char_length(theme) <= 120),
  description text check (char_length(description) <= 8000),
  banner_url text,
  host_id uuid references public.profiles(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  created_at timestamptz not null default now()
);
alter table public.jams enable row level security;
create policy "jams readable" on public.jams for select using (true);
create policy "host jam" on public.jams for insert with check (host_id = auth.uid() and public.is_active_user());
create policy "edit own jam" on public.jams for update using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy "delete own jam" on public.jams for delete using (host_id = auth.uid() or public.is_admin());
create trigger jams_rate before insert on public.jams for each row execute function public.rate_limit('host_id', '3', '1 day');

create table public.jam_entries (
  jam_id uuid not null references public.jams(id) on delete cascade,
  game_id uuid not null references public.games(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (jam_id, game_id)
);
alter table public.jam_entries enable row level security;
create policy "entries readable" on public.jam_entries for select using (true);
create policy "enter own game" on public.jam_entries for insert with check (
  exists (select 1 from public.games g where g.id = game_id and g.owner_id = auth.uid())
  and exists (select 1 from public.jams j where j.id = jam_id and now() between j.starts_at and j.ends_at));
create policy "withdraw own game" on public.jam_entries for delete using (
  exists (select 1 from public.games g where g.id = game_id and g.owner_id = auth.uid()));

-- ---------- moderation ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('game','profile','comment','post','guestbook')),
  target_id uuid not null,
  reason text not null check (reason in ('malware','phishing','nsfw','hate','harassment','spam','copyright','other')),
  details text check (char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
create policy "file report" on public.reports for insert with check (reporter_id = auth.uid());
create policy "see reports" on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
create policy "admin resolves" on public.reports for update using (public.is_admin());
revoke update on public.reports from anon;
create trigger reports_rate before insert on public.reports for each row execute function public.rate_limit('reporter_id', '20', '1 day');

create or replace function public.admin_moderate_game(p_game uuid, p_status text, p_featured boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.games set status = coalesce(p_status, status), featured = coalesce(p_featured, featured) where id = p_game;
end $$;
grant execute on function public.admin_moderate_game to authenticated;

create or replace function public.admin_ban(p_user uuid, p_banned boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  update public.profiles set is_banned = p_banned where id = p_user and not is_admin;
  if p_banned then update public.games set status = 'hidden' where owner_id = p_user; end if;
end $$;
grant execute on function public.admin_ban to authenticated;

-- ---------- read helpers ----------
create or replace view public.game_cards with (security_invoker = true) as
select g.id, g.slug, g.title, g.tagline, g.category, g.kind, g.cover_url, g.tags, g.engine, g.plays, g.likes_count,
       g.forks_count, g.comments_count, g.allow_fork, g.allow_download, g.license, g.is_official, g.featured, g.status,
       g.forked_from, g.created_at, g.updated_at, g.owner_id,
       p.username as owner_username, p.display_name as owner_name, p.avatar_url as owner_avatar,
       (g.likes_count * 3 + g.plays * 0.25 + g.forks_count * 6 + g.comments_count * 2 + 4)
         / power(extract(epoch from (now() - g.created_at)) / 3600 + 2, 1.3) as hot
from public.games g left join public.profiles p on p.id = g.owner_id
where g.status = 'published' and coalesce(p.is_banned, false) = false;

create or replace function public.remix_tree(p_game uuid)
returns table (id uuid, parent_id uuid, slug citext, title text, owner_username citext, depth int, cover_url text)
language sql stable security invoker set search_path = public as $$
  with recursive root as (
    select coalesce((select root_id from public.games where id = p_game), p_game) as rid
  ), t as (
    select g.id, g.forked_from as parent_id, g.slug, g.title, g.owner_id, 0 as depth, g.cover_url
    from public.games g, root where g.id = root.rid
    union all
    select g.id, g.forked_from, g.slug, g.title, g.owner_id, t.depth + 1, g.cover_url
    from public.games g join t on g.forked_from = t.id where t.depth < 12 and g.status = 'published'
  )
  select t.id, t.parent_id, t.slug, t.title, p.username, t.depth, t.cover_url
  from t left join public.profiles p on p.id = t.owner_id order by depth, title limit 300;
$$;
grant execute on function public.remix_tree to anon, authenticated;

create or replace function public.profile_stats(p_user uuid)
returns table (games int, plays bigint, likes bigint, forks bigint, followers bigint, following bigint, posts bigint, comments bigint)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.games where owner_id = p_user and status = 'published'),
         (select coalesce(sum(plays),0) from public.games where owner_id = p_user and status = 'published'),
         (select coalesce(sum(likes_count),0) from public.games where owner_id = p_user and status = 'published'),
         (select coalesce(sum(forks_count),0) from public.games where owner_id = p_user and status = 'published'),
         (select count(*) from public.follows where followee_id = p_user),
         (select count(*) from public.follows where follower_id = p_user),
         (select count(*) from public.posts where author_id = p_user),
         (select count(*) from public.comments where author_id = p_user);
$$;
grant execute on function public.profile_stats to anon, authenticated;

create or replace function public.site_stats()
returns table (games bigint, creators bigint, plays bigint, forks bigint)
language sql stable security definer set search_path = public as $$
  select (select count(*) from public.games where status = 'published'),
         (select count(*) from public.profiles),
         (select coalesce(sum(plays),0) from public.games where status = 'published'),
         (select count(*) from public.games where forked_from is not null and status = 'published');
$$;
grant execute on function public.site_stats to anon, authenticated;

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('games', 'games', true, 26214400)
on conflict (id) do update set public = true, file_size_limit = 26214400;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 5242880, array['image/png','image/jpeg','image/gif','image/webp','image/avif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/png','image/jpeg','image/gif','image/webp','image/avif'];

create policy "own folder read" on storage.objects for select to authenticated
  using (bucket_id in ('games','media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own folder insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('games','media') and (storage.foldername(name))[1] = auth.uid()::text and public.is_active_user());
create policy "own folder update" on storage.objects for update to authenticated
  using (bucket_id in ('games','media') and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own folder delete" on storage.objects for delete to authenticated
  using (bucket_id in ('games','media') and (storage.foldername(name))[1] = auth.uid()::text);
