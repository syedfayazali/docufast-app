-- =====================================================================
-- 033: DocuFast Admin suite — staff roles, CRM (from the Base44 "DocuFast Business Suite"), HR.
--
-- Additive only: new tables and functions. Nothing that exists today changes, so the customer app,
-- the WhatsApp/Instagram bots and the print site keep working exactly as before.
--   * Everyone with profiles.role = 'admin' today is an Owner automatically.
--   * Staff get a role in public.staff; what each role may do is in public.staff_roles.perms:
--       { "<section>": "none" | "see" | "act" | "manage" }  (manage > act > see > none)
--   * Every biz_ table is protected by Row Level Security through public.staff_can(section, level).
--   * Employee PAN and bank account numbers live in biz_employee_private: Owner only.
-- Safe to re-run.
-- =====================================================================

-- ---------- roles and staff ------------------------------------------
create table if not exists public.staff_roles (
  id          text primary key,
  name        text not null,
  perms       jsonb not null default '{}'::jsonb,
  limits      jsonb not null default '{}'::jsonb,   -- e.g. {"refund_max": 500, "chats": "assigned"}
  builtin     boolean not null default false,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

create table if not exists public.staff (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  role_id     text not null references public.staff_roles(id),
  active      boolean not null default true,
  employee_id uuid,                                   -- link to biz_employees (HR), optional
  invited_by  uuid,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

insert into public.staff_roles (id, name, perms, limits, builtin) values
 ('owner', 'Owner', '{"*":"manage"}', '{}', true),
 ('manager', 'Manager',
  '{"today":"act","support":"manage","orders":"manage","customers":"manage","network":"manage","money":"act","marketing":"manage","team":"none","setup":"see","crm":"manage","hr":"none"}',
  '{"refund_max":500}', true),
 ('support', 'Support agent',
  '{"today":"see","support":"act","orders":"act","customers":"see","crm":"see"}', '{"chats":"assigned"}', true),
 ('counter', 'Counter',
  '{"today":"see","orders":"act","customers":"act","crm":"act","money":"none"}', '{"bills_only":true}', true),
 ('orderdesk', 'Order desk',
  '{"today":"see","orders":"act","customers":"act","support":"see"}', '{"chats":"own_orders"}', true),
 ('accounts', 'Accounts',
  '{"today":"see","money":"act","orders":"see","crm":"see","hr":"see"}', '{"refund_max":500}', true),
 ('network', 'Network',
  '{"today":"see","network":"manage","orders":"see"}', '{"hide_phone":true}', true),
 ('marketing', 'Marketing',
  '{"today":"see","marketing":"manage","customers":"see"}', '{"hide_phone":true}', true)
on conflict (id) do nothing;

-- Level order: none < see < act < manage
create or replace function public.staff_level(lvl text) returns int
language sql immutable as $$
  select case lvl when 'manage' then 3 when 'act' then 2 when 'see' then 1 else 0 end;
$$;

-- Can the signed-in person do <level> in <section>? Admins (Owners) can do everything.
create or replace function public.staff_can(section text, lvl text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.staff s join public.staff_roles r on r.id = s.role_id
     where s.user_id = auth.uid() and s.active
       and public.staff_level(coalesce(r.perms ->> section, r.perms ->> '*', 'none')) >= public.staff_level(lvl)
  );
$$;

-- What the app needs to draw the sidebar: my role and permissions in one call.
create or replace function public.my_staff_access() returns jsonb
language sql stable security definer set search_path = public as $$
  select case
    when public.is_admin() then jsonb_build_object('role', 'owner', 'name', 'Owner', 'perms', '{"*":"manage"}'::jsonb, 'limits', '{}'::jsonb)
    else (select jsonb_build_object('role', r.id, 'name', r.name, 'perms', r.perms, 'limits', r.limits)
            from public.staff s join public.staff_roles r on r.id = s.role_id
           where s.user_id = auth.uid() and s.active)
  end;
$$;

alter table public.staff_roles enable row level security;
alter table public.staff enable row level security;
drop policy if exists staff_roles_read on public.staff_roles;
create policy staff_roles_read on public.staff_roles for select to authenticated using (public.staff_can('today', 'see'));
drop policy if exists staff_roles_write on public.staff_roles;
create policy staff_roles_write on public.staff_roles for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists staff_read on public.staff;
create policy staff_read on public.staff for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists staff_write on public.staff;
create policy staff_write on public.staff for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- approvals (risky actions wait for the Owner) -------------
create table if not exists public.staff_approvals (
  id          bigint generated always as identity primary key,
  kind        text not null,            -- refund | price_change | payout | export | team
  summary     text not null,
  payload     jsonb not null default '{}'::jsonb,
  asked_by    uuid default auth.uid(),
  status      text not null default 'pending' check (status in ('pending','approved','declined')),
  decided_by  uuid,
  decided_at  timestamptz,
  created_date timestamptz not null default now()
);
alter table public.staff_approvals enable row level security;
create or replace function public.staff_approvals_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then new.decided_by := auth.uid(); new.decided_at := now(); end if;
  -- An approved price change is applied straight away (only the Owner can approve).
  if new.status = 'approved' and old.status = 'pending' and new.kind = 'price_change'
     and new.payload ->> 'table' = 'biz_products' and (new.payload ->> 'id') is not null then
    update public.biz_products set
      price = coalesce((new.payload -> 'patch' ->> 'price')::numeric, price),
      name = coalesce(new.payload -> 'patch' ->> 'name', name),
      gst_rate = coalesce((new.payload -> 'patch' ->> 'gst_rate')::numeric, gst_rate),
      application_fees = coalesce(new.payload -> 'patch' -> 'application_fees', application_fees)
     where id = (new.payload ->> 'id')::uuid;
  end if;
  return new;
end $$;
drop trigger if exists staff_approvals_stamp on public.staff_approvals;
create trigger staff_approvals_stamp before update on public.staff_approvals for each row execute function public.staff_approvals_stamp();
drop policy if exists approvals_read on public.staff_approvals;
create policy approvals_read on public.staff_approvals for select to authenticated using (asked_by = auth.uid() or public.is_admin());
drop policy if exists approvals_ask on public.staff_approvals;
create policy approvals_ask on public.staff_approvals for insert to authenticated with check (public.staff_can('today', 'see') and asked_by = auth.uid() and status = 'pending');
drop policy if exists approvals_decide on public.staff_approvals;
create policy approvals_decide on public.staff_approvals for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------- audit for the new tables (any staff member, not only admins) ---
create or replace function public.biz_audit_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  diff jsonb := '{}'::jsonb;
begin
  if auth.uid() is null then return coalesce(new, old); end if;     -- server imports are not logged row by row
  begin
    if tg_op = 'UPDATE' then
      select coalesce(jsonb_object_agg(k, jsonb_build_object('old', o -> k, 'new', n -> k)), '{}'::jsonb) into diff
        from jsonb_object_keys(n) k
       where (o -> k) is distinct from (n -> k) and k not in ('updated_date');
      if diff = '{}'::jsonb then return new; end if;
    elsif tg_op = 'INSERT' then diff := n - 'pan_number' - 'bank_account_number';
    else diff := o - 'pan_number' - 'bank_account_number';
    end if;
    -- never copy private numbers into the log
    diff := diff - 'pan_number' - 'bank_account_number' - 'ifsc_code';
    insert into public.admin_audit (admin_id, admin_email, table_name, row_id, action, changes)
    values (auth.uid(), (select email from public.profiles where id = auth.uid()), tg_table_name,
            coalesce(n ->> 'id', o ->> 'id'), lower(tg_op), diff);
  exception when others then null;
  end;
  return coalesce(new, old);
end $$;

-- helper to create a biz table's policies + triggers in one go
create or replace function public.biz_protect(tbl text, section text) returns void
language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format('drop policy if exists %I on public.%I', tbl || '_read', tbl);
  execute format('create policy %I on public.%I for select to authenticated using (public.staff_can(%L, ''see''))', tbl || '_read', tbl, section);
  execute format('drop policy if exists %I on public.%I', tbl || '_ins', tbl);
  execute format('create policy %I on public.%I for insert to authenticated with check (public.staff_can(%L, ''act''))', tbl || '_ins', tbl, section);
  execute format('drop policy if exists %I on public.%I', tbl || '_upd', tbl);
  execute format('create policy %I on public.%I for update to authenticated using (public.staff_can(%L, ''act'')) with check (public.staff_can(%L, ''act''))', tbl || '_upd', tbl, section, section);
  execute format('drop policy if exists %I on public.%I', tbl || '_del', tbl);
  execute format('create policy %I on public.%I for delete to authenticated using (public.staff_can(%L, ''manage''))', tbl || '_del', tbl, section);
  execute format('drop trigger if exists %I on public.%I', tbl || '_touch', tbl);
  execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated_date()', tbl || '_touch', tbl);
  execute format('drop trigger if exists %I on public.%I', tbl || '_audit', tbl);
  execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.biz_audit_log()', tbl || '_audit', tbl);
end $$;

-- ---------- CRM -------------------------------------------------------
create table if not exists public.biz_customers (
  id          uuid primary key default gen_random_uuid(),
  legacy_id   text unique,                 -- Base44 id, so the import can be re-run safely
  name        text not null,
  phone       text,
  email       text,
  company     text,
  address     text,
  city        text,
  state       text,
  gst_number  text,
  status      text not null default 'active',
  notes       text,
  profile_id  uuid references public.profiles(id) on delete set null,  -- matched app customer, by phone
  review_note text,                         -- set by the import for possible duplicates; cleared when reviewed
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create index if not exists biz_customers_phone on public.biz_customers (phone);

create table if not exists public.biz_products (
  id          uuid primary key default gen_random_uuid(),
  legacy_id   text unique,
  name        text not null,
  category    text not null default 'other',
  description text,
  price       numeric(12,2) not null default 0,
  unit        text not null default 'service',
  is_service  boolean not null default true,
  stock_quantity numeric(12,2),
  hsn_code    text,
  gst_rate    numeric(5,2) not null default 0,
  application_fees jsonb not null default '[]'::jsonb,   -- [{name, amount}] government fees, no GST
  review_note text,
  status      text not null default 'active',
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

alter table public.biz_customers add column if not exists review_note text;
alter table public.biz_products add column if not exists review_note text;

create table if not exists public.biz_counters (
  key   text primary key,
  value bigint not null
);
alter table public.biz_counters enable row level security;   -- only through next_bill_number()

create table if not exists public.biz_invoices (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  document_type text not null default 'invoice' check (document_type in ('invoice','quotation')),
  invoice_number text not null unique,
  customer_id   uuid references public.biz_customers(id) on delete set null,
  customer_name text,
  customer_phone text,
  customer_email text,
  customer_gst  text,
  customer_address text,
  date          date not null default current_date,
  due_date      date,
  items         jsonb not null default '[]'::jsonb,  -- [{product_id, product_name, size_type, quantity, unit_price, gst_rate, gst_amount, govt_fee, total}]
  subtotal      numeric(12,2) not null default 0,
  total_gst     numeric(12,2) not null default 0,
  govt_fees     numeric(12,2) not null default 0,
  printing_charges numeric(12,2) not null default 0,
  postal_charges numeric(12,2) not null default 0,
  discount      numeric(12,2) not null default 0,
  total_amount  numeric(12,2) not null default 0,
  advance_payment numeric(12,2) not null default 0,
  delivery_through text,
  quotation_validity int,
  status        text not null default 'draft' check (status in ('draft','sent','paid','overdue','cancelled')),
  payment_method text,
  notes         text,
  created_by    uuid default auth.uid(),
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now()
);
create index if not exists biz_invoices_date on public.biz_invoices (date desc);
create index if not exists biz_invoices_customer on public.biz_invoices (customer_id);

-- Next bill number in the existing series: DF-0142, DF-0143… (quotations: QT-0001…)
create or replace function public.next_bill_number(doc text default 'invoice') returns text
language plpgsql security definer set search_path = public as $$
declare k text := case when doc = 'quotation' then 'quotation' else 'invoice' end; v bigint;
begin
  if not public.staff_can('crm', 'act') then raise exception 'not allowed'; end if;
  insert into public.biz_counters (key, value) values (k, 1)
    on conflict (key) do update set value = public.biz_counters.value + 1
    returning value into v;
  return (case when k = 'quotation' then 'QT-' else 'DF-' end) || lpad(v::text, 4, '0');
end $$;

create table if not exists public.biz_shipments (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  dfi_barcode   text,
  tracking_number text,
  courier       text,
  customer_name text,
  customer_phone text,
  invoice_number text,
  status        text not null default 'booked',
  booked_date   date,
  delivered_date date,
  notes         text,
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now()
);

create table if not exists public.biz_expenses (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  title         text not null,
  category      text not null default 'other',
  amount        numeric(12,2) not null,
  date          date not null default current_date,
  payment_method text,
  notes         text,
  receipt_url   text,
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now()
);

create table if not exists public.biz_leads (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  name          text not null,
  phone         text,
  email         text,
  company       text,
  need          text,
  status        text not null default 'new' check (status in ('new','contacted','qualified','proposal','won','lost')),
  value         numeric(12,2),
  source        text,
  notes         text,
  next_follow_up date,
  assigned_to   uuid,
  expected_close_date date,
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now()
);

-- ---------- HR ---------------------------------------------------------
create table if not exists public.biz_employees (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  employee_code text unique,
  name          text not null,
  designation   text,
  department    text,
  joining_date  date,
  phone         text,
  email         text,
  status        text not null default 'active',
  basic_salary  numeric(12,2) not null default 0,
  hra           numeric(12,2) not null default 0,
  conveyance_allowance numeric(12,2) not null default 0,
  medical_allowance numeric(12,2) not null default 0,
  special_allowance numeric(12,2) not null default 0,
  pf_on         boolean not null default false,
  esi_on        boolean not null default false,
  tds           numeric(12,2) not null default 0,
  bank_name     text,
  user_id       uuid references public.profiles(id) on delete set null,   -- their login, for check-in and leave
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now()
);

-- Private numbers: Owner only, never in the audit log.
create table if not exists public.biz_employee_private (
  employee_id   uuid primary key references public.biz_employees(id) on delete cascade,
  pan_number    text,
  bank_account_number text,
  ifsc_code     text,
  updated_date  timestamptz not null default now()
);
alter table public.biz_employee_private enable row level security;
drop policy if exists emp_private_owner on public.biz_employee_private;
create policy emp_private_owner on public.biz_employee_private for all to authenticated using (public.is_admin()) with check (public.is_admin());

create table if not exists public.biz_payslips (
  id            uuid primary key default gen_random_uuid(),
  legacy_id     text unique,
  employee_id   uuid references public.biz_employees(id) on delete set null,
  employee_name text,
  employee_code text,
  period_month  int not null check (period_month between 1 and 12),
  period_year   int not null,
  basic         numeric(12,2) not null default 0,
  hra           numeric(12,2) not null default 0,
  conveyance_allowance numeric(12,2) not null default 0,
  medical_allowance numeric(12,2) not null default 0,
  special_allowance numeric(12,2) not null default 0,
  overtime      numeric(12,2) not null default 0,
  lop_days      numeric(5,1) not null default 0,
  lop_amount    numeric(12,2) not null default 0,
  pf            numeric(12,2) not null default 0,
  esi           numeric(12,2) not null default 0,
  professional_tax numeric(12,2) not null default 0,
  tds           numeric(12,2) not null default 0,
  loan_deduction numeric(12,2) not null default 0,
  gross_earnings numeric(12,2) not null default 0,
  total_deductions numeric(12,2) not null default 0,
  net_pay       numeric(12,2) not null default 0,
  status        text not null default 'draft' check (status in ('draft','approved','paid')),
  pay_date      date,
  notes         text,
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now(),
  unique (employee_id, period_year, period_month)
);

create table if not exists public.biz_attendance (
  id            bigint generated always as identity primary key,
  employee_id   uuid not null references public.biz_employees(id) on delete cascade,
  day           date not null,
  status        text not null check (status in ('P','A','H','L','O')),
  check_in      timestamptz,
  check_out     timestamptz,
  check_in_lat  numeric(9,6),
  check_in_lng  numeric(9,6),
  source        text not null default 'manual',   -- manual | phone | qr
  note          text,
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now(),
  unique (employee_id, day)
);

create table if not exists public.biz_leave_requests (
  id            uuid primary key default gen_random_uuid(),
  employee_id   uuid not null references public.biz_employees(id) on delete cascade,
  leave_type    text not null default 'casual' check (leave_type in ('casual','sick','unpaid')),
  from_day      date not null,
  to_day        date not null,
  reason        text,
  source        text not null default 'admin',    -- admin | staff_app | whatsapp
  status        text not null default 'pending' check (status in ('pending','approved','declined')),
  decided_by    uuid,
  decided_at    timestamptz,
  created_date  timestamptz not null default now(),
  updated_date  timestamptz not null default now(),
  check (to_day >= from_day)
);

-- ---------- protect everything ----------------------------------------
select public.biz_protect('biz_customers', 'crm');
select public.biz_protect('biz_products', 'crm');
select public.biz_protect('biz_invoices', 'crm');
select public.biz_protect('biz_shipments', 'orders');
select public.biz_protect('biz_expenses', 'money');
select public.biz_protect('biz_leads', 'crm');
select public.biz_protect('biz_employees', 'hr');
select public.biz_protect('biz_payslips', 'hr');
select public.biz_protect('biz_attendance', 'hr');
select public.biz_protect('biz_leave_requests', 'hr');

-- Staff see their own employee record, attendance and leave, and can ask for leave themselves.
drop policy if exists biz_employees_self on public.biz_employees;
create policy biz_employees_self on public.biz_employees for select to authenticated using (user_id = auth.uid());
drop policy if exists biz_attendance_self on public.biz_attendance;
create policy biz_attendance_self on public.biz_attendance for select to authenticated
  using (employee_id in (select id from public.biz_employees where user_id = auth.uid()));
drop policy if exists biz_leave_self_read on public.biz_leave_requests;
create policy biz_leave_self_read on public.biz_leave_requests for select to authenticated
  using (employee_id in (select id from public.biz_employees where user_id = auth.uid()));
drop policy if exists biz_leave_self_ask on public.biz_leave_requests;
create policy biz_leave_self_ask on public.biz_leave_requests for insert to authenticated
  with check (status = 'pending' and employee_id in (select id from public.biz_employees where user_id = auth.uid()));
drop policy if exists biz_payslips_self on public.biz_payslips;
create policy biz_payslips_self on public.biz_payslips for select to authenticated
  using (status = 'paid' and employee_id in (select id from public.biz_employees where user_id = auth.uid()));

-- Phone check-in: the server checks the location; staff can't write attendance rows directly.
create or replace function public.staff_check_in(lat numeric, lng numeric) returns text
language plpgsql security definer set search_path = public as $$
declare e uuid; office_lat numeric; office_lng numeric; radius_m numeric := 150; d numeric;
begin
  select id into e from public.biz_employees where user_id = auth.uid() and status = 'active';
  if e is null then raise exception 'You are not set up as an employee yet.'; end if;
  select (value->>'lat')::numeric, (value->>'lng')::numeric, coalesce((value->>'radius_m')::numeric, 150)
    into office_lat, office_lng, radius_m
    from public.wa_settings where key = 'office_location';
  if office_lat is not null then
    d := 6371000 * 2 * asin(sqrt(power(sin(radians(lat - office_lat) / 2), 2)
         + cos(radians(office_lat)) * cos(radians(lat)) * power(sin(radians(lng - office_lng) / 2), 2)));
    if d > radius_m then raise exception 'You are % m from the office. Check in at the office.', round(d); end if;
  end if;
  insert into public.biz_attendance (employee_id, day, status, check_in, check_in_lat, check_in_lng, source)
  values (e, (now() at time zone 'Asia/Kolkata')::date, 'P', now(), lat, lng, 'phone')
  on conflict (employee_id, day) do update set check_in = coalesce(public.biz_attendance.check_in, excluded.check_in), status = 'P', source = 'phone';
  return 'checked_in';
end $$;
revoke all on function public.staff_check_in(numeric, numeric) from public, anon;
grant execute on function public.staff_check_in(numeric, numeric) to authenticated;
revoke all on function public.next_bill_number(text) from public, anon;
grant execute on function public.next_bill_number(text) to authenticated;
revoke all on function public.my_staff_access() from public, anon;
grant execute on function public.my_staff_access() to authenticated;

-- ---------- business settings for bills (name, address, UPI, GSTIN) ----
create table if not exists public.biz_settings (
  key   text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_date timestamptz not null default now()
);
alter table public.biz_settings enable row level security;
drop policy if exists biz_settings_read on public.biz_settings;
create policy biz_settings_read on public.biz_settings for select to authenticated using (public.staff_can('today', 'see'));
drop policy if exists biz_settings_write on public.biz_settings;
create policy biz_settings_write on public.biz_settings for all to authenticated using (public.staff_can('setup', 'manage')) with check (public.staff_can('setup', 'manage'));
insert into public.biz_settings (key, value) values ('business', jsonb_build_object(
  'name', 'DocuFast India', 'tagline', 'Documents Made Easy, Delivered To You.',
  'address', 'SRYN086, B.K. Reddy Colony, Mahabubnagar, Telangana 509001',
  'phone', '83749 68022', 'email', 'docufast.india@gmail.com', 'website', 'docufastindia.com', 'instagram', '@docufast.india',
  'gstin', '', 'upi_id', '', 'state_code', '36'))
on conflict (key) do nothing;

-- ---------- merging duplicates found by the import ----------------------
create or replace function public.biz_merge_customers(keep_id uuid, drop_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.staff_can('crm', 'manage') then raise exception 'not allowed'; end if;
  if keep_id = drop_id then return; end if;
  update public.biz_invoices set customer_id = keep_id where customer_id = drop_id;
  update public.biz_customers k set
    notes = nullif(concat_ws(' · ', k.notes, d.notes), ''),
    email = coalesce(k.email, d.email), address = coalesce(k.address, d.address), gst_number = coalesce(k.gst_number, d.gst_number),
    review_note = null
    from public.biz_customers d where k.id = keep_id and d.id = drop_id;
  delete from public.biz_customers where id = drop_id;
end $$;

create or replace function public.biz_merge_products(keep_id uuid, drop_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.staff_can('crm', 'manage') then raise exception 'not allowed'; end if;
  if keep_id = drop_id then return; end if;
  update public.biz_invoices i set items = (
    select coalesce(jsonb_agg(case when it->>'product_id' = drop_id::text then jsonb_set(it, '{product_id}', to_jsonb(keep_id::text)) else it end), '[]'::jsonb)
      from jsonb_array_elements(i.items) it)
   where i.items @> jsonb_build_array(jsonb_build_object('product_id', drop_id::text));
  update public.biz_products set review_note = null where id = keep_id;
  delete from public.biz_products where id = drop_id;
end $$;
revoke all on function public.biz_merge_customers(uuid, uuid) from public, anon;
revoke all on function public.biz_merge_products(uuid, uuid) from public, anon;
grant execute on function public.biz_merge_customers(uuid, uuid) to authenticated;
grant execute on function public.biz_merge_products(uuid, uuid) to authenticated;
revoke all on function public.biz_protect(text, text) from public, anon, authenticated;
