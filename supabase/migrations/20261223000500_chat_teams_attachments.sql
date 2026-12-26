-- Chat workspace (D119, D122): teams and file attachments.
--
-- Teams are named private group conversations with a member list. Their own
-- people see them; owners and managers see every team. Direct messages keep D90.
-- Attachments are files in the private documents bucket under
-- {organization_id}/chat/{channel_id}/{uuid}-{filename}. A file is readable
-- only by people who can read the message it belongs to.

-- Teams ---------------------------------------------------------------------------------------

alter table public.chat_channels
  add column name text,
  add column created_by uuid references public.profiles (id) on delete set null;

alter table public.chat_channels drop constraint chat_channels_check;
alter table public.chat_channels add constraint chat_channels_check check (
  case kind
    when 'org' then project_id is null and member_a is null and member_b is null and name is null
    when 'project' then project_id is not null and member_a is null and member_b is null and name is null
    when 'direct' then project_id is null and member_a is not null and member_b is not null and member_a < member_b and name is null
    when 'team' then project_id is null and member_a is null and member_b is null and char_length(btrim(name)) between 1 and 60
  end
);

create table public.chat_team_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  channel_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (channel_id, user_id),
  foreign key (channel_id, organization_id) references public.chat_channels (id, organization_id) on delete cascade
);

create index chat_team_members_user_idx on public.chat_team_members (user_id);

create function public.in_team(channel uuid, uid uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.chat_team_members t where t.channel_id = channel and t.user_id = uid);
$$;

-- The one place that decides who sees a channel (D106), now with teams.
create or replace function public.can_view_channel(channel uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case c.kind
      when 'org' then public.is_member(c.organization_id)
      when 'project' then public.can_view_project(c.project_id)
      when 'direct' then auth.uid() in (c.member_a, c.member_b) and public.is_member(c.organization_id)
      -- its own people, plus owners and managers, who oversee every team
      when 'team' then public.is_member(c.organization_id)
        and (public.in_team(c.id, auth.uid()) or public.has_permission(c.organization_id, 'manager'))
    end
    from public.chat_channels c
    where c.id = channel
  ), false);
$$;

-- Team members see the whole history; so do owners and managers looking in.
create or replace function public.chat_history_start(channel uuid) returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when c.kind in ('direct', 'team') then '-infinity'::timestamptz
    when public.has_permission(c.organization_id, 'owner') then '-infinity'::timestamptz
    when c.kind = 'org' then coalesce(
      (select m.created_at from public.memberships m where m.organization_id = c.organization_id and m.user_id = auth.uid()),
      'infinity'::timestamptz
    )
    else coalesce(
      (
        select j.joined_at
        from public.project_first_joins j
        join public.memberships m on m.id = j.membership_id
        where j.project_id = c.project_id and m.user_id = auth.uid()
      ),
      'infinity'::timestamptz
    )
  end
  from public.chat_channels c
  where c.id = channel;
$$;

create or replace function public.in_channel(channel uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case c.kind
      when 'org' then public.is_member(c.organization_id)
      when 'direct' then auth.uid() in (c.member_a, c.member_b) and public.is_member(c.organization_id)
      when 'team' then public.is_member(c.organization_id) and public.in_team(c.id, auth.uid())
      else exists (
        select 1 from public.project_members pm
        join public.memberships m on m.id = pm.membership_id
        where pm.project_id = c.project_id and m.user_id = auth.uid()
      )
    end
    from public.chat_channels c
    where c.id = channel
  ), false);
$$;

create or replace function public.chat_channel_people(channel uuid)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id
  from public.chat_channels c
  join public.memberships m on m.organization_id = c.organization_id
  where c.id = channel
    and public.can_view_channel(channel)
    and case c.kind
      when 'org' then true
      when 'direct' then m.user_id in (c.member_a, c.member_b)
      when 'team' then public.in_team(c.id, m.user_id)
      else m.role = 'owner' or exists (
        select 1 from public.project_members pm where pm.project_id = c.project_id and pm.membership_id = m.id
      )
    end;
$$;

-- New messages notify a team's own people, as they do a program's.
create or replace function public.after_chat_message() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.chat_channels;
  people uuid[];
  person uuid;
