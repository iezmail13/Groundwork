-- Viewers (D119): rank 0, below staff. They can see what their membership and
-- projects let them see, and change nothing in the organization except their
-- own reading state: notification reads and mutes, chat read marks, their
-- dashboard layout, their first-visit marks, their own photo, and leaving.
--
-- Two layers, because definer functions (claim a task, open a direct message,
-- tick a task done) bypass RLS:
--   * restrictive policies on every org-scoped table stop direct writes;
--   * a BEFORE trigger on the same tables stops writes made on a viewer's
--     behalf by a definer function. Writes made by other triggers (activity
--     log entries, cascades when a viewer leaves) are left alone.

create or replace function public.role_rank(role public.member_role) returns int
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case role
    when 'owner' then 4
    when 'manager' then 3
    when 'admin' then 2
    when 'staff' then 1
    when 'viewer' then 0
  end;
$$;

-- a viewer can be put on a project (so they can see it) only as staff
create or replace function public.project_rank_ceiling(role public.member_role) returns int
language sql
immutable
parallel safe
set search_path = ''
as $$
  select case role when 'owner' then 3 when 'manager' then 3 when 'admin' then 2 when 'staff' then 1 when 'viewer' then 1 end;
$$;

create function public.is_viewer(org_id uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.organization_id = org_id and m.user_id = auth.uid() and m.role = 'viewer'
  );
$$;
revoke execute on function public.is_viewer(uuid) from public, anon;
grant execute on function public.is_viewer(uuid) to authenticated;

-- Tables a viewer writes their own reading state to.
create function public.viewer_writable_tables() returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['chat_reads', 'dashboard_layouts', 'notification_mutes', 'project_first_joins'];
$$;

do $$
declare
  t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'organization_id' and x.table_type = 'BASE TABLE'
      and c.table_name <> all (public.viewer_writable_tables())
  loop
    execute format(
      'create policy viewer_read_only_insert on public.%I as restrictive for insert to authenticated '
      'with check (not public.is_viewer(organization_id))', t);
    -- notifications: a viewer marks their own read or clears them
    if t = 'notifications' then
      continue;
    end if;
    -- memberships: a viewer changes their own photo or leaves
    if t = 'memberships' then
      execute 'create policy viewer_read_only_update on public.memberships as restrictive for update to authenticated '
        'using (not public.is_viewer(organization_id) or user_id = auth.uid()) '
        'with check (not public.is_viewer(organization_id) or (user_id = auth.uid() and role = ''viewer''))';
      execute 'create policy viewer_read_only_delete on public.memberships as restrictive for delete to authenticated '
        'using (not public.is_viewer(organization_id) or user_id = auth.uid())';
      continue;
    end if;
    execute format(
      'create policy viewer_read_only_update on public.%I as restrictive for update to authenticated '
      'using (not public.is_viewer(organization_id)) with check (not public.is_viewer(organization_id))', t);
    execute format(
      'create policy viewer_read_only_delete on public.%I as restrictive for delete to authenticated '
      'using (not public.is_viewer(organization_id))', t);
  end loop;
end;
$$;

create function public.refuse_viewer_write() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row_org uuid;
begin
  -- writes made by other triggers, and by the service role, aren't the viewer's own
  if pg_trigger_depth() > 1 or auth.uid() is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  row_org := ((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'organization_id')::uuid;
  if not public.is_viewer(row_org) then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if tg_table_name = 'notifications' and tg_op in ('UPDATE', 'DELETE') then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  -- (read through jsonb: a record's fields can't be named for every table)
  if tg_table_name = 'memberships' and tg_op = 'DELETE' and (to_jsonb(old) ->> 'user_id')::uuid = auth.uid() then
    return old;
  end if;
  if tg_table_name = 'memberships' and tg_op = 'UPDATE' and (to_jsonb(old) ->> 'user_id')::uuid = auth.uid()
     and to_jsonb(new) ->> 'role' = to_jsonb(old) ->> 'role' then
    return new;
  end if;
  raise exception 'Viewers can see this but not change it' using errcode = '42501';
end;
$$;

do $$
declare
  t text;
begin
  for t in
    select c.table_name from information_schema.columns c
    join information_schema.tables x on x.table_schema = c.table_schema and x.table_name = c.table_name
    where c.table_schema = 'public' and c.column_name = 'organization_id' and x.table_type = 'BASE TABLE'
      and c.table_name <> all (public.viewer_writable_tables())
  loop
    execute format(
      'create trigger viewer_read_only before insert or update or delete on public.%I '
      'for each row execute function public.refuse_viewer_write()', t);
  end loop;
end;
$$;

-- Files: viewers download (signed URLs) but never upload, replace or delete.
create policy viewer_no_file_writes on storage.objects
  as restrictive for insert to authenticated
  with check (
    bucket_id not in ('documents', 'participant-files', 'receipts', 'branding')
    or not public.is_viewer(public.storage_org_id(name))
  );
create policy viewer_no_file_updates on storage.objects
  as restrictive for update to authenticated
  using (
    bucket_id not in ('documents', 'participant-files', 'receipts', 'branding')
    or not public.is_viewer(public.storage_org_id(name))
  );
create policy viewer_no_file_deletes on storage.objects
  as restrictive for delete to authenticated
  using (
    bucket_id not in ('documents', 'participant-files', 'receipts', 'branding')
    or not public.is_viewer(public.storage_org_id(name))
  );
