-- Priority has three levels: high, medium, low (D124). "Critical" is gone:
-- every critical task becomes high. Postgres can't drop a value from an enum,
-- so the type is rebuilt and the column moved onto it.

update public.tasks set priority = 'high' where priority = 'critical';

create type public.task_priority_v2 as enum ('high', 'medium', 'low');

-- the change notification trigger watches the column, so it steps aside meanwhile
drop trigger tasks_notify_changed on public.tasks;
alter table public.tasks alter column priority drop default;
alter table public.tasks
  alter column priority type public.task_priority_v2 using priority::text::public.task_priority_v2;
alter table public.tasks alter column priority set default 'medium';

drop type public.task_priority;
alter type public.task_priority_v2 rename to task_priority;

create trigger tasks_notify_changed
  after update of title, due_date, priority, status, project_id, step_id on public.tasks
  for each row execute function public.notify_task_changed();

-- start_demo() seeds one urgent task as 'critical'; it now seeds it as 'high'.
-- Its body is otherwise unchanged, so it is rewritten from its own definition.
do $$
declare
  def text := pg_get_functiondef('public.start_demo()'::regprocedure);
begin
  if position('''critical''' in def) = 0 then
    raise exception 'start_demo() no longer mentions critical; update this migration';
  end if;
  execute replace(def, '''critical''', '''high''');
end;
$$;