begin
  select * into c from public.chat_channels where id = new.channel_id;
  people := array(
    select m.user_id
    from public.memberships m
    where m.organization_id = c.organization_id
      and m.user_id is distinct from new.sender_id
      and case c.kind
        when 'org' then true
        when 'direct' then m.user_id in (c.member_a, c.member_b)
        when 'team' then public.in_team(c.id, m.user_id)
        else exists (select 1 from public.project_members pm where pm.project_id = c.project_id and pm.membership_id = m.id)
      end
  );

  if tg_op = 'INSERT' then
    foreach person in array new.mentions loop
      perform public.notify(c.organization_id, person, 'mention', 'channel', c.id, new.sender_id, jsonb_build_object('message_id', new.id));
    end loop;
    foreach person in array people loop
      if not person = any (new.mentions) then
        perform public.notify(
          c.organization_id, person,
          case c.kind when 'direct' then 'direct_message' else 'channel_message' end::public.notification_type,
          'channel', c.id, new.sender_id,
          jsonb_build_object('message_id', new.id),
          'chat:' || c.id
        );
      end if;
    end loop;
    perform public.signal_chat(c.id, people, 'message');
  else
    perform public.signal_chat(c.id, '{}', 'changed');
  end if;
  return null;
end;
$$;

-- The viewer's conversations, now with team names.
drop function public.my_chat_channels(uuid);
create function public.my_chat_channels(org uuid)
returns table (
  id uuid,
  kind public.chat_channel_kind,
  project_id uuid,
  project_name text,
  name text,
  other_user uuid,
  joined boolean,
  muted boolean,
  last_message_at timestamptz,
  unread integer,
  member_count integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    c.kind,
    c.project_id,
    p.name,
    c.name,
    case when c.kind = 'direct' then case when c.member_a = auth.uid() then c.member_b else c.member_a end end,
    public.in_channel(c.id),
    exists (select 1 from public.notification_mutes nm where nm.user_id = auth.uid() and nm.muted_channel_id = c.id),
    (select max(m.created_at) from public.chat_messages m where m.channel_id = c.id),
    (
      select count(*)::integer from public.chat_messages m
      where m.channel_id = c.id
        and m.sender_id is distinct from auth.uid()
        and m.deleted_at is null
        and m.created_at > coalesce(r.last_read_at, '-infinity'::timestamptz)
    ),
    (select count(*)::integer from public.chat_channel_people(c.id))
  from public.chat_channels c
  left join public.projects p on p.id = c.project_id
  left join public.chat_reads r on r.channel_id = c.id and r.user_id = auth.uid()
  where c.organization_id = org
    and (c.kind <> 'project' or p.status = 'active');
$$;

revoke execute on function public.my_chat_channels(uuid) from public, anon;
grant execute on function public.my_chat_channels(uuid) to authenticated;

-- Who may change a team: its creator, or an owner or manager. Viewers never.
create function public.can_manage_team(channel uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select c.kind = 'team'
      and public.is_member(c.organization_id)
      and not public.is_viewer(c.organization_id)
      and (c.created_by = auth.uid() or public.has_permission(c.organization_id, 'manager'))
    from public.chat_channels c
    where c.id = channel
  ), false);
$$;

-- Starting a team: staff and above; the starter is always on it.
create function public.create_chat_team(org uuid, team_name text, members uuid[]) returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  team uuid;
begin
  if not public.has_permission(org, 'staff') then
    raise exception 'Only people who can post can start a team.' using errcode = '42501';
  end if;
  if not public.org_is_live(org) then
    raise exception 'This organization is read-only.' using errcode = '42501';
  end if;
  insert into public.chat_channels (organization_id, kind, name, created_by)
  values (org, 'team', btrim(team_name), auth.uid())
  returning id into team;
  insert into public.chat_team_members (organization_id, channel_id, user_id, added_by)
  select org, team, m.user_id, auth.uid()
  from public.memberships m
  where m.organization_id = org
    and (m.user_id = auth.uid() or m.user_id = any (coalesce(members, '{}')))
  on conflict do nothing;
  return team;
end;
$$;

create function public.rename_chat_team(channel uuid, team_name text) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_team(channel) then
    raise exception 'Only the person who started this team, or an owner or manager, can rename it.' using errcode = '42501';
  end if;
  update public.chat_channels set name = btrim(team_name) where id = channel and kind = 'team';
end;
$$;

create function public.delete_chat_team(channel uuid) returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not public.can_manage_team(channel) then
    raise exception 'Only the person who started this team, or an owner or manager, can delete it.' using errcode = '42501';
  end if;
  delete from public.chat_channels where id = channel and kind = 'team';
end;
$$;

