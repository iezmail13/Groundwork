-- Whiteboards (D119): live boards of sticky notes, shapes, text, connectors
-- and drawing. A board belongs to a program (seen by the people on it, plus
-- owners) or to the whole organization (seen by every member). Staff and up
-- edit what they can see; viewers watch. Anyone who can see a board can find
-- it by its six-digit join code. Objects are rows, so a board survives a
-- reload; cursors and who-is-here travel over a private Realtime topic and
-- are never stored.

create function public.new_whiteboard_code() returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  code text;
begin
  loop
    code := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.whiteboards w where w.join_code = code);
  end loop;
  return code;
end;
$$;

create table public.whiteboards (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  project_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  join_code text not null unique check (join_code ~ '^[0-9]{6}$'),
  event_id uuid references public.events (id) on delete set null,
  pinned boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_by_role public.member_role,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, organization_id) references public.projects (id, organization_id) on delete cascade
);
alter table public.whiteboards alter column join_code set default public.new_whiteboard_code();
create index whiteboards_org_idx on public.whiteboards (organization_id);
create index whiteboards_project_idx on public.whiteboards (project_id) where project_id is not null;
alter table public.whiteboards enable row level security;

create function public.can_view_whiteboard(board uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.whiteboards w
    where w.id = board
      and public.is_member(w.organization_id)
      and (w.project_id is null or public.can_view_project(w.project_id))
  );
$$;

-- Editing: staff and up who can see it, and not on an archived program.
create function public.can_edit_whiteboard(board uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.whiteboards w
    where w.id = board
      and public.can_view_whiteboard(w.id)
      and public.has_permission(w.organization_id, 'staff')
      and (w.project_id is null or public.project_is_active(w.project_id))
  );
$$;

create function public.whiteboard_org(board uuid) returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select w.organization_id from public.whiteboards w where w.id = board;
$$;

revoke execute on function public.can_view_whiteboard(uuid), public.can_edit_whiteboard(uuid), public.whiteboard_org(uuid) from public, anon;
grant execute on function public.can_view_whiteboard(uuid), public.can_edit_whiteboard(uuid), public.whiteboard_org(uuid) to authenticated;

create policy whiteboards_select on public.whiteboards for select to authenticated
  using (public.is_member(organization_id) and (project_id is null or public.can_view_project(project_id)));
create policy whiteboards_insert on public.whiteboards for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.has_permission(organization_id, 'staff')
    and (project_id is null or (public.can_view_project(project_id) and public.project_is_active(project_id)))
  );
create policy whiteboards_update on public.whiteboards for update to authenticated
  using (public.can_edit_whiteboard(id))
  with check (
    public.has_permission(organization_id, 'staff')
    and (project_id is null or (public.can_view_project(project_id) and public.project_is_active(project_id)))
  );
create policy whiteboards_delete on public.whiteboards for delete to authenticated
  using (
    public.can_view_whiteboard(id)
    and (created_by = auth.uid() or public.has_permission(organization_id, 'manager'))
  );

create trigger whiteboards_stamp_creator_role before insert on public.whiteboards
  for each row execute function public.stamp_creator_role('created_by');
create trigger whiteboards_guard_creator_rank before update or delete on public.whiteboards
  for each row execute function public.guard_creator_rank('created_by');

create function public.touch_whiteboard() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger whiteboards_touch before update on public.whiteboards
  for each row execute function public.touch_whiteboard();

-- Objects --------------------------------------------------------------------------------------

create table public.whiteboard_objects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  whiteboard_id uuid not null references public.whiteboards (id) on delete cascade,
  kind text not null check (kind in ('sticky', 'rect', 'ellipse', 'text', 'connector', 'path')),
  x real not null default 0 check (x between -20000 and 20000),
  y real not null default 0 check (y between -20000 and 20000),
  w real not null default 0 check (w between 0 and 10000),
  h real not null default 0 check (h between 0 and 10000),
  color text not null default 'yellow' check (color in ('yellow', 'blue', 'green', 'pink', 'purple', 'grey')),
  body text not null default '' check (char_length(body) <= 2000),
  points jsonb check (points is null or (jsonb_typeof(points) = 'array' and jsonb_array_length(points) <= 4000)),
  from_id uuid references public.whiteboard_objects (id) on delete cascade,
  to_id uuid references public.whiteboard_objects (id) on delete cascade,
  z integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'connector' or (from_id is not null and to_id is not null and from_id <> to_id))
);
create index whiteboard_objects_board_idx on public.whiteboard_objects (whiteboard_id);
alter table public.whiteboard_objects enable row level security;

create policy whiteboard_objects_select on public.whiteboard_objects for select to authenticated
  using (public.can_view_whiteboard(whiteboard_id));
create policy whiteboard_objects_insert on public.whiteboard_objects for insert to authenticated
  with check (public.can_edit_whiteboard(whiteboard_id) and organization_id = public.whiteboard_org(whiteboard_id));
create policy whiteboard_objects_update on public.whiteboard_objects for update to authenticated
  using (public.can_edit_whiteboard(whiteboard_id))
  with check (public.can_edit_whiteboard(whiteboard_id) and organization_id = public.whiteboard_org(whiteboard_id));
