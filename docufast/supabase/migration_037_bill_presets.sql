-- 037: bill presets. Save a bill's services, customer, delivery and note under a name, then start
-- a new bill from it in one tap (regular, similar bills). Additive; same access rules as bills (crm).
create table if not exists public.biz_bill_presets (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  document_type text not null default 'invoice' check (document_type in ('invoice','quotation')),
  data          jsonb not null default '{}'::jsonb,   -- { items, customer, delivery, notes, extra }
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now()
);
create index if not exists biz_bill_presets_name on public.biz_bill_presets (lower(name));
select public.biz_protect('biz_bill_presets', 'crm');