revoke execute on function public.in_team(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.can_manage_team(uuid) from public, anon;
revoke execute on function public.create_chat_team(uuid, text, uuid[]) from public, anon;
revoke execute on function public.rename_chat_team(uuid, text) from public, anon;
revoke execute on function public.delete_chat_team(uuid) from public, anon;
grant execute on function public.can_manage_team(uuid) to authenticated;
grant execute on function public.create_chat_team(uuid, text, uuid[]) to authenticated;
grant execute on function public.rename_chat_team(uuid, text) to authenticated;
grant execute on function public.delete_chat_team(uuid) to authenticated;

alter table public.chat_team_members enable row level security;
revoke all on public.chat_team_members from anon, authenticated;
grant select, insert, delete on public.chat_team_members to authenticated;

create policy chat_team_members_select on public.chat_team_members
  for select to authenticated
  using (public.can_view_channel(channel_id));
-- whoever manages the team adds people who are in the organization
create policy chat_team_members_insert on public.chat_team_members
  for insert to authenticated
  with check (
    public.can_manage_team(channel_id)
    and exists (select 1 from public.memberships m where m.organization_id = chat_team_members.organization_id and m.user_id = chat_team_members.user_id)
  );
create policy chat_team_members_update on public.chat_team_members
  for update to authenticated
  using (false) with check (false);
-- anyone can leave; whoever manages the team can take people off it
create policy chat_team_members_delete on public.chat_team_members
  for delete to authenticated
  using (user_id = auth.uid() or public.can_manage_team(channel_id));

-- Membership changes tell the people involved, so their lists refresh.
create function public.signal_team_change() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  row public.chat_team_members := coalesce(new, old);
begin
  perform public.signal_chat(row.channel_id, array[row.user_id], 'changed');
  return null;
end;
$$;

create trigger chat_team_members_signal
  after insert or delete on public.chat_team_members
  for each row execute function public.signal_team_change();

-- Attachments ---------------------------------------------------------------------------------

create table public.chat_attachments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  channel_id uuid not null,
  message_id uuid not null references public.chat_messages (id) on delete cascade,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 255),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  uploaded_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (channel_id, organization_id) references public.chat_channels (id, organization_id) on delete cascade,
  check (storage_path like organization_id::text || '/chat/' || channel_id::text || '/%')
);

create index chat_attachments_message_idx on public.chat_attachments (message_id);

-- Whether the caller can read the message a chat file belongs to.
create function public.can_view_chat_file(path text) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.chat_attachments a
    join public.chat_messages m on m.id = a.message_id
    where a.storage_path = path
      and m.deleted_at is null
      and public.can_read_chat_message(m.channel_id, m.created_at)
  );
$$;

revoke execute on function public.can_view_chat_file(text) from public, anon;
grant execute on function public.can_view_chat_file(text) to authenticated;

alter table public.chat_attachments enable row level security;
revoke all on public.chat_attachments from anon, authenticated;
grant select, insert, delete on public.chat_attachments to authenticated;

create policy chat_attachments_select on public.chat_attachments
  for select to authenticated
  using (public.can_view_chat_file(storage_path));
-- only onto your own message, in the same conversation
create policy chat_attachments_insert on public.chat_attachments
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and exists (
      select 1 from public.chat_messages m
      where m.id = message_id and m.sender_id = auth.uid() and m.channel_id = chat_attachments.channel_id and m.deleted_at is null
    )
  );
create policy chat_attachments_update on public.chat_attachments
  for update to authenticated
  using (false) with check (false);
create policy chat_attachments_delete on public.chat_attachments
  for delete to authenticated
  using (uploaded_by = auth.uid() and public.can_view_channel(channel_id));

-- Storage: chat files are read through their message, and written only into
-- a conversation the uploader can see.
create policy chat_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[2] = 'chat' and public.can_view_chat_file(name));

create function public.chat_folder_ok(path text) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts text[] := storage.foldername(path);
begin
  if parts[2] is distinct from 'chat' then
    return true;
  end if;
  return cardinality(parts) = 3
    and public.can_view_channel(parts[3]::uuid)
    and exists (select 1 from public.chat_channels c where c.id = parts[3]::uuid and c.organization_id::text = parts[1]);
exception
  when invalid_text_representation then
    return false;
end;
$$;

revoke execute on function public.chat_folder_ok(text) from public, anon;
grant execute on function public.chat_folder_ok(text) to authenticated;

create policy chat_files_insert on storage.objects as restrictive
  for insert to authenticated
  with check (bucket_id <> 'documents' or public.chat_folder_ok(name));
create policy chat_files_update on storage.objects as restrictive
  for update to authenticated
  using (bucket_id <> 'documents' or public.chat_folder_ok(name))
  with check (bucket_id <> 'documents' or public.chat_folder_ok(name));

-- The rules every org-scoped table carries (D115 demos, D119 viewers) ------------------------
do $$
declare
  t text;
begin
  foreach t in array array['chat_team_members', 'chat_attachments'] loop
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
