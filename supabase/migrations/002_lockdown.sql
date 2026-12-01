-- trigger + internal functions are never callable over the API
revoke execute on function public.rate_limit(), public.handle_new_user(), public.games_before_insert(), public.games_after_insert(),
  public.games_after_update(), public.games_after_delete(), public.likes_count_trg(), public.follows_trg(), public.posts_before_insert(),
  public.posts_after_insert(), public.poll_votes_trg(), public.upvotes_trg(), public.comments_trg(), public.guestbook_trg(),
  public.touch_updated_at(), public.games_version_bump() from public, anon, authenticated;
-- signed-in only
revoke execute on function public.admin_ban(uuid, boolean), public.admin_moderate_game(uuid, text, boolean),
  public.set_post_status(uuid, text, boolean), public.submit_score(uuid, double precision, text) from public, anon;
grant execute on function public.admin_ban(uuid, boolean), public.admin_moderate_game(uuid, text, boolean),
  public.set_post_status(uuid, text, boolean), public.submit_score(uuid, double precision, text) to authenticated;
