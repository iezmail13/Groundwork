-- Whiteboards (D119). A program's board is for the people on it plus owners;
-- an organization board for every member. Staff and up edit what they can
-- see; viewers only watch. Nothing crosses organizations, the join code only
-- opens boards you could already see, and the live topics follow the same rule.
begin;
\ir fixtures.inc
select plan(37);

-- Org A also has Sam (staff, on no program) and Vera (viewer, on the program)
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at) values
  ('a0000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sam@a.test', '{"full_name":"Sam Staff"}', now(), now(), now()),
  ('a0000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vera@a.test', '{"full_name":"Vera Viewer"}', now(), now(), now());
insert into public.memberships (id, organization_id, user_id, role) values
  ('aaaaaaaa-1111-0000-0000-00000000000e', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-00000000000e', 'staff'),
  ('aaaaaaaa-1111-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000f1', 'viewer');
insert into public.project_members (organization_id, project_id, membership_id, role) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-3333-0000-0000-000000000000', 'aaaaaaaa-1111-0000-0000-0000000000f1', 'staff');

-- one program board and one organization board in each org, made by the owners
insert into public.whiteboards (id, organization_id, project_id, title, join_code, created_by) values
  ('aaaaaaaa-b0a0-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-3333-0000-0000-000000000000', 'A program board', '111111', 'a0000000-0000-0000-0000-00000000000a'),
  ('aaaaaaaa-b0a0-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', null, 'A org board', '222222', 'a0000000-0000-0000-0000-00000000000a'),
  ('bbbbbbbb-b0a0-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', null, 'B org board', '333333', 'b0000000-0000-0000-0000-00000000000a');
insert into public.whiteboard_objects (id, organization_id, whiteboard_id, kind, body) values
  ('aaaaaaaa-b0b0-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000001', 'sticky', 'Idea'),
  ('aaaaaaaa-b0b0-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000001', 'rect', ''),
  ('bbbbbbbb-b0b0-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'bbbbbbbb-b0a0-0000-0000-000000000001', 'sticky', 'B idea');

select is((select created_by_role::text from public.whiteboards where id = 'aaaaaaaa-b0a0-0000-0000-000000000001'), 'owner',
  'a board remembers its creator''s role');

-- Mia: staff on the program ------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.whiteboards), 2, 'staff on the program see its board and the organization board');
select is((select count(*)::int from public.whiteboard_objects), 2, 'and the program board''s objects');
select lives_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind, body)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000001', 'sticky', 'Mine') $$, 'they add a sticky note');
select is(tests.affected($$ update public.whiteboard_objects set x = 40 where id = 'aaaaaaaa-b0b0-0000-0000-000000000001' $$), 1,
  'move someone else''s note');
select lives_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind, from_id, to_id)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000001', 'connector',
          'aaaaaaaa-b0b0-0000-0000-000000000001', 'aaaaaaaa-b0b0-0000-0000-000000000002') $$, 'and join two things with a connector');
select is(tests.affected($$ delete from public.whiteboard_objects where id = 'aaaaaaaa-b0b0-0000-0000-000000000002' $$), 1,
  'deleting a shape takes its connector with it');
select is((select count(*)::int from public.whiteboard_objects where kind = 'connector'), 0, 'the connector is gone');
select lives_ok($$ insert into public.whiteboards (organization_id, project_id, title, created_by)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-3333-0000-0000-000000000000', 'Mia''s board', 'a0000000-0000-0000-0000-00000000000b') $$,
  'staff start a board on their program');
select ok((select join_code ~ '^[0-9]{6}$' from public.whiteboards where title = 'Mia''s board'), 'which gets a six-digit join code');
select throws_ok($$ update public.whiteboards set join_code = '000000' where title = 'Mia''s board' $$, '42501', null,
  'the code can''t be changed, so shared links keep working');
select throws_ok($$ update public.whiteboard_objects set whiteboard_id = 'aaaaaaaa-b0a0-0000-0000-000000000002' $$, '42501', null,
  'and an object can''t be moved to another board');
