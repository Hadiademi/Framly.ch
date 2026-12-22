-- Order form without an account (src/lib/actions/shoot-account.ts): before the
-- email code is sent, the server needs to know whether the address already has
-- an account and whether it is confirmed. A new or unconfirmed address gets a
-- random password and app_metadata.needs_password, so a password someone else
-- set through an unconfirmed /register signup can never log in.
--
-- needs_password = the account already carries our random password and the
-- flag (app_metadata, which users cannot change). A resend to such an
-- unconfirmed account must not replace the password again: that deletes the
-- code already sent, and GoTrue may then refuse the new send (per-user send
-- interval), leaving the visitor without a working code.
--
-- Service role only: this answers "does this email have an account", which
-- must never be reachable with the public key (account enumeration).
create or replace function public.auth_email_account_state(p_email text)
returns table (user_id uuid, confirmed boolean, needs_password boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id,
         u.email_confirmed_at is not null,
         coalesce(u.raw_app_meta_data ->> 'needs_password' = 'true', false)
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
$$;

-- Supabase's default ACL grants EXECUTE on new functions to anon and
-- authenticated explicitly, so revoking from public alone is not enough.
revoke execute on function public.auth_email_account_state(text) from public, anon, authenticated;
grant execute on function public.auth_email_account_state(text) to service_role;
