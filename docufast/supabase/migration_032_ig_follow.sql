-- Instagram bot: "please follow us" step (Skip allowed).
-- One small JSON per chat that "menu" and orders never clear:
--   { asked, followed, checked, taps, skipped, after }  (times as ISO strings)
-- The bot saves it on its own, so the chat keeps working if this column is missing.
alter table public.wa_sessions add column if not exists follow jsonb;