select throws_ok($$ update public.whiteboards set title = 'Renamed' where id = 'aaaaaaaa-b0a0-0000-0000-000000000002' $$, '42501', null,
  'staff can''t rename a board an owner made');
select is(tests.affected($$ delete from public.whiteboards where id = 'aaaaaaaa-b0a0-0000-0000-000000000002' $$), 0, 'or delete it');
select is(public.join_whiteboard('111111'), 'aaaaaaaa-b0a0-0000-0000-000000000001'::uuid, 'the join code opens a board they can see');
select ok(public.can_use_realtime_topic('whiteboard:aaaaaaaa-b0a0-0000-0000-000000000001:live'), 'and its live topic');

-- Sam: staff on no program -------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000e');
select is((select count(*)::int from public.whiteboards), 1, 'staff off the program see only the organization board');
select is((select count(*)::int from public.whiteboard_objects where whiteboard_id = 'aaaaaaaa-b0a0-0000-0000-000000000001'), 0,
  'none of the program board''s objects');
select throws_ok($$ select public.join_whiteboard('111111') $$, 'P0002', null, 'its code doesn''t open it');
select ok(not public.can_use_realtime_topic('whiteboard:aaaaaaaa-b0a0-0000-0000-000000000001:live'), 'nor does its live topic');
select ok(not public.can_use_realtime_topic('whiteboard:aaaaaaaa-b0a0-0000-0000-000000000001:changes'), 'or its changes');
select throws_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000001', 'rect') $$,
  '42501', null, 'and they can''t draw on it');
select lives_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000002', 'ellipse') $$,
  'but draw on the organization board');

-- Vera: viewer on the program ----------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-0000000000f1');
select is((select count(*)::int from public.whiteboard_objects where whiteboard_id = 'aaaaaaaa-b0a0-0000-0000-000000000001'), 2,
  'a viewer watches the program board');
select ok(public.can_use_realtime_topic('whiteboard:aaaaaaaa-b0a0-0000-0000-000000000001:live'), 'live, with everyone''s cursors');
select throws_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000001', 'sticky') $$,
  '42501', null, 'but can''t add to it');
select is(tests.affected($$ update public.whiteboard_objects set x = 99 $$), 0, 'move anything');
select is(tests.affected($$ delete from public.whiteboard_objects $$), 0, 'or delete anything');
select throws_ok($$ insert into public.whiteboards (organization_id, title, created_by)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'Viewer board', 'a0000000-0000-0000-0000-0000000000f1') $$,
  '42501', null, 'or start a board');

-- Across organizations -----------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.whiteboards where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000'), 0,
  'an owner sees no other organization''s boards');
select is((select count(*)::int from public.whiteboard_objects where organization_id = 'bbbbbbbb-0000-0000-0000-000000000000'), 0,
  'or their objects');
select throws_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind)
  values ('bbbbbbbb-0000-0000-0000-000000000000', 'bbbbbbbb-b0a0-0000-0000-000000000001', 'sticky') $$,
  '42501', null, 'can''t draw on them');
select throws_ok($$ insert into public.whiteboard_objects (organization_id, whiteboard_id, kind)
  values ('bbbbbbbb-0000-0000-0000-000000000000', 'aaaaaaaa-b0a0-0000-0000-000000000002', 'sticky') $$,
  '42501', null, 'or file an object under another organization');
select is(tests.affected($$ update public.whiteboard_objects set body = 'x' where id = 'bbbbbbbb-b0b0-0000-0000-000000000001' $$), 0,
  'or change one of theirs');
select is(tests.affected($$ delete from public.whiteboards where id = 'bbbbbbbb-b0a0-0000-0000-000000000001' $$), 0,
  'or delete their board');
select throws_ok($$ select public.join_whiteboard('333333') $$, 'P0002', null, 'and their codes open nothing');
select is(tests.affected($$ delete from public.whiteboards where id = 'aaaaaaaa-b0a0-0000-0000-000000000002' $$), 1,
  'the owner deletes their own organization''s board');

select * from finish();
rollback;
