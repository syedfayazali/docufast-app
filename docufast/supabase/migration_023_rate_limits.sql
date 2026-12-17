-- Rate limits shared by every server instance (Vercel functions and the WhatsApp/Instagram bots).
-- Only the server (service role) can use them. rate_hit(key, max, window) counts one hit and
-- returns false once the key has gone over max inside its window.
create table if not exists public.rate_limits (
  key text primary key,
  hits int not null default 0,
  reset_at timestamptz not null
);
alter table public.rate_limits enable row level security;

create or replace function public.rate_hit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path to 'public'
as $function$
declare n int;
begin
  insert into public.rate_limits as r (key, hits, reset_at)
  values (left(p_key, 200), 1, now() + make_interval(secs => p_window_seconds))
  on conflict (key) do update set
    hits     = case when r.reset_at < now() then 1 else r.hits + 1 end,
    reset_at = case when r.reset_at < now() then now() + make_interval(secs => p_window_seconds) else r.reset_at end
  returning hits into n;
  if random() < 0.02 then
    delete from public.rate_limits where reset_at < now() - interval '1 day';
  end if;
  return n <= p_max;
end $function$;
revoke all on function public.rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, int, int) to service_role;

-- The contact form can be sent without signing in. Cap it so nobody can flood the team's inbox:
-- at most 30 new messages in any 10 minutes from everyone together.
create or replace function public.support_requests_flood_guard()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if auth.role() in ('anon', 'authenticated') and not public.is_admin() then
    if (select count(*) from public.support_requests where created_date > now() - interval '10 minutes') >= 30 then
      raise exception 'We are getting a lot of messages right now. Please try again in a few minutes.';
    end if;
  end if;
  return new;
end $function$;
drop trigger if exists support_requests_flood_guard on public.support_requests;
create trigger support_requests_flood_guard before insert on public.support_requests
  for each row execute function public.support_requests_flood_guard();
