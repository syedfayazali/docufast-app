-- 020: Team chat on the bot's WhatsApp number (Admin › WhatsApp chats).
-- wa_messages: every message to and from the bot number, so the team can read the chat and reply from
--   the same number. dir = 'in' (customer) or 'out' (bot or team); by = 'customer' | 'bot' | 'team'.
-- wa_sessions.paused_until: while it is in the future the bot stays quiet for that customer
--   (set for 2 hours each time the team replies; the customer sending "menu" or the team ends it).
-- Only the server (service role) touches these: RLS on, no policies = no access from the app.
-- Safe to run again.

create table if not exists public.wa_messages (
  id         bigint generated always as identity primary key,
  phone      text not null,
  dir        text not null check (dir in ('in', 'out')),
  body       text not null default '',
  by         text not null default 'bot' check (by in ('customer', 'bot', 'team')),
  created_at timestamptz not null default now()
);
create index if not exists wa_messages_phone_time on public.wa_messages (phone, created_at desc);
alter table public.wa_messages enable row level security;

alter table public.wa_sessions add column if not exists paused_until timestamptz;

-- Old chat lines are not kept for ever: a daily clean-up can run
--   delete from public.wa_messages where created_at < now() - interval '90 days';
