-- Home looks you can change from Admin › Home looks: any festival (name, badge, effect, dates),
-- a look picked for everyone (optionally until a date), the season looks' lines and the greetings.
alter table public.home_looks drop constraint if exists home_looks_id_check;
alter table public.home_looks add constraint home_looks_id_check check (id ~ '^[a-z0-9-]{2,40}$');
alter table public.home_looks add column if not exists name   text check (name is null or char_length(name) <= 40);
alter table public.home_looks add column if not exists badge  text check (badge is null or char_length(badge) <= 40);
alter table public.home_looks add column if not exists effect text check (effect is null or effect in
  ('none','snow','newyear','sankranti','eid','bathukamma','diwali','sunny','rain','mist','night'));
alter table public.home_looks add column if not exists sort   int not null default 100;
update public.home_looks set
  name   = coalesce(name, case id when 'snow' then 'Christmas' when 'newyear' then 'New Year' when 'sankranti' then 'Sankranti'
                               when 'eid' then 'Eid' when 'bathukamma' then 'Bathukamma' when 'diwali' then 'Diwali' end),
  badge  = coalesce(badge, case id when 'snow' then 'Merry Christmas' when 'newyear' then 'Happy New Year' when 'sankranti' then 'Happy Sankranti'
                               when 'eid' then 'Eid Mubarak' when 'bathukamma' then 'Happy Bathukamma' when 'diwali' then 'Happy Diwali' end),
  effect = coalesce(effect, id),
  sort   = case id when 'snow' then 10 when 'newyear' then 20 when 'sankranti' then 30 when 'eid' then 40 when 'bathukamma' then 50 when 'diwali' then 60 else sort end
where id in ('snow','newyear','sankranti','eid','bathukamma','diwali');

alter table public.home_look_settings add column if not exists forced_look  text check (forced_look is null or forced_look ~ '^(off|season:(sunny|rain|mist|night)|festival:[a-z0-9-]{2,40})$');
alter table public.home_look_settings add column if not exists forced_until date;
alter table public.home_look_settings add column if not exists seasons   jsonb not null default '{}'::jsonb;
alter table public.home_look_settings add column if not exists greetings jsonb not null default '{}'::jsonb;
