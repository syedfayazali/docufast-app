-- 043: DocuFast Pay: direct UPI payments to our HDFC account, confirmed from HDFC's credit e-mails.
-- The customer pays the exact price. The credit e-mail carries amount, sender name, masked sender UPI ID
-- and the UPI reference; we match it to the waiting order using those plus clues the customer's side
-- gives us (which UPI app, the UPI reference our Android app reads back, the last 4 digits of it the
-- customer types, a saved payer). Anything unsure goes to the office. Additive only.

alter table public.payments add column if not exists upi_amount numeric(10,2);
alter table public.payments add column if not exists upi_started_at timestamptz;
alter table public.payments add column if not exists upi_expires_at timestamptz;
alter table public.payments add column if not exists upi_app text;
alter table public.payments add column if not exists upi_payer_name text;
alter table public.payments add column if not exists upi_client_ref text;
alter table public.payments add column if not exists upi_claim4 text;
alter table public.payments add column if not exists upi_claim_tries int not null default 0;
alter table public.payments add column if not exists upi_ref text;
create unique index if not exists payments_upi_ref_key on public.payments (upi_ref) where upi_ref is not null;
create index if not exists payments_upi_wait_idx on public.payments (upi_amount) where status = 'Pending' and upi_amount is not null;

-- Every credit e-mail we accepted, matched or not. One row per UPI reference, ever.
create table if not exists public.upi_credits (
  id uuid primary key default gen_random_uuid(),
  upi_ref text not null unique,
  amount numeric(10,2) not null,
  credited_on text,
  sender text,                      -- the bank's "Sender:" line as is
  sender_name text,
  sender_vpa text,                  -- masked, e.g. ******9022@ptyes
  account_last4 text,
  status text not null default 'unmatched' check (status in ('matched','unmatched','ignored')),
  payment_id text references public.payments(id) on delete set null,
  note text,
  match_info jsonb,
  received_at timestamptz not null default now(),
  matched_at timestamptz
);
alter table public.upi_credits enable row level security;
drop policy if exists "upi_credits admin" on public.upi_credits;
create policy "upi_credits admin" on public.upi_credits for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.upi_credits from anon;

-- Payers we have seen pay for a customer before (name + masked UPI ID), so their next payment matches at once.
create table if not exists public.upi_payers (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  sender_name text,
  sender_vpa text,
  last_used timestamptz not null default now(),
  unique (user_id, sender_vpa, sender_name)
);
alter table public.upi_payers enable row level security;
drop policy if exists "upi_payers admin" on public.upi_payers;
create policy "upi_payers admin" on public.upi_payers for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.upi_payers from anon;

-- Customers may not set or change the UPI fields of their own payment (only the server does).
create or replace function public.payments_before_update()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is not null and not public.is_admin() then
    if old.status <> 'Pending' then
      raise exception 'This payment can no longer be changed';
    end if;
    new.reference           := old.reference;
    new.application_id      := old.application_id;
    new.application_ref     := old.application_ref;
    new.customer_name       := old.customer_name;
    new.customer_email      := old.customer_email;
    new.service_name        := old.service_name;
    new.government_fee      := old.government_fee;
    new.service_charge      := old.service_charge;
    new.other_charges       := old.other_charges;
    new.total               := old.total;
    new.status              := old.status;
    new.razorpay_order_id   := old.razorpay_order_id;
    new.razorpay_payment_id := old.razorpay_payment_id;
    new.paid_at             := old.paid_at;
    new.created_by_id       := old.created_by_id;
    new.created_by          := old.created_by;
    new.created_date        := old.created_date;
    new.upi_amount          := old.upi_amount;
    new.upi_expires_at      := old.upi_expires_at;
    new.upi_ref             := old.upi_ref;
    new.upi_started_at      := old.upi_started_at;
    new.upi_app             := old.upi_app;
    new.upi_payer_name      := old.upi_payer_name;
    new.upi_client_ref      := old.upi_client_ref;
    new.upi_claim4          := old.upi_claim4;
    new.upi_claim_tries     := old.upi_claim_tries;
    new.payment_method      := case when new.payment_proof_uri is not null then 'upi_manual' else old.payment_method end;
  end if;
  return new;
end $function$;

create or replace function public.payments_upi_insert_guard()
returns trigger language plpgsql set search_path to 'public' as $function$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.upi_amount := null; new.upi_expires_at := null; new.upi_ref := null; new.upi_started_at := null;
    new.upi_app := null; new.upi_payer_name := null; new.upi_client_ref := null; new.upi_claim4 := null; new.upi_claim_tries := 0;
  end if;
  return new;
end $function$;
drop trigger if exists payments_upi_bi on public.payments;
create trigger payments_upi_bi before insert on public.payments for each row execute function public.payments_upi_insert_guard();
