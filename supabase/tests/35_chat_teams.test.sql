-- Chat teams and attachments (D119, D122). A team is seen by its own people,
-- plus owners and managers; anyone can leave, and only its starter or an owner
-- or manager changes it. Viewers read but don't post. A chat file is readable
-- only by people who can read its message, and nothing crosses organizations.
begin;
\ir fixtures.inc
select plan(30);

-- Org A also has Sam (staff) and Vera (viewer)
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at, email_confirmed_at) values
  ('a0000000-0000-0000-0000-00000000000e', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'sam@a.test', '{"full_name":"Sam Staff"}', now(), now(), now()),
  ('a0000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'vera@a.test', '{"full_name":"Vera Viewer"}', now(), now(), now());
insert into public.memberships (id, organization_id, user_id, role) values
  ('aaaaaaaa-1111-0000-0000-00000000000e', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-00000000000e', 'staff'),
  ('aaaaaaaa-1111-0000-0000-0000000000f1', 'aaaaaaaa-0000-0000-0000-000000000000', 'a0000000-0000-0000-0000-0000000000f1', 'viewer');

-- Team A (Mia and Vera, started by Mia) and Team B (Bob only)
insert into public.chat_channels (id, organization_id, kind, name, created_by) values
  ('aaaaaaaa-c7a0-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'team', 'Team A', 'a0000000-0000-0000-0000-00000000000b'),
  ('bbbbbbbb-c7a0-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000000', 'team', 'Team B', 'b0000000-0000-0000-0000-00000000000a');
insert into public.chat_team_members (organization_id, channel_id, user_id) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000b'),
  ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'a0000000-0000-0000-0000-0000000000f1'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'bbbbbbbb-c7a0-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000a');

select throws_ok($$ insert into public.chat_channels (organization_id, kind, name) values ('aaaaaaaa-0000-0000-0000-000000000000', 'team', '  ') $$,
  '23514', null, 'a team needs a name');

-- Mia: on Team A, and its starter ------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.chat_channels where kind = 'team'), 1, 'a member sees her own team only');
select lives_ok($$ insert into public.chat_messages (id, organization_id, channel_id, body)
  values ('aaaaaaaa-c7b0-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'Agenda attached') $$,
  'and posts in it');
select lives_ok($$ insert into public.chat_attachments (organization_id, channel_id, message_id, storage_path, file_name, mime_type, size_bytes)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'aaaaaaaa-c7b0-0000-0000-000000000001',
          'aaaaaaaa-0000-0000-0000-000000000000/chat/aaaaaaaa-c7a0-0000-0000-000000000001/1-agenda.pdf', 'agenda.pdf', 'application/pdf', 2048) $$,
  'attaches a file to her message');
select throws_ok($$ insert into public.chat_attachments (organization_id, channel_id, message_id, storage_path, file_name, mime_type, size_bytes)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'aaaaaaaa-c7b0-0000-0000-000000000001',
          'aaaaaaaa-0000-0000-0000-000000000000/other/2-x.pdf', 'x.pdf', 'application/pdf', 10) $$,
  '23514', null, 'a chat file must sit in its conversation''s folder');
select lives_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('documents', 'aaaaaaaa-0000-0000-0000-000000000000/chat/aaaaaaaa-c7a0-0000-0000-000000000001/1-agenda.pdf', 'a0000000-0000-0000-0000-00000000000b') $$,
  'uploads into her team''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name, owner_id)
  values ('documents', 'aaaaaaaa-0000-0000-0000-000000000000/chat/bbbbbbbb-c7a0-0000-0000-000000000001/3-x.pdf', 'a0000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'but not into a folder for a conversation she can''t see');
select lives_ok($$ select public.rename_chat_team('aaaaaaaa-c7a0-0000-0000-000000000001', 'Team A planning') $$, 'renames the team she started');
select lives_ok($$ insert into public.chat_team_members (organization_id, channel_id, user_id)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000e') $$,
  'and adds Sam to it');
select throws_ok($$ insert into public.chat_team_members (organization_id, channel_id, user_id)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'c0000000-0000-0000-0000-00000000000c') $$,
  '42501', null, 'but not someone outside the organization');
