-- Priority has three levels, high, medium and low (D124). Critical is gone
-- from the type, tasks default to medium, and the demo seeds no critical work.
begin;
\ir fixtures.inc
select plan(5);

select is(enum_range(null::public.task_priority)::text[], array['high', 'medium', 'low'],
  'priority is high, medium or low');

select throws_ok($$ update public.tasks set priority = 'critical' where id = 'aaaaaaaa-4444-0000-0000-000000000000' $$,
  '22P02', null, 'critical is no longer a priority');

select is((select priority::text from public.tasks where id = 'aaaaaaaa-4444-0000-0000-000000000000'), 'medium',
  'a new task defaults to medium');

select lives_ok($$ update public.tasks set priority = 'high' where id = 'aaaaaaaa-4444-0000-0000-000000000000' $$,
  'high is a priority');

select ok(position('''critical''' in pg_get_functiondef('public.start_demo()'::regprocedure)) = 0,
  'the demo seeds no critical work');

select * from finish();
rollback;
