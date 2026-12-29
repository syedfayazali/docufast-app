-- Home screen looks: festival dates the owner sets in Admin › Home looks, and the on/off switches.
-- The customer app reads them (everyone may read); only admins change them.
create table if not exists public.home_looks (
  id           text primary key check (id in ('snow','newyear','sankranti','eid','bathukamma','diwali')),
  starts_on    date,
  ends_on      date,
  active       boolean not null default true,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);
insert into public.home_looks (id, starts_on, ends_on, active) values
  ('snow',       '2026-12-20', '2026-12-25', true),
  ('newyear',    '2026-12-26', '2027-01-03', true),
  ('sankranti',  '2027-01-12', '2027-01-16', true),
  ('eid',        null, null, true),
  ('bathukamma', null, null, true),
  ('diwali',     null, null, true)
on conflict (id) do nothing;

create table if not exists public.home_look_settings (
  id           text primary key default 'main' check (id = 'main'),
  effects_on   boolean not null default true,   -- master switch for every effect
  weather_on   boolean not null default true,   -- season looks (rain, heat, mist, night) when no festival is on
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
insert into public.home_look_settings (id) values ('main') on conflict (id) do nothing;

do $$
declare t text;
begin
  foreach t in array array['home_looks','home_look_settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_read on public.%I', t, t);
    execute format('create policy %I_read on public.%I for select to anon, authenticated using (true)', t, t);
    execute format('drop policy if exists %I_admin_write on public.%I', t, t);
    execute format('create policy %I_admin_write on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t, t);
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_date()', t, t);
    execute format('drop trigger if exists zz_admin_audit on public.%I', t);
    execute format('create trigger zz_admin_audit after insert or update or delete on public.%I for each row execute function public.admin_audit_log()', t);
  end loop;
end $$;
