-- The viewer role (D119): rank 0, read-only everywhere. Viewers see what their
-- membership and projects show them, and change nothing but their own reading
-- state, through the API or through any definer function. Organization B
-- stays out of reach as for everyone else, and a change of role takes effect
-- on the next query.
begin;
\ir fixtures.inc
select plan(32);

-- Vera views Org A and is on its project
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at) values
  ('a0000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vera@a.test', '{"full_name":"Vera Viewer"}', now(), now(), now());
insert into public.memberships (id, organization_id, user_id, role) values
  ('aaaaaaaa-1111-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000f1', 'viewer');
insert into public.project_members (organization_id, project_id, membership_id, role) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-3333-0000-0000-000000000000', 'aaaaaaaa-1111-0000-0000-0000000000f1', 'staff');
update public.tasks set kind = 'general' where id = 'aaaaaaaa-4444-0000-0000-000000000000';
insert into public.notifications (id, organization_id, recipient_id, type, subject_type, subject_id) values
  ('aaaaaaaa-9999-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000f1', 'assigned', 'task', 'aaaaaaaa-4444-0000-0000-000000000000');

create function tests.org_channel(org uuid) returns uuid language sql security definer as $$
  select id from public.chat_channels where organization_id = org and kind = 'org' $$;
grant execute on all functions in schema tests to authenticated;

select is(public.role_rank('viewer'), 0, 'viewers rank below staff');
select is(public.project_rank_ceiling('viewer'), 1, 'and can be on a project only as staff');

-- Vera reads ----------------------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-0000000000f1');
select is((select count(*)::int from public.projects), 1, 'a viewer sees the project they are on');
select is((select count(*)::int from public.tasks), 1, 'and its tasks');
select is((select count(*)::int from public.documents), 1, 'and the organization''s documents');
select is((select count(*)::int from public.chat_messages where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000'), 0,
  'but nothing in another organization');
select is((select count(*)::int from public.projects where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000'), 0,
  'not even its projects');

-- ...and changes nothing directly ---------------------------------------------------------------
select throws_ok($$ insert into public.tasks (organization_id, title, kind, created_by)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'Mine now', 'personal', 'a0000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'a viewer can''t add a task, not even a personal one');
select is(tests.affected($$ update public.tasks set title = 'Changed' $$), 0, 'or change one');
select is(tests.affected($$ delete from public.documents $$), 0, 'or delete a document');
select throws_ok($$ insert into public.events (organization_id, title, starts_at, ends_at, created_by)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'Party', now(), now() + interval '1 hour', 'a0000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'or add an event');
select throws_ok(format($$ insert into public.chat_messages (organization_id, channel_id, body)
  values ('aaaaaaaa-0000-0000-0000-000000000000', %L, 'Hi all') $$, tests.org_channel('aaaaaaaa-0000-0000-0000-000000000000')),
  '42501', null, 'or post in chat');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('documents', 'aaaaaaaa-0000-0000-0000-000000000000/2-new.pdf', 'a0000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'or upload a file');
select is(tests.affected($$ update storage.objects set name = name || '.old' where bucket_id = 'documents' $$), 0, 'or replace one');
select throws_ok($$ insert into public.tasks (organization_id, title, created_by)
  values ('bbbbbbbb-0000-0000-0000-000000000000', 'Over there', 'a0000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'and still nothing in another organization');

-- ...or through a definer function --------------------------------------------------------------
select throws_ok($$ select public.claim_task('aaaaaaaa-4444-0000-0000-000000000000') $$,
  '42501', null, 'a viewer can''t claim a task');
select throws_ok($$ select public.open_direct_channel('aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'or start a direct conversation');

-- ...except their own reading state -------------------------------------------------------------
select lives_ok(format($$ select public.mark_channel_read(%L) $$, tests.org_channel('aaaaaaaa-0000-0000-0000-000000000000')),
  'a viewer marks a conversation read');
select lives_ok($$ insert into public.dashboard_layouts (organization_id, membership_id, layout)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-1111-0000-0000-0000000000f1', '{"widgets":[]}') $$,
  'arranges their own dashboard');
select is(tests.affected($$ update public.notifications set read_at = now() where id = 'aaaaaaaa-9999-0000-0000-0000000000f1' $$), 1,
  'marks a notification read');
select lives_ok($$ select public.set_my_photo('aaaaaaaa-0000-0000-0000-000000000000', null) $$,
  'and clears their own photo');
select is(tests.affected($$ update public.memberships set role = 'staff' where id = 'aaaaaaaa-1111-0000-0000-0000000000f1' $$), 0,
  'but can''t promote themselves');
select is(tests.affected($$ delete from public.memberships where id = 'aaaaaaaa-1111-0000-0000-00000000000b' $$), 0,
  'or remove anyone else');

-- Others are unaffected -------------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000b');
select lives_ok(format($$ insert into public.chat_messages (organization_id, channel_id, body)
  values ('aaaaaaaa-0000-0000-0000-000000000000', %L, 'Staff still talk') $$, tests.org_channel('aaaaaaaa-0000-0000-0000-000000000000')),
  'staff still write');
select ok(not public.can_grant_role('aaaaaaaa-0000-0000-0000-000000000000', 'viewer'), 'staff can''t make anyone a viewer');

-- Role changes take effect on the next query ----------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000a');
select ok(public.can_grant_role('aaaaaaaa-0000-0000-0000-000000000000', 'viewer'), 'an owner can make someone a viewer');
select is(tests.affected($$ update public.memberships set role = 'viewer' where id = 'aaaaaaaa-1111-0000-0000-00000000000b' $$), 1,
  'and turns Mia into one');
select tests.as_user('a0000000-0000-0000-0000-00000000000b');
select throws_ok($$ insert into public.tasks (organization_id, title, kind, created_by)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'One more', 'personal', 'a0000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'Mia is read-only at once');
select tests.as_user('a0000000-0000-0000-0000-00000000000a');
select is(tests.affected($$ update public.memberships set role = 'staff' where id = 'aaaaaaaa-1111-0000-0000-00000000000b' $$), 1,
  'the owner gives her staff back');
select tests.as_user('a0000000-0000-0000-0000-00000000000b');
select lives_ok($$ insert into public.tasks (organization_id, title, kind, created_by)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'Back at it', 'personal', 'a0000000-0000-0000-0000-00000000000b') $$,
  'and she writes again straight away');

-- Leaving ---------------------------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-0000000000f1');
select is(tests.affected($$ delete from public.memberships where id = 'aaaaaaaa-1111-0000-0000-0000000000f1' $$), 1,
  'a viewer can leave');
select is((select count(*)::int from public.projects), 0, 'and then sees nothing');

select * from finish();
rollback;