create policy whiteboard_objects_delete on public.whiteboard_objects for delete to authenticated
  using (public.can_edit_whiteboard(whiteboard_id));

create function public.check_whiteboard_object() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.whiteboard_id := old.whiteboard_id;
    new.organization_id := old.organization_id;
    new.created_by := old.created_by;
  end if;
  -- a connector joins two objects on the same board
  if new.kind = 'connector' and exists (
    select 1 from public.whiteboard_objects o
    where o.id in (new.from_id, new.to_id) and o.whiteboard_id <> new.whiteboard_id
  ) then
    raise exception 'A connector joins two things on the same board' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger whiteboard_objects_check before insert or update on public.whiteboard_objects
  for each row execute function public.check_whiteboard_object();

-- Everyone looking at the board hears about each change at once.
create function public.broadcast_whiteboard_object() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_data jsonb := case when tg_op = 'DELETE' then jsonb_build_object('id', old.id) else to_jsonb(new) end;
  board uuid := case when tg_op = 'DELETE' then old.whiteboard_id else new.whiteboard_id end;
begin
  perform realtime.send(
    jsonb_build_object('object', row_data, 'by', auth.uid()),
    lower(tg_op),
    'whiteboard:' || board || ':changes',
    true
  );
  return null;
end;
$$;
create trigger whiteboard_objects_broadcast after insert or update or delete on public.whiteboard_objects
  for each row execute function public.broadcast_whiteboard_object();

revoke all on table public.whiteboards from anon, authenticated;
revoke all on table public.whiteboard_objects from anon, authenticated;
grant select, insert, delete on table public.whiteboards to authenticated;
-- the join code is fixed once made, so shared codes and links keep working
grant update (title, project_id, event_id, pinned) on table public.whiteboards to authenticated;
grant select, insert, delete on table public.whiteboard_objects to authenticated;
grant update (x, y, w, h, color, body, points, from_id, to_id, z) on table public.whiteboard_objects to authenticated;

-- Join by code ---------------------------------------------------------------------------------
-- The same answer whether the code doesn't exist or the board isn't yours to see.
create function public.join_whiteboard(code text) returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  board uuid;
begin
  select w.id into board from public.whiteboards w where w.join_code = btrim(code);
  if board is null or not public.can_view_whiteboard(board) then
    raise exception 'No whiteboard you can open has that code' using errcode = 'P0002';
  end if;
  return board;
end;
$$;
revoke execute on function public.join_whiteboard(text) from public, anon;
grant execute on function public.join_whiteboard(text) to authenticated;

-- Realtime: cursors and presence on whiteboard:{id}:live, object changes on
-- whiteboard:{id}:changes, both for those who can see the board.
create or replace function public.can_use_realtime_topic(topic text) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts text[] := string_to_array(coalesce(topic, ''), ':');
begin
  if cardinality(parts) <> 3 then
    return false;
  end if;
  if parts[1] = 'org' and parts[3] in ('presence', 'changes') then
    return public.is_member(parts[2]::uuid);
  end if;
  if parts[1] = 'project' and parts[3] = 'changes' then
    return public.can_view_project(parts[2]::uuid);
  end if;
  if parts[1] = 'chat' and parts[3] in ('typing', 'messages') then
    return public.can_view_channel(parts[2]::uuid);
  end if;
  if parts[1] = 'user' and parts[3] = 'chat' then
    return parts[2]::uuid = auth.uid();
  end if;
  if parts[1] = 'whiteboard' and parts[3] in ('live', 'changes') then
    return public.can_view_whiteboard(parts[2]::uuid);
  end if;
  return false;
exception
  when invalid_text_representation then
    return false;
end;
$$;

drop policy groundwork_realtime_insert on realtime.messages;
create policy groundwork_realtime_insert on realtime.messages for insert to authenticated
  with check (
    public.can_use_realtime_topic(realtime.topic())
    and (
      realtime.topic() like '%:presence'
      or realtime.topic() like 'chat:%:typing'
      or realtime.topic() like 'whiteboard:%:live'
    )
  );

-- The rules every org-scoped table carries (D115 demos, D119 viewers) ------------------------
do $$
declare
  t text;
begin
  foreach t in array array['whiteboards', 'whiteboard_objects'] loop
    execute format(
      'create policy demo_live on public.%I as restrictive for all to authenticated '
      'using (public.org_is_live(organization_id)) with check (public.org_is_live(organization_id))', t);
    execute format(
      'create policy viewer_read_only_insert on public.%I as restrictive for insert to authenticated '
      'with check (not public.is_viewer(organization_id))', t);
    execute format(
      'create policy viewer_read_only_update on public.%I as restrictive for update to authenticated '
      'using (not public.is_viewer(organization_id)) with check (not public.is_viewer(organization_id))', t);
    execute format(
      'create policy viewer_read_only_delete on public.%I as restrictive for delete to authenticated '
      'using (not public.is_viewer(organization_id))', t);
    execute format(
      'create trigger viewer_read_only before insert or update or delete on public.%I '
      'for each row execute function public.refuse_viewer_write()', t);
  end loop;
end;
$$;
