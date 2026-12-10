-- WhatsApp printing: links a WhatsApp number to the private reference its print orders carry in the
-- print system (print.docufastindia.com jobs.app_ref), so order updates come back to that chat.
create table if not exists public.wa_print_refs (
  ref text primary key check (ref ~ '^[a-f0-9]{48}$'),
  phone text not null,
  created_at timestamptz not null default now()
);
create index if not exists wa_print_refs_phone on public.wa_print_refs (phone);
alter table public.wa_print_refs enable row level security;   -- server only (service role); no policies
