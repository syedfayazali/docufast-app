-- 026: Document translation (Arabic to English), with a QR code people can check. Safe to run again.
--
-- * The service is added HIDDEN with no price. Set the price and switch it on in Admin > Services.
-- * translations: one row per translation. The database gives the number (DFT-2026-0001) and the secret
--   QR code. Once issued, nothing on it can be edited: cancel it and make a corrected one instead.
-- * translation_checkers: each admin's own name and signature. An admin can only sign as themselves.
-- * verify_translation(): what the public QR page may see. Never the ID number, birth date or file.

-- ---------- letterhead and stamp (private: the files are in private-files/translation-assets) ----------
create table if not exists public.translation_settings (
  id              text primary key default 'main' check (id = 'main'),
  letterhead_path text,
  stamp_path      text,
  created_date    timestamptz not null default now(),
  updated_date    timestamptz not null default now()
);
insert into public.translation_settings (id) values ('main') on conflict (id) do nothing;
alter table public.translation_settings enable row level security;
drop policy if exists translation_settings_admin on public.translation_settings;
create policy translation_settings_admin on public.translation_settings for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------- who may sign ----------
create table if not exists public.translation_checkers (
  id           uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name         text not null check (char_length(trim(name)) between 3 and 80),
  reads_arabic boolean not null default false,
  signature    text not null check (signature like 'data:image/png;base64,%' and char_length(signature) < 300000),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
alter table public.translation_checkers enable row level security;
drop policy if exists translation_checkers_own on public.translation_checkers;
create policy translation_checkers_own on public.translation_checkers for all to authenticated
  using (id = (select auth.uid()) and (select public.is_admin()))
  with check (id = (select auth.uid()) and (select public.is_admin()));

-- ---------- translations ----------
create sequence if not exists public.translation_no_seq;
revoke all on sequence public.translation_no_seq from public, anon, authenticated;

create table if not exists public.translations (
  id             text primary key default gen_random_uuid()::text,
  application_id text not null references public.applications(id) on delete cascade,
  doc_no         text unique,
  code           text unique,
  doc_type       text not null default 'Saudi Resident ID (Iqama)',
  status         text not null default 'draft' check (status in ('draft','issued','cancelled')),
  data           jsonb not null default '{}'::jsonb,
  checker_name   text,
  reads_arabic   boolean,
  issued_by      uuid,
  issued_at      timestamptz,
  cancelled_at   timestamptz,
  file_path      text,
  created_date   timestamptz not null default now(),
  updated_date   timestamptz not null default now()
);
-- one live translation per order (cancelled ones stay, so their QR says "cancelled")
create unique index if not exists translations_one_live on public.translations (application_id) where status <> 'cancelled';

create or replace function public.translations_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare by_function boolean := coalesce(current_setting('docufast.translation', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.doc_no := 'DFT-' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY') || '-' || lpad(nextval('public.translation_no_seq')::text, 4, '0');
    new.code   := replace(gen_random_uuid()::text, '-', '');
    new.checker_name := null; new.reads_arabic := null; new.issued_by := null;
    new.issued_at := null; new.cancelled_at := null; new.file_path := null;
    return new;
  end if;
  new.updated_date := now();
  if by_function then return new; end if;
  if old.status <> 'draft' then
    raise exception 'This translation is already issued. Cancel it and make a corrected one.';
  end if;
  -- from the app only the draft's contents can change
  new.id := old.id; new.application_id := old.application_id; new.doc_no := old.doc_no; new.code := old.code;
  new.status := old.status; new.checker_name := old.checker_name; new.reads_arabic := old.reads_arabic;
  new.issued_by := old.issued_by; new.issued_at := old.issued_at; new.cancelled_at := old.cancelled_at;
  new.file_path := old.file_path; new.created_date := old.created_date;
  return new;
end $$;
revoke all on function public.translations_guard() from public, anon, authenticated;
drop trigger if exists translations_guard on public.translations;
create trigger translations_guard before insert or update on public.translations
  for each row execute function public.translations_guard();

alter table public.translations enable row level security;
drop policy if exists translations_read on public.translations;
create policy translations_read on public.translations for select to authenticated
  using ((select public.is_admin()) or (status = 'issued' and exists (
    select 1 from public.applications a where a.id = application_id and a.created_by_id = (select auth.uid())::text)));
drop policy if exists translations_insert on public.translations;
create policy translations_insert on public.translations for insert to authenticated with check ((select public.is_admin()));
drop policy if exists translations_update on public.translations;
create policy translations_update on public.translations for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Issue: only for a paid order, only by an admin who saved their own signature, and only with the PDF uploaded.
create or replace function public.issue_translation(p_id text, p_file_path text, p_confirmed boolean)
returns public.translations language plpgsql security definer set search_path = public as $$
declare t public.translations; c public.translation_checkers; r public.translations;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  if p_confirmed is not true then raise exception 'Please confirm that you compared the translation with the document.'; end if;
  select * into t from public.translations where id = p_id for update;
  if not found then raise exception 'Translation not found'; end if;
  if t.status <> 'draft' then raise exception 'This translation is already %.', t.status; end if;
  select * into c from public.translation_checkers where id = auth.uid();
  if not found then raise exception 'Save your name and signature first.'; end if;
  if exists (select 1 from public.applications where id = t.application_id and status in ('Draft','Rejected','Cancelled')) then
    raise exception 'This order is not paid, or it was closed.';
  end if;
  if coalesce(p_file_path, '') not like 'translations/' || t.id || '/%' or not exists (
      select 1 from storage.objects where bucket_id = 'private-files' and name = p_file_path) then
    raise exception 'The PDF was not uploaded. Please try again.';
  end if;
  perform set_config('docufast.translation', 'on', true);
  update public.translations set status = 'issued', file_path = p_file_path, checker_name = trim(c.name),
    reads_arabic = c.reads_arabic, issued_by = auth.uid(), issued_at = now() where id = t.id returning * into r;
  perform set_config('docufast.translation', '', true);
  return r;
end $$;

create or replace function public.cancel_translation(p_id text)
returns public.translations language plpgsql security definer set search_path = public as $$
declare r public.translations;
begin
  if not public.is_admin() then raise exception 'Not allowed'; end if;
  perform set_config('docufast.translation', 'on', true);
  update public.translations set status = 'cancelled', cancelled_at = now()
   where id = p_id and status = 'issued' returning * into r;
  perform set_config('docufast.translation', '', true);
  if r.id is null then raise exception 'Only an issued translation can be cancelled.'; end if;
  return r;
end $$;

-- "RAHIM KHAN" -> "RAH** K***"
create or replace function public.mask_name(p text) returns text
language sql immutable set search_path = public as $$
  select string_agg(case when length(w) > 4 then left(w, 3) || repeat('*', length(w) - 3) else left(w, 1) || repeat('*', greatest(length(w) - 1, 0)) end, ' ' order by i)
  from regexp_split_to_table(trim(coalesce(p, '')), '\s+') with ordinality as x(w, i) where w <> '';
$$;

create or replace function public.verify_translation(p_code text)
returns table (doc_no text, doc_type text, status text, issued_at timestamptz, cancelled_at timestamptz, name_masked text)
language sql stable security definer set search_path = public as $$
  select t.doc_no, t.doc_type, t.status, t.issued_at, t.cancelled_at, public.mask_name(t.data ->> 'name')
  from public.translations t
  where t.code = lower(p_code) and length(p_code) = 32 and t.status in ('issued', 'cancelled');
$$;
revoke all on function public.issue_translation(text, text, boolean), public.cancel_translation(text), public.verify_translation(text), public.mask_name(text) from public, anon, authenticated;
grant execute on function public.issue_translation(text, text, boolean), public.cancel_translation(text) to authenticated;
grant execute on function public.verify_translation(text) to anon, authenticated;

-- ---------- files ----------
drop policy if exists "private-files admin translations" on storage.objects;
create policy "private-files admin translations" on storage.objects for insert to authenticated
  with check (bucket_id = 'private-files' and (storage.foldername(name))[1] in ('translations', 'translation-assets') and (select public.is_admin()));
drop policy if exists "private-files own translation" on storage.objects;
create policy "private-files own translation" on storage.objects for select to authenticated
  using (bucket_id = 'private-files' and (storage.foldername(name))[1] = 'translations' and exists (
    select 1 from public.translations t join public.applications a on a.id = t.application_id
    where t.file_path = storage.objects.name and t.status = 'issued' and a.created_by_id = (select auth.uid())::text));

-- ---------- the service (hidden, no price yet) ----------
insert into public.services (name, category, short_description, description, eligibility, requirements, processing_info,
  service_charge, other_charges, government_fee, appointment_required, display_order, icon, active, is_sample)
select 'Document Translation (Arabic to English)', 'Attestation & Apostille',
  'English translation of your Iqama for passport office use in India.',
  E'We translate your Saudi Resident ID (Iqama) from Arabic to English on the DocuFast India letterhead, with our signature, stamp and a QR code to check it.\n\nThis is a private translation, not a government or sworn translation. Some offices ask for a notary, and Indian embassies abroad ask for their own authorised translator. Please ask your office before you order. The office decides whether to accept it.',
  'Anyone who needs an English translation of an Iqama for an office in India.',
  '["Iqama front side (clear photo or scan)", "Iqama back side (clear photo or scan)"]'::jsonb,
  null, 0, 0, 0, false, 708, 'FileText', false, false
where not exists (select 1 from public.services where name = 'Document Translation (Arabic to English)');
