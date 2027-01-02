-- 038: delivery (₹40) and packing & handling (₹25) on delivered bills, free from ₹500 of services.
-- Null = the bill has no such charges (counter pickup, or made before this change). 0 = FREE. Additive.
alter table public.biz_invoices add column if not exists delivery_charge numeric(10,2);
alter table public.biz_invoices add column if not exists packing_charge numeric(10,2);
