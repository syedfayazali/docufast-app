-- 035: business (B2B) customers and bills. Additive.
alter table public.biz_customers add column if not exists customer_type text not null default 'individual' check (customer_type in ('individual','business'));
alter table public.biz_customers add column if not exists payment_terms text;
alter table public.biz_invoices add column if not exists customer_type text not null default 'individual' check (customer_type in ('individual','business'));
alter table public.biz_invoices add column if not exists customer_company text;
alter table public.biz_invoices add column if not exists po_number text;
alter table public.biz_invoices add column if not exists payment_terms text;
update public.biz_customers set customer_type = 'business' where coalesce(company,'') <> '' and customer_type = 'individual';