select throws_ok($$ insert into public.chat_team_members (organization_id, channel_id, user_id)
  values ('bbbbbbbb-0000-0000-0000-000000000000', 'bbbbbbbb-c7a0-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000b') $$,
  '42501', null, 'and can''t put herself on another organization''s team');
select ok(public.create_chat_team('aaaaaaaa-0000-0000-0000-000000000000', 'Mia''s second team', '{}') is not null, 'staff start a team');
select ok(public.can_use_realtime_topic('chat:aaaaaaaa-c7a0-0000-0000-000000000001:messages'), 'and hear their team live');

-- Sam: just added ----------------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000e');
select is((select count(*)::int from public.chat_attachments), 1, 'a new member sees the team''s files');
select ok(public.can_view_chat_file('aaaaaaaa-0000-0000-0000-000000000000/chat/aaaaaaaa-c7a0-0000-0000-000000000001/1-agenda.pdf'),
  'and can open them');
select throws_ok($$ select public.rename_chat_team('aaaaaaaa-c7a0-0000-0000-000000000001', 'Mine now') $$, '42501', null,
  'but can''t rename a team someone else started');
select is(tests.affected($$ delete from public.chat_team_members where user_id = 'a0000000-0000-0000-0000-00000000000b' $$), 0,
  'or take its starter off it');
select is(tests.affected($$ delete from public.chat_team_members where user_id = 'a0000000-0000-0000-0000-00000000000e' $$), 1,
  'anyone can leave');
select is((select count(*)::int from public.chat_messages where channel_id = 'aaaaaaaa-c7a0-0000-0000-000000000001'), 0,
  'and then sees none of its messages');
select ok(not public.can_view_chat_file('aaaaaaaa-0000-0000-0000-000000000000/chat/aaaaaaaa-c7a0-0000-0000-000000000001/1-agenda.pdf'),
  'or its files');

-- Vera: a viewer on the team -----------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-0000000000f1');
select is((select count(*)::int from public.chat_messages where channel_id = 'aaaaaaaa-c7a0-0000-0000-000000000001'), 1,
  'a viewer on the team reads it');
select throws_ok($$ insert into public.chat_messages (organization_id, channel_id, body)
  values ('aaaaaaaa-0000-0000-0000-000000000000', 'aaaaaaaa-c7a0-0000-0000-000000000001', 'Hi') $$, '42501', null, 'but can''t post');
select throws_ok($$ select public.create_chat_team('aaaaaaaa-0000-0000-0000-000000000000', 'Vera''s team', '{}') $$, '42501', null,
  'or start a team');

-- Alice: owner, not on the team --------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000a');
select is((select count(*)::int from public.chat_channels where kind = 'team'), 2, 'owners see every team in their organization');
select ok(not public.in_channel('aaaaaaaa-c7a0-0000-0000-000000000001'), 'without counting as one of its people');

-- Bea and Oscar: elsewhere -------------------------------------------------------------------
select tests.as_user('b0000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.chat_channels where kind = 'team'), 0, 'staff not on a team don''t see it');
select is((select count(*)::int from public.chat_attachments), 0, 'other organizations see no chat files');
select is(tests.affected($$ delete from public.chat_attachments $$), 0, 'and can''t delete them');
select tests.as_user('c0000000-0000-0000-0000-00000000000c');
select is((select count(*)::int from public.chat_team_members), 0, 'outsiders see no team members');

-- Alice deletes the team ---------------------------------------------------------------------
select tests.as_user('a0000000-0000-0000-0000-00000000000a');
select lives_ok($$ select public.delete_chat_team('aaaaaaaa-c7a0-0000-0000-000000000001') $$, 'an owner deletes a team');

select * from finish();
rollback;
