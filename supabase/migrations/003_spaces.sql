-- Spaces: embeddable blocks on profiles + extra pages per user (additive only)
alter table public.profiles
  add column if not exists blocks jsonb not null default '[]'
    check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 40 and octet_length(blocks::text) <= 60000);
grant update (blocks) on public.profiles to authenticated;

create table if not exists public.space_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,39}$'),
  title text not null check (char_length(title) between 1 and 60),
  position int not null default 0,
  mode text not null default 'blocks' check (mode in ('blocks','custom')),
  theme text check (char_length(theme) <= 30),
  layout text check (layout in ('classic','zine','arcade','minimal')),
  blocks jsonb not null default '[]'
    check (jsonb_typeof(blocks) = 'array' and jsonb_array_length(blocks) <= 40 and octet_length(blocks::text) <= 60000),
  custom_html text check (octet_length(custom_html) <= 150000),
  custom_css text check (octet_length(custom_css) <= 100000),
  custom_js text check (octet_length(custom_js) <= 100000),
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, slug)
);
create index if not exists space_pages_owner_idx on public.space_pages(owner_id, position);
alter table public.space_pages enable row level security;
create policy "space pages readable" on public.space_pages for select
  using ((is_public and exists (select 1 from public.profiles p where p.id = owner_id and not p.is_banned)) or owner_id = auth.uid() or public.is_admin());
create policy "space pages insert own" on public.space_pages for insert with check (owner_id = auth.uid() and public.is_active_user());
create policy "space pages update own" on public.space_pages for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "space pages delete own" on public.space_pages for delete using (owner_id = auth.uid() or public.is_admin());
revoke insert, update on public.space_pages from anon, authenticated;
grant insert (owner_id, slug, title, position, mode, theme, layout, blocks, custom_html, custom_css, custom_js, is_public) on public.space_pages to authenticated;
grant update (slug, title, position, mode, theme, layout, blocks, custom_html, custom_css, custom_js, is_public) on public.space_pages to authenticated;
create trigger space_pages_touch before update on public.space_pages for each row execute function public.touch_updated_at();
create trigger space_pages_rate before insert on public.space_pages for each row execute function public.rate_limit('owner_id', '10', '1 hour');

-- at most 12 extra pages per person
create or replace function public.space_pages_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.space_pages where owner_id = new.owner_id) >= 12 then
    raise exception 'You can have up to 12 extra pages in your Space';
  end if;
  return new;
end $$;
create trigger space_pages_cap before insert on public.space_pages for each row execute function public.space_pages_cap();
revoke execute on function public.space_pages_cap() from public, anon, authenticated;

-- browse Spaces: people with something on their page
create or replace view public.space_cards with (security_invoker = true) as
select p.id, p.username, p.display_name, p.avatar_url, p.banner_url, p.mood, p.theme, p.layout, p.accent, p.custom_enabled,
       jsonb_array_length(p.blocks) as block_count, p.updated_at, p.created_at,
       (select count(*) from public.follows f where f.followee_id = p.id) as followers,
       (select count(*) from public.space_pages s where s.owner_id = p.id and s.is_public) as page_count
from public.profiles p
where not p.is_banned;
