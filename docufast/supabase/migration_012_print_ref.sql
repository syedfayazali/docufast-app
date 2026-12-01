-- Private reference that links a user's print orders on print.docufastindia.com to their account.
-- Applied on 2026-12-01. Safe to run again.
create table if not exists public.print_refs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ref text not null unique default (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  created_date timestamptz not null default now()
);
alter table public.print_refs enable row level security;
drop policy if exists print_refs_own on public.print_refs;
create policy print_refs_own on public.print_refs for select to authenticated using (user_id = auth.uid());

-- Returns the caller's reference, creating it the first time. Users cannot set or change it.
create or replace function public.my_print_ref() returns text
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  if auth.uid() is null then return null; end if;
  insert into public.print_refs (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select ref into r from public.print_refs where user_id = auth.uid();
  return r;
end $$;
revoke all on function public.my_print_ref() from public, anon;
grant execute on function public.my_print_ref() to authenticated;
