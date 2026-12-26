-- The sidebar order sits on each person's own profile (D127): they can set
-- and clear their own, nobody can set anyone else's, and only short lists of
-- page keys fit.
begin;
\ir fixtures.inc
select plan(8);

select tests.as_user('a0000000-0000-0000-0000-00000000000a');

select is(tests.affected($$ update public.profiles set sidebar_order = array['tasks', 'dashboard', 'chat'] where id = auth.uid() $$), 1,
  'alice sets her own order');
select is((select sidebar_order from public.profiles where id = auth.uid()), array['tasks', 'dashboard', 'chat'],
  'and reads it back');

-- someone in her own organization, and someone in another
select is(tests.affected($$ update public.profiles set sidebar_order = array['chat'] where id = 'a0000000-0000-0000-0000-00000000000b' $$), 0,
  'alice can''t set mia''s order, though they share an organization');
select is(tests.affected($$ update public.profiles set sidebar_order = array['chat'] where id = 'b0000000-0000-0000-0000-00000000000a' $$), 0,
  'alice can''t set bob''s order in another organization');

select throws_ok($$ update public.profiles set sidebar_order = array['Tasks; drop'] where id = auth.uid() $$,
  '23514', null, 'only page keys fit');
select throws_ok($$ update public.profiles set sidebar_order = '{}'::text[] where id = auth.uid() $$,
  '23514', null, 'an empty list is refused: clearing it is null');

select is(tests.affected($$ update public.profiles set sidebar_order = null where id = auth.uid() $$), 1,
  'alice clears her order back to the usual one');

reset role;
select tests.as_user('b0000000-0000-0000-0000-00000000000a');
select is((select count(*) from public.profiles where id = 'a0000000-0000-0000-0000-00000000000a')::int, 0,
  'bob, in another organization, can''t see alice''s profile at all');

select * from finish();
rollback;
