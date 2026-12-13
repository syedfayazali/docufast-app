-- 019: Instagram DMs.
-- The same bot answers Instagram DMs. Instagram customers have no phone number, so they are kept as
-- "ig:<Instagram-scoped id>" in wa_sessions.phone and wa_print_refs.phone (no change needed there), and
-- their orders carry source = 'instagram' and form_data.instagram = <id>.
-- ig_links: an Instagram customer can link their WhatsApp by sending "LINK 123456" to the WhatsApp bot
-- from their own phone. That proves the number is theirs, joins their orders in "My orders", and lets
-- order updates reach them on WhatsApp after Instagram's 24-hour reply window.
-- Only the server (service role) touches it: RLS on, no policies = no access from the app.

create table if not exists public.ig_links (
  ig           text primary key,                -- Instagram-scoped id of the customer
  phone        text,                            -- linked WhatsApp number, digits with country code
  code         text unique check (code ~ '^[0-9]{6}$'),
  code_expires timestamptz,
  linked_at    timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists ig_links_phone on public.ig_links (phone);
alter table public.ig_links enable row level security;
