-- ClubPost activity group chats: one private group per Build Together project and event.
-- Group membership is synchronized from collab_project_members and event_participants.
-- Clerk user IDs are stored as TEXT and read from auth.jwt()->>'sub'.

begin;

-- Profiles already exist in ClubPost. These public display fields are also used
-- by the previously delivered student-directory feature, so add them idempotently.
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists avatar_url text;

create table if not exists public.activity_group_chats (
  id uuid primary key default gen_random_uuid(),
  group_type text not null check (group_type in ('project', 'event')),
  project_id uuid null references public.collab_projects(id) on delete cascade,
  event_id uuid null references public.events(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  last_message_text text null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint activity_group_chats_source_check check (
    (group_type = 'project' and project_id is not null and event_id is null)
    or
    (group_type = 'event' and event_id is not null and project_id is null)
  )
);

create unique index if not exists activity_group_chats_project_uidx
  on public.activity_group_chats(project_id) where project_id is not null;
create unique index if not exists activity_group_chats_event_uidx
  on public.activity_group_chats(event_id) where event_id is not null;
create index if not exists activity_group_chats_last_message_idx
  on public.activity_group_chats(last_message_at desc);

create table if not exists public.activity_group_chat_members (
  group_id uuid not null references public.activity_group_chats(id) on delete cascade,
  user_id text not null,
  display_name text not null default 'Member' check (char_length(btrim(display_name)) between 1 and 120),
  avatar_url text null check (
    avatar_url is null
    or (char_length(avatar_url) <= 2048 and avatar_url ~* '^https://[^[:space:]]+$')
  ),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index if not exists activity_group_chat_members_user_idx
  on public.activity_group_chat_members(user_id, joined_at desc);

create table if not exists public.activity_group_chat_messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.activity_group_chats(id) on delete cascade,
  sender_id text not null,
  sender_name text not null check (char_length(btrim(sender_name)) between 1 and 120),
  sender_avatar_url text null check (
    sender_avatar_url is null
    or (char_length(sender_avatar_url) <= 2048 and sender_avatar_url ~* '^https://[^[:space:]]+$')
  ),
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists activity_group_chat_messages_group_created_idx
  on public.activity_group_chat_messages(group_id, created_at desc);

alter table public.activity_group_chats enable row level security;
alter table public.activity_group_chat_members enable row level security;
alter table public.activity_group_chat_messages enable row level security;

revoke all on table public.activity_group_chats from anon, authenticated;
revoke all on table public.activity_group_chat_members from anon, authenticated;
revoke all on table public.activity_group_chat_messages from anon, authenticated;
grant select on table public.activity_group_chats to authenticated;
grant select on table public.activity_group_chat_members to authenticated;
grant select, insert on table public.activity_group_chat_messages to authenticated;

-- SECURITY DEFINER helper avoids RLS recursion when policies need to check membership.
create or replace function public.is_activity_group_chat_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.activity_group_chat_members m
    where m.group_id = p_group_id
      and m.user_id = auth.jwt() ->> 'sub'
  );
$$;

revoke all on function public.is_activity_group_chat_member(uuid) from public, anon;
grant execute on function public.is_activity_group_chat_member(uuid) to authenticated;

drop policy if exists "Members can read their activity group chats" on public.activity_group_chats;
create policy "Members can read their activity group chats"
  on public.activity_group_chats for select to authenticated
  using (public.is_activity_group_chat_member(id));

drop policy if exists "Members can read activity group membership" on public.activity_group_chat_members;
create policy "Members can read activity group membership"
  on public.activity_group_chat_members for select to authenticated
  using (public.is_activity_group_chat_member(group_id));

drop policy if exists "Members can read activity group messages" on public.activity_group_chat_messages;
create policy "Members can read activity group messages"
  on public.activity_group_chat_messages for select to authenticated
  using (public.is_activity_group_chat_member(group_id));

drop policy if exists "Members can send activity group messages as themselves" on public.activity_group_chat_messages;
create policy "Members can send activity group messages as themselves"
  on public.activity_group_chat_messages for insert to authenticated
  with check (
    sender_id = (auth.jwt() ->> 'sub')
    and public.is_activity_group_chat_member(group_id)
  );

-- Automatically create one room whenever a Build Together project is created.
create or replace function public.create_project_activity_group_chat()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.activity_group_chats(group_type, project_id, title)
  values ('project', new.id, new.title)
  on conflict (project_id) where project_id is not null do nothing;
  return new;
end;
$$;

drop trigger if exists collab_projects_create_activity_group_chat on public.collab_projects;
create trigger collab_projects_create_activity_group_chat
after insert on public.collab_projects
for each row execute function public.create_project_activity_group_chat();

-- Project membership is the authority for project-group membership.
create or replace function public.sync_project_activity_group_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
begin
  if tg_op = 'INSERT' then
    select g.id into v_group_id
    from public.activity_group_chats g
    where g.project_id = new.project_id;

    if v_group_id is not null then
      insert into public.activity_group_chat_members(group_id, user_id, display_name, avatar_url)
      values (v_group_id, new.user_id, new.member_name, new.member_avatar_url)
      on conflict (group_id, user_id) do update
      set display_name = excluded.display_name,
          avatar_url = excluded.avatar_url;
    end if;
    return new;
  end if;

  select g.id into v_group_id
  from public.activity_group_chats g
  where g.project_id = old.project_id;

  if v_group_id is not null then
    delete from public.activity_group_chat_members
    where group_id = v_group_id and user_id = old.user_id;
  end if;
  return old;
end;
$$;

drop trigger if exists collab_project_members_sync_activity_group on public.collab_project_members;
create trigger collab_project_members_sync_activity_group
after insert or delete on public.collab_project_members
for each row execute function public.sync_project_activity_group_membership();

-- Automatically create one room whenever an event is created.
create or replace function public.create_event_activity_group_chat()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.activity_group_chats(group_type, event_id, title)
  values ('event', new.id, new.title)
  on conflict (event_id) where event_id is not null do nothing;
  return new;
end;
$$;

drop trigger if exists events_create_activity_group_chat on public.events;
create trigger events_create_activity_group_chat
after insert on public.events
for each row execute function public.create_event_activity_group_chat();

-- Event RSVP membership is the authority for event-group membership.
create or replace function public.sync_event_activity_group_membership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_group_id uuid;
  v_display_name text;
  v_avatar_url text;
begin
  if tg_op = 'INSERT' then
    select g.id into v_group_id
    from public.activity_group_chats g
    where g.event_id = new.event_id;

    if v_group_id is not null then
      select
        coalesce(nullif(btrim(p.display_name), ''),
          case when e.creator_id = new.user_id then e.creator_name else 'Student' end),
        case
          when p.avatar_url is not null
            and char_length(p.avatar_url) <= 2048
            and p.avatar_url ~* '^https://[^[:space:]]+$'
          then p.avatar_url
          else null
        end
      into v_display_name, v_avatar_url
      from public.events e
      left join public.profiles p on p.id = new.user_id
      where e.id = new.event_id;

      insert into public.activity_group_chat_members(group_id, user_id, display_name, avatar_url)
      values (v_group_id, new.user_id, left(coalesce(v_display_name, 'Student'), 120), v_avatar_url)
      on conflict (group_id, user_id) do update
      set display_name = excluded.display_name,
          avatar_url = excluded.avatar_url;
    end if;
    return new;
  end if;

  select g.id into v_group_id
  from public.activity_group_chats g
  where g.event_id = old.event_id;

  if v_group_id is not null then
    delete from public.activity_group_chat_members
    where group_id = v_group_id and user_id = old.user_id;
  end if;
  return old;
end;
$$;

drop trigger if exists event_participants_sync_activity_group on public.event_participants;
create trigger event_participants_sync_activity_group
after insert or delete on public.event_participants
for each row execute function public.sync_event_activity_group_membership();

-- Refresh the event-group member snapshots when a user's public profile changes.
-- Project team names continue to use the role/name captured in the accepted application.
create or replace function public.sync_event_group_member_profile()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.activity_group_chat_members m
  set display_name = left(coalesce(nullif(btrim(new.display_name), ''), m.display_name), 120),
      avatar_url = case
        when new.avatar_url is not null
          and char_length(new.avatar_url) <= 2048
          and new.avatar_url ~* '^https://[^[:space:]]+$'
        then new.avatar_url
        else null
      end
  from public.activity_group_chats g
  where g.id = m.group_id
    and g.group_type = 'event'
    and m.user_id = new.id;
  return new;
end;
$$;

drop trigger if exists profiles_sync_event_group_member on public.profiles;
create trigger profiles_sync_event_group_member
after insert or update of display_name, avatar_url on public.profiles
for each row execute function public.sync_event_group_member_profile();

-- Keep room names current if project/event titles are edited in the future.
create or replace function public.sync_activity_group_chat_title()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_table_name = 'collab_projects' then
    update public.activity_group_chats set title = new.title where project_id = new.id;
  elsif tg_table_name = 'events' then
    update public.activity_group_chats set title = new.title where event_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists collab_projects_sync_activity_group_title on public.collab_projects;
create trigger collab_projects_sync_activity_group_title
after update of title on public.collab_projects
for each row when (old.title is distinct from new.title)
execute function public.sync_activity_group_chat_title();

drop trigger if exists events_sync_activity_group_title on public.events;
create trigger events_sync_activity_group_title
after update of title on public.events
for each row when (old.title is distinct from new.title)
execute function public.sync_activity_group_chat_title();

-- Keep the inbox preview and sort order current after each message.
create or replace function public.update_activity_group_chat_preview()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.activity_group_chats
  set last_message_text = left(new.content, 240),
      last_message_at = new.created_at
  where id = new.group_id;
  return new;
end;
$$;

drop trigger if exists activity_group_chat_messages_update_preview on public.activity_group_chat_messages;
create trigger activity_group_chat_messages_update_preview
after insert on public.activity_group_chat_messages
for each row execute function public.update_activity_group_chat_preview();

-- The server, not the client, supplies the sender label/avatar from the current
-- membership row. A client cannot impersonate another group member by changing UI fields.
create or replace function public.set_activity_group_message_sender()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_member_name text;
  v_avatar_url text;
begin
  select m.display_name, m.avatar_url
  into v_member_name, v_avatar_url
  from public.activity_group_chat_members m
  where m.group_id = new.group_id
    and m.user_id = (auth.jwt() ->> 'sub');

  if not found then
    raise exception 'GROUP_CHAT_ACCESS_DENIED' using errcode = '42501';
  end if;

  new.sender_id := auth.jwt() ->> 'sub';
  new.sender_name := v_member_name;
  new.sender_avatar_url := v_avatar_url;
  return new;
end;
$$;

drop trigger if exists activity_group_chat_messages_set_sender on public.activity_group_chat_messages;
create trigger activity_group_chat_messages_set_sender
before insert on public.activity_group_chat_messages
for each row execute function public.set_activity_group_message_sender();

-- Backfill rooms for existing projects/events, then copy their current members.
insert into public.activity_group_chats(group_type, project_id, title)
select 'project', p.id, p.title
from public.collab_projects p
on conflict (project_id) where project_id is not null do nothing;

insert into public.activity_group_chats(group_type, event_id, title)
select 'event', e.id, e.title
from public.events e
on conflict (event_id) where event_id is not null do nothing;

insert into public.activity_group_chat_members(group_id, user_id, display_name, avatar_url)
select g.id, m.user_id, m.member_name, m.member_avatar_url
from public.collab_project_members m
join public.activity_group_chats g on g.project_id = m.project_id
on conflict (group_id, user_id) do update
set display_name = excluded.display_name,
    avatar_url = excluded.avatar_url;

insert into public.activity_group_chat_members(group_id, user_id, display_name, avatar_url)
select
  g.id,
  ep.user_id,
  left(coalesce(nullif(btrim(p.display_name), ''),
    case when e.creator_id = ep.user_id then e.creator_name else 'Student' end), 120),
  case
    when p.avatar_url is not null
      and char_length(p.avatar_url) <= 2048
      and p.avatar_url ~* '^https://[^[:space:]]+$'
    then p.avatar_url
    else null
  end
from public.event_participants ep
join public.events e on e.id = ep.event_id
join public.activity_group_chats g on g.event_id = ep.event_id
left join public.profiles p on p.id = ep.user_id
on conflict (group_id, user_id) do update
set display_name = excluded.display_name,
    avatar_url = excluded.avatar_url;

-- Return the room only when the caller is a current member of its source item.
create or replace function public.get_activity_group_chat_id(
  p_group_type text,
  p_source_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_group_id uuid;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if p_group_type = 'project' then
    select g.id into v_group_id
    from public.activity_group_chats g
    join public.collab_project_members m on m.project_id = g.project_id
    where g.project_id = p_source_id and m.user_id = v_user_id;
  elsif p_group_type = 'event' then
    select g.id into v_group_id
    from public.activity_group_chats g
    join public.event_participants ep on ep.event_id = g.event_id
    where g.event_id = p_source_id and ep.user_id = v_user_id;
  else
    raise exception 'INVALID_GROUP_TYPE' using errcode = '22023';
  end if;

  if v_group_id is null then
    raise exception 'GROUP_CHAT_ACCESS_DENIED' using errcode = '42501';
  end if;

  return v_group_id;
end;
$$;

revoke all on function public.get_activity_group_chat_id(text, uuid) from public, anon;
grant execute on function public.get_activity_group_chat_id(text, uuid) to authenticated;

-- Inbox list: only rooms for which the caller is currently a member.
create or replace function public.get_my_activity_group_chats()
returns table (
  id uuid,
  group_type text,
  project_id uuid,
  event_id uuid,
  title text,
  last_message_text text,
  last_message_at timestamptz,
  member_count integer
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  return query
  select
    g.id,
    g.group_type,
    g.project_id,
    g.event_id,
    g.title,
    g.last_message_text,
    g.last_message_at,
    (select count(*)::integer from public.activity_group_chat_members m where m.group_id = g.id)
  from public.activity_group_chats g
  where exists (
    select 1 from public.activity_group_chat_members m
    where m.group_id = g.id and m.user_id = v_user_id
  )
  order by g.last_message_at desc, g.created_at desc
  limit 100;
end;
$$;

revoke all on function public.get_my_activity_group_chats() from public, anon;
grant execute on function public.get_my_activity_group_chats() to authenticated;

-- Realtime Postgres Changes is used for group messages and inbox preview updates.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'activity_group_chat_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.activity_group_chat_messages';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'activity_group_chats'
    ) then
      execute 'alter publication supabase_realtime add table public.activity_group_chats';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'activity_group_chat_members'
    ) then
      execute 'alter publication supabase_realtime add table public.activity_group_chat_members';
    end if;
  end if;
end;
$$;

commit;
