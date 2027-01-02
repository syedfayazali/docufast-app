-- 042: jobs for DF Rider. Riders get their DF Rider Gmail here (dfr_id = their DF Rider account), bills
-- handed to a rider are sent to the rider's DF Rider app, and application orders can be given to a rider
-- too (deliver documents, or collect them). The rider's scans (picked up, delivered) come back from the
-- print system and update tracking and the delivery register. Additive.
alter table public.biz_riders add column if not exists email text;
alter table public.biz_riders add column if not exists dfr_id text;
create unique index if not exists biz_riders_email on public.biz_riders (lower(email)) where email is not null;

alter table public.biz_invoices add column if not exists rider_sent_at timestamptz;

alter table public.biz_delivery_events drop constraint if exists biz_delivery_events_event_check;
alter table public.biz_delivery_events add constraint biz_delivery_events_event_check check (event in ('in_scan','out_scan','picked_up','delivered','returned'));

create table if not exists public.biz_app_rider_jobs (
  id             uuid primary key default gen_random_uuid(),
  application_id text not null,
  reference      text not null,
  kind           text not null check (kind in ('app_delivery','app_collect')),
  rider_id       uuid references public.biz_riders(id) on delete set null,
  rider_name     text,
  name           text, phone text, address text,
  status         text not null default 'assigned' check (status in ('assigned','picked_up','delivered','cancelled')),
  picked_at      timestamptz, delivered_at timestamptz,
  created_date   timestamptz not null default now(),
  updated_date   timestamptz not null default now()
);
create index if not exists biz_app_rider_jobs_app on public.biz_app_rider_jobs (application_id, created_date desc);
create index if not exists biz_app_rider_jobs_ref on public.biz_app_rider_jobs (reference);
select public.biz_protect('biz_app_rider_jobs', 'orders');
