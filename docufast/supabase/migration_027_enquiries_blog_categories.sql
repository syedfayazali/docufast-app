-- 027 (applied 28 Dec 2026): categories get a Telugu name and a short line so the app, website and bots
-- read categories from one table; website enquiries and blog move from the paused docufast-blog project.
alter table public.categories add column if not exists name_te text;
alter table public.categories add column if not exists blurb text;

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  phone text not null check (char_length(phone) between 8 and 20),
  email text check (email is null or char_length(email) <= 150),
  service text check (service is null or char_length(service) <= 100),
  message text check (message is null or char_length(message) <= 2000),
  source text not null default 'website' check (char_length(source) <= 30),
  status text not null default 'new' check (status in ('new','called','done','spam')),
  note text check (note is null or char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
alter table public.enquiries enable row level security;
grant insert on public.enquiries to anon, authenticated;
grant select, update, delete on public.enquiries to authenticated;
create policy enquiries_insert on public.enquiries for insert to anon, authenticated with check (status = 'new' and note is null);
create policy enquiries_admin_read on public.enquiries for select to authenticated using ((select public.is_admin()));
create policy enquiries_admin_update on public.enquiries for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy enquiries_admin_delete on public.enquiries for delete to authenticated using ((select public.is_admin()));
create index if not exists enquiries_created_idx on public.enquiries (created_at desc);

create table if not exists public.blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 200),
  tag text not null default 'General' check (char_length(tag) <= 40),
  excerpt text not null check (char_length(excerpt) <= 500),
  content text check (content is null or char_length(content) <= 50000),
  author text not null default 'DocuFast India',
  published boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.blog_posts enable row level security;
grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;
create policy blog_read on public.blog_posts for select to anon, authenticated using (published = true or (select public.is_admin()));
create policy blog_admin_write on public.blog_posts for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

-- 028 (applied 28 Dec 2026): ask for the customer's address only where we post or return something.
alter table public.services add column if not exists needs_address boolean not null default false;
update public.services set needs_address = true
where name ilike '%PVC%'
   or (category = 'Abroad & NRI Services' and (name ilike '%attestation%' or name ilike '%apostille%') and name not ilike 'Notary%');

-- 029 (applied 28 Dec 2026): My Documents (user_documents, backfilled from applications) and admin push history (push_campaigns).
-- See the Supabase migration "my_documents_and_push_campaigns" for the full statement.

-- 030 (applied 28 Dec 2026): My Documents holds only documents the customer saves (source 'upload' in their
-- my-documents folder); issued translations are listed from public.translations. Application files stay with applications.
delete from public.user_documents where source = 'application';

-- 031 (applied 28 Dec 2026, "harden_my_documents_privacy"): staff can read a customer's my-documents file only
-- when it is attached to one of that customer's applications; staff can't delete my-documents files; the My
-- Documents list is owner-only; max 100 saved documents per account; trigger-only function not callable via API.

-- 032 (28 Dec 2026): Updates — opportunities (jobs, scholarships, exams, schemes) + user_prefs,
-- push_campaigns.audience allows 'match'. Applied in Supabase as opportunities_and_user_prefs
-- and push_campaigns_match_audience.
