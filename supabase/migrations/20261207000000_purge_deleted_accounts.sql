-- Account deletion, server side (launch blocker, build-plan.md).
--
-- In the app, "Delete account" removes the user's data at once and stamps
-- `deletion_requested_at` on their sign-in (src/lib/account.ts). The app promises the sign-in
-- itself is deleted within 30 days. This job does that every night: it deletes the auth user,
-- and every table that references auth.users with ON DELETE CASCADE goes with it.

create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.purge_deleted_accounts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  delete from auth.users
  where raw_user_meta_data ? 'deletion_requested_at'
    and (raw_user_meta_data ->> 'deletion_requested_at') ~ '^\d{4}-\d{2}-\d{2}'
    and (raw_user_meta_data ->> 'deletion_requested_at')::timestamptz < now() - interval '30 days';
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.purge_deleted_accounts() from public, anon, authenticated;

-- Every night at 03:17 UTC.
select cron.schedule('purge-deleted-accounts', '17 3 * * *', $$select public.purge_deleted_accounts()$$);

-- Security advisor (7 Dec 2026): these SECURITY DEFINER functions were callable by anyone through
-- /rest/v1/rpc. They are only meant to run as triggers, which does not need EXECUTE for these roles.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
