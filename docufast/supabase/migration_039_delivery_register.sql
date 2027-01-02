-- 039: delivery register. Bills marked "Doorstep delivery" wait in the register; pick some, pick a
-- rider, and one call gives them docket numbers (DFI/DEL/2027/0001…) and a register number
-- (DFI/DR/2027/001…) to print and hand to the rider. Additive; same access rules as bills (crm).

create table if not exists public.biz_riders (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  phone        text,
  vehicle_no   text,
  active       boolean not null default true,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
select public.biz_protect('biz_riders', 'crm');

create table if not exists public.biz_delivery_registers (
  id           uuid primary key default gen_random_uuid(),
  register_no  text not null unique,
  date         date not null default current_date,
  rider_id     uuid references public.biz_riders(id) on delete set null,
  rider_name   text,
  rider_phone  text,
  vehicle_no   text,
  bill_ids     uuid[] not null default '{}',
  status       text not null default 'out' check (status in ('out','closed')),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create index if not exists biz_delivery_registers_date on public.biz_delivery_registers (date desc);
select public.biz_protect('biz_delivery_registers', 'crm');

-- On each bill: null = not in the register (pickup, courier, or bills from before this feature).
alter table public.biz_invoices add column if not exists delivery_status text check (delivery_status in ('pending','out','delivered','returned'));
alter table public.biz_invoices add column if not exists delivery_register_id uuid references public.biz_delivery_registers(id) on delete set null;
alter table public.biz_invoices add column if not exists docket_no text;
create index if not exists biz_invoices_delivery_status on public.biz_invoices (delivery_status) where delivery_status is not null;

-- Today's open doorstep bills join the register (older doorstep bills were delivered already).
update public.biz_invoices set delivery_status = 'pending'
where delivery_through = 'doorstep_delivery' and document_type = 'invoice' and status <> 'cancelled'
  and date >= date '2027-01-02' and delivery_status is null;

create or replace function public.create_delivery_register(p_bill_ids uuid[], p_rider_id uuid, p_date date default current_date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  yr text := to_char(coalesce(p_date, current_date), 'YYYY');
  r public.biz_riders; v bigint; reg_id uuid; b record;
begin
  if not public.staff_can('crm', 'act') then raise exception 'not allowed'; end if;
  if coalesce(array_length(p_bill_ids, 1), 0) = 0 then raise exception 'Pick at least one bill'; end if;
  select * into r from public.biz_riders where id = p_rider_id;
  if r.id is null then raise exception 'Pick a delivery rider'; end if;

  insert into public.biz_counters (key, value) values ('delivery_register_' || yr, 1)
    on conflict (key) do update set value = public.biz_counters.value + 1 returning value into v;
  insert into public.biz_delivery_registers (register_no, date, rider_id, rider_name, rider_phone, vehicle_no, bill_ids)
    values ('DFI/DR/' || yr || '/' || lpad(v::text, 3, '0'), coalesce(p_date, current_date), r.id, r.name, r.phone, r.vehicle_no, p_bill_ids)
    returning id into reg_id;

  for b in select id, docket_no from public.biz_invoices where id = any(p_bill_ids) order by invoice_number loop
    if b.docket_no is null then
      insert into public.biz_counters (key, value) values ('delivery_docket_' || yr, 1)
        on conflict (key) do update set value = public.biz_counters.value + 1 returning value into v;
      update public.biz_invoices set docket_no = 'DFI/DEL/' || yr || '/' || lpad(v::text, 4, '0') where id = b.id;
    end if;
    update public.biz_invoices set delivery_status = 'out', delivery_register_id = reg_id where id = b.id;
  end loop;
  return reg_id;
end $$;
revoke all on function public.create_delivery_register(uuid[], uuid, date) from public, anon;
grant execute on function public.create_delivery_register(uuid[], uuid, date) to authenticated;
