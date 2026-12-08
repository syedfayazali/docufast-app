-- 013: faster row checks + tighter function access (Supabase advisor findings, Dec 2026)
-- 1) RLS: ask "who is signed in / is admin" once per query, not once per row.
do $$
declare r record; q text; c text;
begin
  for r in select tablename, policyname, qual, with_check from pg_policies
           where schemaname = 'public'
             and (coalesce(qual,'') || coalesce(with_check,'')) ~ '(auth\.uid\(\)|is_admin\(\))'
  loop
    q := r.qual; c := r.with_check;
    if q is not null then
      q := replace(replace(q, '(select auth.uid())', 'auth.uid()'), '(SELECT auth.uid() AS uid)', 'auth.uid()');
      q := replace(replace(q, 'auth.uid()', '(select auth.uid())'), 'is_admin()', '(select is_admin())');
      execute format('alter policy %I on public.%I using (%s)', r.policyname, r.tablename, q);
    end if;
    if c is not null then
      c := replace(replace(c, 'auth.uid()', '(select auth.uid())'), 'is_admin()', '(select is_admin())');
      execute format('alter policy %I on public.%I with check (%s)', r.policyname, r.tablename, c);
    end if;
  end loop;
end $$;

-- 2) Trigger functions are not meant to be called through the API (triggers still fire).
revoke execute on function public.application_updates_before_insert() from public, anon, authenticated;
revoke execute on function public.application_updates_before_update() from public, anon, authenticated;
revoke execute on function public.applications_before_insert()        from public, anon, authenticated;
revoke execute on function public.appointments_before_insert()        from public, anon, authenticated;
revoke execute on function public.appointments_before_update()        from public, anon, authenticated;
revoke execute on function public.handle_new_user()                   from public, anon, authenticated;
revoke execute on function public.payments_before_insert()            from public, anon, authenticated;
revoke execute on function public.payments_before_update()            from public, anon, authenticated;
revoke execute on function public.protect_profile_role()              from public, anon, authenticated;
revoke execute on function public.rls_auto_enable()                   from public, anon, authenticated;
revoke execute on function public.shipment_events_after_insert()      from public, anon, authenticated;
revoke execute on function public.shipment_events_before_insert()     from public, anon, authenticated;

-- 3) Fixed search path.
alter function public.shipments_touch()     set search_path = public;
alter function public.touch_updated_date()  set search_path = public;

-- 4) Banner dates: a promotion can start and end by itself.
alter table public.banners add column if not exists starts_at timestamptz;
alter table public.banners add column if not exists ends_at   timestamptz;
