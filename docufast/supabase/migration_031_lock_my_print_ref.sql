-- Security audit M6 (31 Dec 2026): my_print_ref() needs a signed-in user, so visitors who are not
-- signed in may not call it (the app already treats a refusal as "no print link").
-- is_admin() stays callable: row-level-security rules use it for every visitor and it answers false
-- for anyone who is not an admin.
revoke execute on function public.my_print_ref() from anon, public;
grant execute on function public.my_print_ref() to authenticated;
