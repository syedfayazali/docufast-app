-- 041: delivery tracking. Every scan of a label barcode (docket no. or bill no.) is saved as an event:
-- in_scan (packed at the office), out_scan (handed to a rider, via a delivery register), delivered,
-- returned. Customers see the timeline on /track with the link we send (bill no. + a private key, or
-- the last 4 digits of their phone). No address, phone or amount is ever shown there. Additive.

alter table public.biz_invoices add column if not exists track_key text;
update public.biz_invoices set track_key = substr(md5(gen_random_uuid()::text), 1, 8) where track_key is null;
alter table public.biz_invoices alter column track_key set default substr(md5(gen_random_uuid()::text), 1, 8);

create table if not exists public.biz_delivery_events (
  id           uuid primary key default gen_random_uuid(),
  bill_id      uuid not null references public.biz_invoices(id) on delete cascade,
  event        text not null check (event in ('in_scan','out_scan','delivered','returned')),
  rider_name   text,
  note         text,
  at           timestamptz not null default now(),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create index if not exists biz_delivery_events_bill on public.biz_delivery_events (bill_id, at);
select public.biz_protect('biz_delivery_events', 'crm');

create or replace function public.find_bill_by_code(p_code text) returns public.biz_invoices
language sql stable security definer set search_path = public as $$
  select * from public.biz_invoices
  where document_type = 'invoice' and status <> 'cancelled'
    and (upper(docket_no) = upper(trim(p_code)) or upper(invoice_number) = upper(trim(p_code)))
  order by (upper(docket_no) = upper(trim(p_code))) desc nulls last limit 1
$$;
revoke all on function public.find_bill_by_code(text) from public, anon, authenticated;

-- Staff scan: in_scan / delivered / returned. (Out-scan goes through create_delivery_register.)
create or replace function public.record_delivery_scan(p_code text, p_event text, p_note text default null)
returns json language plpgsql security definer set search_path = public as $$
declare b public.biz_invoices; rider text;
begin
  if not public.staff_can('crm', 'act') then raise exception 'not allowed'; end if;
  if p_event not in ('in_scan','delivered','returned') then raise exception 'Unknown scan'; end if;
  b := public.find_bill_by_code(p_code);
  if b.id is null then raise exception 'No bill with the barcode %', p_code; end if;
  select r.rider_name into rider from public.biz_delivery_registers r where r.id = b.delivery_register_id;
  update public.biz_invoices set delivery_status = case p_event
      when 'in_scan' then case when b.delivery_status in ('out','delivered') then b.delivery_status else 'pending' end
      when 'delivered' then 'delivered' else 'returned' end
    where id = b.id;
  insert into public.biz_delivery_events (bill_id, event, rider_name, note) values (b.id, p_event, case when p_event = 'in_scan' then null else rider end, p_note);
  select * into b from public.biz_invoices where id = b.id;
  return json_build_object('id', b.id, 'invoice_number', b.invoice_number, 'docket_no', b.docket_no, 'customer_name', coalesce(b.customer_company, b.customer_name),
    'customer_phone', b.customer_phone, 'customer_address', b.customer_address, 'delivery_status', b.delivery_status, 'track_key', b.track_key,
    'due', case when b.status = 'paid' then 0 else greatest(0, b.total_amount - coalesce(b.advance_payment, 0)) end);
end $$;
revoke all on function public.record_delivery_scan(text, text, text) from public, anon;
grant execute on function public.record_delivery_scan(text, text, text) to authenticated;

-- Making a register = out-scan: log an out_scan event for every bill handed to the rider.
create or replace function public.create_delivery_register(p_bill_ids uuid[], p_rider_id uuid, p_date date default current_date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yr text := to_char(coalesce(p_date, current_date), 'YYYY');
  r public.biz_riders; v bigint; reg_id uuid; b record;
begin
  if not public.staff_can('crm', 'act') then raise exception 'not allowed'; end if;
  if coalesce(array_length(p_bill_ids, 1), 0) = 0 then raise exception 'Pick at least one bill'; end if;
  select * into r from public.biz_riders where id = p_rider_id;
  if r.id is null then raise exception 'Pick a delivery rider'; end if;

  insert into public.biz_counters (key, value) values ('delivery_register_' || yr, 1)
    on conflict (key) do update set value = public.biz_counters.value + 1 returning value into v;
  insert into public.biz_delivery_registers (register_no, date, rider_id, rider_name, rider_phone, vehicle_no, bill_ids)
    values ('DFI/DR/' || yr || '/' || lpad(v::text, 3, '0'), coalesce(p_date, current_date), r.id, r.name, r.phone, r.vehicle_no, p_bill_ids)
    returning id into reg_id;

  for b in select id, docket_no from public.biz_invoices where id = any(p_bill_ids) order by invoice_number loop
    if b.docket_no is null then
      insert into public.biz_counters (key, value) values ('delivery_docket_' || yr, 1)
        on conflict (key) do update set value = public.biz_counters.value + 1 returning value into v;
      update public.biz_invoices set docket_no = 'DFI/DEL/' || yr || '/' || lpad(v::text, 4, '0') where id = b.id;
    end if;
    update public.biz_invoices set delivery_status = 'out', delivery_register_id = reg_id where id = b.id;
    insert into public.biz_delivery_events (bill_id, event, rider_name) values (b.id, 'out_scan', r.name);
  end loop;
  return reg_id;
end $$;

-- Public tracking: needs the private key from our link, or the last 4 digits of the customer's phone.
create or replace function public.track_delivery(p_code text, p_key text)
returns json language plpgsql stable security definer set search_path = public as $$
declare b public.biz_invoices; k text := trim(coalesce(p_key, ''));
begin
  b := public.find_bill_by_code(p_code);
  if b.id is null or length(k) < 4 or not (k = b.track_key or (length(k) = 4 and right(regexp_replace(coalesce(b.customer_phone, ''), '\D', '', 'g'), 4) = k)) then
    return null;
  end if;
  return json_build_object(
    'invoice_number', b.invoice_number, 'docket_no', b.docket_no, 'date', b.date, 'status', b.delivery_status,
    'name', split_part(trim(coalesce(b.customer_company, b.customer_name, '')), ' ', 1),
    'events', coalesce((select json_agg(json_build_object('event', e.event, 'at', e.at, 'rider', split_part(coalesce(e.rider_name, ''), ' ', 1)) order by e.at)
                        from public.biz_delivery_events e where e.bill_id = b.id), '[]'::json));
end $$;
revoke all on function public.track_delivery(text, text) from public;
grant execute on function public.track_delivery(text, text) to anon, authenticated;
