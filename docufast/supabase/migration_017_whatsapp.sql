-- 017: WhatsApp assistant.
-- Conversation state per WhatsApp number, a list of message ids already handled (Meta can resend),
-- where an order came from, and the Razorpay payment link sent on WhatsApp.
-- Only the server (service role) touches the two new tables: RLS on, no policies = no access from the app.

create table if not exists public.wa_sessions (
  phone      text primary key,            -- WhatsApp number with country code, digits only
  name       text,                        -- WhatsApp profile name or the name the customer typed
  lang       text check (lang in ('en','te')),
  state      text not null default 'start',
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.wa_sessions enable row level security;

create table if not exists public.wa_seen (
  message_id text primary key,
  seen_at    timestamptz not null default now()
);
alter table public.wa_seen enable row level security;

alter table public.applications add column if not exists source text not null default 'app';
alter table public.payments     add column if not exists razorpay_link_id text;
create index if not exists applications_customer_mobile_idx on public.applications (customer_mobile);
