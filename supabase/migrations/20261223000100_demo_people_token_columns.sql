-- Demo teammates must not break GoTrue's user listing (D119).
--
-- public.demo_person() (20261028000100_public_demo.sql) inserted into
-- auth.users without the string token columns, leaving them NULL. GoTrue reads
-- those columns into plain Go strings, so once any demo had started,
-- GET /admin/users (supabase.auth.admin.listUsers) failed with "converting
-- NULL to string is unsupported", and `npm run seed` with it. GoTrue's own
-- inserts write '' to these columns; demo teammates now do the same.

create or replace function public.demo_person(org_id uuid, full_name text, title text) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  person uuid := gen_random_uuid();
begin
  insert into auth.users (
    id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token, phone_change, phone_change_token
  )
  values (
    person, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
    person::text || '@demo.groundwork.invalid',
    jsonb_build_object('demo_org', org_id, 'provider', 'demo'),
    jsonb_build_object('full_name', full_name),
    now(), now(),
    '', '', '', '',
    '', '', '', ''
  );
  update public.profiles p set title = demo_person.title where p.id = person;
  return person;
end;
$$;

-- create or replace keeps the existing grants; restate them so this file stands on its own
revoke execute on function public.demo_person(uuid, text, text) from public, anon, authenticated;

-- Demo teammates created before this fix
update auth.users u set
  confirmation_token = coalesce(u.confirmation_token, ''),
  recovery_token = coalesce(u.recovery_token, ''),
  email_change_token_new = coalesce(u.email_change_token_new, ''),
  email_change = coalesce(u.email_change, ''),
  email_change_token_current = coalesce(u.email_change_token_current, ''),
  reauthentication_token = coalesce(u.reauthentication_token, ''),
  phone_change = coalesce(u.phone_change, ''),
  phone_change_token = coalesce(u.phone_change_token, '')
where u.email like '%@demo.groundwork.invalid'
  and (u.confirmation_token is null or u.recovery_token is null or u.email_change_token_new is null
    or u.email_change is null or u.email_change_token_current is null or u.reauthentication_token is null
    or u.phone_change is null or u.phone_change_token is null);
