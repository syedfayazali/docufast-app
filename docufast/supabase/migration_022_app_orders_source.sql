-- An order made in the app is always an app order. Before this, a signed-in customer could insert an
-- application with source 'whatsapp' and any number in form_data.whatsapp, and DocuFast's WhatsApp
-- number would then send that stranger the receipt and every status update.
-- Orders made by the WhatsApp/Instagram bots use the service role (auth.uid() is null) and admins keep
-- full control, so neither is changed.
create or replace function public.applications_before_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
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
  new.status               := 'Draft';
  if auth.uid() is not null then
    new.created_by_id := auth.uid()::text;
    new.created_by    := (select email from auth.users where id = auth.uid());
    if not public.is_admin() then
      new.source    := 'app';
      new.form_data := coalesce(new.form_data, '{}'::jsonb) - 'whatsapp' - 'instagram';
    end if;
  end if;
  return new;
end $function$;
