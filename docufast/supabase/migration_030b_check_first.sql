-- 030 PART B (run right after the app code that knows the "Checking" status is live):
-- high-value services are checked by our team before the customer pays.
update public.services set pay_after_review = true where coalesce(service_charge, 0) >= 1000;

create or replace function public.applications_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.services%rowtype;
begin
  select * into s from public.services where id = new.service_id and coalesce(active, true);
  if not found then
    raise exception 'Unknown or inactive service';
  end if;
  new.service_name         := s.name;
  new.category             := s.category;
  new.government_fee       := coalesce(s.government_fee, 0);
  new.service_charge       := coalesce(s.service_charge, 0);
  new.other_charges        := coalesce(s.other_charges, 0);
  new.total                := new.service_charge + new.other_charges;
  new.appointment_required := coalesce(s.appointment_required, false);
  -- 'Checking': our team checks first and asks for payment later; otherwise 'Draft' (awaiting payment).
  new.status               := case when coalesce(s.pay_after_review, false) then 'Checking' else 'Draft' end;
  if auth.uid() is not null then
    new.created_by_id := auth.uid()::text;
    new.created_by    := (select email from auth.users where id = auth.uid());
    if not public.is_admin() then
      new.source    := 'app';
      new.form_data := coalesce(new.form_data, '{}'::jsonb) - 'whatsapp' - 'instagram';
    end if;
  end if;
  return new;
end $$;
