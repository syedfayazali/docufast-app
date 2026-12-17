-- A log of every change an admin makes from the app (orders, payments, appointments, prices, services,
-- roles, shipments, support messages...). Written by a trigger, so nobody can skip it, and nobody can
-- edit or delete it from the app: admins can only read it. Customer changes and the bots' own server
-- writes are not logged here (the WhatsApp chat log already keeps the team's bot replies).
-- If writing the log ever fails, the admin's change still goes through.
create table if not exists public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  admin_id uuid,
  admin_email text,
  table_name text not null,
  row_id text,
  action text not null,
  changes jsonb not null default '{}'::jsonb
);
alter table public.admin_audit enable row level security;
drop policy if exists admin_audit_read on public.admin_audit;
create policy admin_audit_read on public.admin_audit for select to authenticated using ((select public.is_admin()));
create index if not exists admin_audit_at on public.admin_audit (at desc);
create index if not exists admin_audit_row on public.admin_audit (table_name, row_id);

create or replace function public.admin_audit_log()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  diff jsonb := '{}'::jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    return coalesce(new, old);
  end if;
  begin
    if tg_op = 'UPDATE' then
      select coalesce(jsonb_object_agg(k, jsonb_build_object('old', o -> k, 'new', n -> k)), '{}'::jsonb) into diff
        from jsonb_object_keys(n) k
       where (o -> k) is distinct from (n -> k) and k not in ('updated_date', 'updated_at');
      if diff = '{}'::jsonb then return new; end if;
    elsif tg_op = 'INSERT' then
      diff := n;
    else
      diff := o;
    end if;
    insert into public.admin_audit (admin_id, admin_email, table_name, row_id, action, changes)
    values (auth.uid(), (select email from auth.users where id = auth.uid()), tg_table_name,
            coalesce(n ->> 'id', o ->> 'id'), lower(tg_op), diff);
  exception when others then
    raise warning 'admin_audit: %', sqlerrm;
  end;
  return coalesce(new, old);
end $function$;
revoke all on function public.admin_audit_log() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['application_updates','applications','appointment_settings','appointments','banners',
                           'categories','payments','postal_rates','profiles','services','shipment_events',
                           'shipments','support_requests'] loop
    execute format('drop trigger if exists zz_admin_audit on public.%I', t);
    execute format('create trigger zz_admin_audit after insert or update or delete on public.%I
                    for each row execute function public.admin_audit_log()', t);
  end loop;
end $$;
