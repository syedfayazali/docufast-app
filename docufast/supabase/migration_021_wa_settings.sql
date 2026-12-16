-- WhatsApp bot settings it keeps by itself (the business account id from Meta's webhooks, the id of the
-- print options form it published). Only the server (service role) reads or writes it.
create table if not exists public.wa_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.wa_settings enable row level security;
