-- 033b: tidy-ups from the Supabase security advisor after 033.
alter function public.staff_level(text) set search_path = public;
alter function public.biz_protect(text, text) set search_path = public;
revoke all on function public.biz_audit_log() from public, anon, authenticated;
revoke all on function public.staff_approvals_stamp() from public, anon, authenticated;
revoke all on function public.staff_can(text, text) from public, anon;
grant execute on function public.staff_can(text, text) to authenticated;
