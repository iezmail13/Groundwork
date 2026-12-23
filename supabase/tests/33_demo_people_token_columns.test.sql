-- Demo teammates and GoTrue (D119). GoTrue reads auth.users' token columns
-- into plain strings, so a NULL in any of them makes the admin user listing
-- (and `npm run seed`) fail. Starting a demo must leave none behind.
begin;
\ir fixtures.inc
select plan(5);

create function tests.as_demo(uid uuid) returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid, 'role', 'authenticated', 'is_anonymous', true)::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
grant execute on function tests.as_demo(uuid) to authenticated;

-- the visitor, created the way GoTrue creates an anonymous sign-in
insert into auth.users (id, instance_id, aud, role, is_anonymous, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, reauthentication_token, phone_change, phone_change_token) values
  ('d0000000-0000-0000-0000-000000000033', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', true, now(), now(),
   '', '', '', '', '', '', '', '');

select tests.as_demo('d0000000-0000-0000-0000-000000000033');
select lives_ok($$ select public.start_demo() $$, 'a temporary visitor starts a demo');
reset role;

create temp table demo_org on commit drop as
  select id from public.organizations where demo_owner = 'd0000000-0000-0000-0000-000000000033';

select is(
  (select count(*)::int from auth.users u where u.raw_app_meta_data ->> 'demo_org' = (select id::text from demo_org)),
  3, 'the demo comes with three pretend teammates');

select is(
  (select count(*)::int from auth.users u
   where u.raw_app_meta_data ->> 'demo_org' = (select id::text from demo_org)
     and u.email like '%@demo.groundwork.invalid'),
  3, 'all with demo addresses');

select is(
  (select count(*)::int from auth.users u
   where (u.raw_app_meta_data ->> 'demo_org' = (select id::text from demo_org) or u.id = 'd0000000-0000-0000-0000-000000000033')
     and (u.confirmation_token is null or u.recovery_token is null or u.email_change_token_new is null
       or u.email_change is null or u.email_change_token_current is null or u.reauthentication_token is null
       or u.phone_change is null or u.phone_change_token is null)),
  0, 'no account in the demo has a NULL token column GoTrue reads as a string');

select ok(
  not has_function_privilege('authenticated', 'public.demo_person(uuid, text, text)', 'execute')
    and not has_function_privilege('anon', 'public.demo_person(uuid, text, text)', 'execute'),
  'demo_person stays internal after being redefined');

select * from finish();
rollback;
