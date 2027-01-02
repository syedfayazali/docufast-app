-- 040: saved print templates (envelopes, packet labels, letters). Additive; same access rules as bills (crm).
create table if not exists public.biz_print_templates (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('envelope','labels','letter')),
  name         text not null,
  data         jsonb not null default '{}'::jsonb,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create index if not exists biz_print_templates_kind on public.biz_print_templates (kind, lower(name));
select public.biz_protect('biz_print_templates', 'crm');
