-- =====================================================================
-- DocuFast Delivery (parcels sent via India Post)
-- Run once in Supabase -> SQL Editor. Safe to run again.
--
--   postal_rates     India Post retail rate card (editable by admin)
--   shipments        one booking per row; created by the server only, so the price
--                    is always worked out on the server from postal_rates
--   shipment_events  status history shown to the customer (admins add rows)
-- =====================================================================

-- ---------- rate card ---------------------------------------------------
create table if not exists public.postal_rates (
  id             text primary key default gen_random_uuid()::text,
  service        text not null check (service in ('speed_post_parcel', 'india_post_parcel')),
  zone           text not null check (zone in ('local', 'state', 'metro', 'other')),
  up_to_g        int,                      -- slab ceiling in grams; NULL = "each additional 1 kg above 5 kg"
  rate_inr       numeric(10,2) not null check (rate_inr >= 0),
  effective_from date not null,
  source         text,
  created_date   timestamptz not null default now(),
  unique nulls not distinct (service, zone, up_to_g, effective_from)
);

alter table public.postal_rates enable row level security;
drop policy if exists rates_read on public.postal_rates;
create policy rates_read on public.postal_rates for select to anon, authenticated using (true);
drop policy if exists rates_admin on public.postal_rates;
create policy rates_admin on public.postal_rates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- India Post retail tariffs, effective 01.08.2026 (S.O. 4241(E), Gazette of India, 31.07.2026).
-- Sources: indiapost.gov.in -> Speed Post Parcel (Domestic) and India Post Parcel (Retail). GST extra.
insert into public.postal_rates (service, zone, up_to_g, rate_inr, effective_from, source)
select s, z, g, r, date '2026-08-01', 'India Post retail tariff, S.O. 4241(E)'
from (values
  -- Speed Post Parcel (retail)
  ('speed_post_parcel','local',500,28),  ('speed_post_parcel','state',500,76),  ('speed_post_parcel','metro',500,82),  ('speed_post_parcel','other',500,90),
  ('speed_post_parcel','local',1000,48), ('speed_post_parcel','state',1000,101),('speed_post_parcel','metro',1000,137),('speed_post_parcel','other',1000,143),
  ('speed_post_parcel','local',1500,60), ('speed_post_parcel','state',1500,130),('speed_post_parcel','metro',1500,182),('speed_post_parcel','other',1500,228),
  ('speed_post_parcel','local',2000,87), ('speed_post_parcel','state',2000,178),('speed_post_parcel','metro',2000,254),('speed_post_parcel','other',2000,319),
  ('speed_post_parcel','local',3000,116),('speed_post_parcel','state',3000,243),('speed_post_parcel','metro',3000,355),('speed_post_parcel','other',3000,450),
  ('speed_post_parcel','local',4000,145),('speed_post_parcel','state',4000,298),('speed_post_parcel','metro',4000,441),('speed_post_parcel','other',4000,560),
  ('speed_post_parcel','local',5000,174),('speed_post_parcel','state',5000,361),('speed_post_parcel','metro',5000,539),('speed_post_parcel','other',5000,686),
  ('speed_post_parcel','local',null,35), ('speed_post_parcel','state',null,60), ('speed_post_parcel','metro',null,95), ('speed_post_parcel','other',null,120),
  -- India Post Parcel (retail)
  ('india_post_parcel','local',500,28),  ('india_post_parcel','state',500,65),  ('india_post_parcel','metro',500,70),  ('india_post_parcel','other',500,72),
  ('india_post_parcel','local',1000,48), ('india_post_parcel','state',1000,91), ('india_post_parcel','metro',1000,106),('india_post_parcel','other',1000,114),
  ('india_post_parcel','local',1500,60), ('india_post_parcel','state',1500,117),('india_post_parcel','metro',1500,142),('india_post_parcel','other',1500,171),
  ('india_post_parcel','local',2000,87), ('india_post_parcel','state',2000,160),('india_post_parcel','metro',2000,198),('india_post_parcel','other',2000,239),
  ('india_post_parcel','local',3000,116),('india_post_parcel','state',3000,219),('india_post_parcel','metro',3000,277),('india_post_parcel','other',3000,337),
  ('india_post_parcel','local',4000,145),('india_post_parcel','state',4000,268),('india_post_parcel','metro',4000,344),('india_post_parcel','other',4000,420),
  ('india_post_parcel','local',5000,174),('india_post_parcel','state',5000,324),('india_post_parcel','metro',5000,420),('india_post_parcel','other',5000,515),
  ('india_post_parcel','local',null,30), ('india_post_parcel','state',null,50), ('india_post_parcel','metro',null,70), ('india_post_parcel','other',null,90)
) as t(s, z, g, r)
on conflict do nothing;

-- ---------- shipments ---------------------------------------------------
create sequence if not exists public.shipment_ref_seq start 1001;

create table if not exists public.shipments (
  id                  text primary key default gen_random_uuid()::text,
  reference           text not null unique default ('DF-SHP-' || nextval('public.shipment_ref_seq')),
  created_by_id       text not null,
  customer_name       text,
  customer_email      text,
  -- sender = the customer; receiver = where it goes
  sender_name         text not null check (char_length(sender_name) between 1 and 120),
  sender_phone        text not null check (sender_phone ~ '^[0-9]{10}$'),
  sender_address      text not null check (char_length(sender_address) between 3 and 400),
  sender_pin          text not null check (sender_pin ~ '^[1-9][0-9]{5}$'),
  receiver_name       text not null check (char_length(receiver_name) between 1 and 120),
  receiver_phone      text not null check (receiver_phone ~ '^[0-9]{10}$'),
  receiver_address    text not null check (char_length(receiver_address) between 3 and 400),
  receiver_pin        text not null check (receiver_pin ~ '^[1-9][0-9]{5}$'),
  contents            text not null check (char_length(contents) between 2 and 200),
  declared_value_inr  numeric(12,2) not null default 0 check (declared_value_inr >= 0),
  size_note           text check (size_note is null or char_length(size_note) <= 60),
  declared_weight_g   int not null check (declared_weight_g between 1 and 35000),
  real_weight_g       int check (real_weight_g is null or real_weight_g between 1 and 35000),
  service             text not null check (service in ('speed_post_parcel', 'india_post_parcel')),
  zone                text not null check (zone in ('local', 'state', 'metro', 'other')),
  postage_inr         numeric(10,2) not null check (postage_inr >= 0),
  fee_inr             numeric(10,2) not null check (fee_inr >= 0),
  total_inr           numeric(10,2) not null check (total_inr >= 0),
  topup_inr           numeric(10,2) not null default 0 check (topup_inr >= 0),
  postage_paid_inr    numeric(10,2),        -- what DocuFast actually paid India Post at the counter
  payment_status      text not null default 'Pending' check (payment_status in ('Pending', 'Paid', 'Refunded')),
  razorpay_order_id   text,
  razorpay_payment_id text,
  topup_order_id      text,
  paid_at             timestamptz,
  status              text not null default 'Pending payment' check (status in (
                        'Pending payment', 'Paid', 'Received', 'Top-up due', 'Booked', 'In transit',
                        'Out for delivery', 'Delivered', 'Not delivered', 'Returned', 'Cancelled')),
  tracking_number     text check (tracking_number is null or tracking_number ~ '^[A-Za-z0-9]{8,20}$'),
  admin_note          text check (admin_note is null or char_length(admin_note) <= 1000),
  created_date        timestamptz not null default now(),
  updated_date        timestamptz not null default now()
);
create index if not exists shipments_owner_idx on public.shipments (created_by_id, created_date desc);
create index if not exists shipments_status_idx on public.shipments (status, created_date desc);

create or replace function public.shipments_touch() returns trigger
language plpgsql as $$ begin new.updated_date := now(); return new; end $$;
drop trigger if exists shipments_bu on public.shipments;
create trigger shipments_bu before update on public.shipments
  for each row execute function public.shipments_touch();

alter table public.shipments enable row level security;
-- Customers only read their own; the server (service key) creates and settles rows; admins manage.
drop policy if exists ship_select on public.shipments;
create policy ship_select on public.shipments for select to authenticated
  using (created_by_id = auth.uid()::text or public.is_admin());
drop policy if exists ship_admin_update on public.shipments;
create policy ship_admin_update on public.shipments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- status history ----------------------------------------------
create table if not exists public.shipment_events (
  id            text primary key default gen_random_uuid()::text,
  shipment_id   text not null references public.shipments(id) on delete cascade,
  status        text not null,
  place         text check (place is null or char_length(place) <= 120),
  message       text check (message is null or char_length(message) <= 500),
  notified_at   timestamptz,
  created_by_id text,
  created_date  timestamptz not null default now()
);
create index if not exists shipment_events_idx on public.shipment_events (shipment_id, created_date desc);

-- An admin's event also moves the shipment to that status.
create or replace function public.shipment_events_after_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.shipments set status = new.status
   where id = new.shipment_id
     and new.status in ('Paid','Received','Top-up due','Booked','In transit','Out for delivery',
                        'Delivered','Not delivered','Returned','Cancelled');
  return new;
end $$;
drop trigger if exists shipment_events_ai on public.shipment_events;
create trigger shipment_events_ai after insert on public.shipment_events
  for each row execute function public.shipment_events_after_insert();

create or replace function public.shipment_events_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if not public.is_admin() then raise exception 'Only the team can add updates.'; end if;
    new.created_by_id := auth.uid()::text;
  end if;
  new.notified_at := null;
  return new;
end $$;
drop trigger if exists shipment_events_bi on public.shipment_events;
create trigger shipment_events_bi before insert on public.shipment_events
  for each row execute function public.shipment_events_before_insert();

alter table public.shipment_events enable row level security;
drop policy if exists sev_select on public.shipment_events;
create policy sev_select on public.shipment_events for select to authenticated
  using (public.is_admin() or exists (
    select 1 from public.shipments s where s.id = shipment_id and s.created_by_id = auth.uid()::text));
drop policy if exists sev_insert on public.shipment_events;
create policy sev_insert on public.shipment_events for insert to authenticated
  with check (public.is_admin());
drop policy if exists sev_delete on public.shipment_events;
create policy sev_delete on public.shipment_events for delete to authenticated
  using (public.is_admin());

do $$
begin
  begin alter publication supabase_realtime add table public.shipments; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.shipment_events; exception when duplicate_object then null; end;
end $$;
