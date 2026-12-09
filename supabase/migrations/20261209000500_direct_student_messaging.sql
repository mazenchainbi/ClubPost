-- ClubPost: student directory + one-to-one student messaging.
-- Clerk IDs remain TEXT. Public profile fields are intentionally limited to
-- display name, username and avatar; email addresses are never searchable.

begin;

-- The app already uses public.profiles(id, role). Add only fields needed for
-- student discovery; the existing role and identity columns are preserved.
alter table public.profiles
  add column if not exists display_name text,
  add column if not exists username text,
  add column if not exists avatar_url text,
  add column if not exists is_discoverable boolean not null default true;

create index if not exists profiles_student_directory_display_name_idx
  on public.profiles (lower(display_name))
  where role = 'user' and is_discoverable = true and display_name is not null;

create index if not exists profiles_student_directory_username_idx
  on public.profiles (lower(username))
  where role = 'user' and is_discoverable = true and username is not null;

create table if not exists public.direct_conversations (
  id uuid primary key default gen_random_uuid(),
  participant_one_id text not null references public.profiles(id) on delete cascade,
  participant_two_id text not null references public.profiles(id) on delete cascade,
  created_by text not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  last_message_text text,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint direct_conversations_distinct_participants
    check (participant_one_id <> participant_two_id),
  constraint direct_conversations_sorted_participants
    check (participant_one_id < participant_two_id),
  constraint direct_conversations_creator_is_participant
    check (created_by = participant_one_id or created_by = participant_two_id)
);

create unique index if not exists direct_conversations_pair_unique_idx
  on public.direct_conversations (participant_one_id, participant_two_id);

create index if not exists direct_conversations_participant_one_idx
  on public.direct_conversations (participant_one_id, last_message_at desc);

create index if not exists direct_conversations_participant_two_idx
  on public.direct_conversations (participant_two_id, last_message_at desc);

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  direct_conversation_id uuid not null
    references public.direct_conversations(id) on delete cascade,
  sender_id text not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists direct_messages_conversation_created_idx
  on public.direct_messages (direct_conversation_id, created_at asc);

alter table public.direct_conversations enable row level security;
alter table public.direct_messages enable row level security;

-- Clients can read only their own direct threads and messages. All writes go
-- through SECURITY DEFINER RPCs that validate membership and request state.
revoke all on public.direct_conversations from anon, authenticated;
revoke all on public.direct_messages from anon, authenticated;
grant select on public.direct_conversations to authenticated;
grant select on public.direct_messages to authenticated;

drop policy if exists "Direct conversation participants can read their threads"
  on public.direct_conversations;
create policy "Direct conversation participants can read their threads"
  on public.direct_conversations
  for select
  to authenticated
  using (
    (auth.jwt() ->> 'sub') is not null
    and (
      participant_one_id = (auth.jwt() ->> 'sub')
      or participant_two_id = (auth.jwt() ->> 'sub')
    )
  );

drop policy if exists "Direct conversation participants can read messages"
  on public.direct_messages;
create policy "Direct conversation participants can read messages"
  on public.direct_messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.direct_conversations d
      where d.id = direct_messages.direct_conversation_id
        and (
          d.participant_one_id = (auth.jwt() ->> 'sub')
          or d.participant_two_id = (auth.jwt() ->> 'sub')
        )
    )
  );

-- Synchronize only the authenticated user's own Clerk public profile.
create or replace function public.sync_my_public_profile(
  p_display_name text,
  p_username text,
  p_avatar_url text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_display_name text := left(btrim(coalesce(p_display_name, '')), 120);
  v_username text := nullif(left(lower(btrim(coalesce(p_username, ''))), 64), '');
  v_avatar_url text := nullif(btrim(coalesce(p_avatar_url, '')), '');
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if char_length(v_display_name) not between 1 and 120 then
    raise exception 'INVALID_DISPLAY_NAME' using errcode = '22023';
  end if;

  if v_username is not null and v_username !~ '^[a-z0-9_.-]{2,64}$' then
    v_username := null;
  end if;

  if v_avatar_url is not null and (
    char_length(v_avatar_url) > 2048 or v_avatar_url !~* '^https://[^[:space:]]+$'
  ) then
    v_avatar_url := null;
  end if;

  update public.profiles
  set display_name = v_display_name,
      username = v_username,
      avatar_url = v_avatar_url
  where id = v_user_id;

  if not found then
    raise exception 'PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

-- Search returns only a small, non-sensitive public profile projection.
create or replace function public.search_student_profiles(p_query text)
returns table (
  id text,
  display_name text,
  username text,
  avatar_url text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_query text := lower(regexp_replace(btrim(coalesce(p_query, '')), '^@', ''));
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if char_length(v_query) < 2 or char_length(v_query) > 64 then
    return;
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id and p.role = 'user'
  ) then
    raise exception 'STUDENT_ACCOUNT_REQUIRED' using errcode = '42501';
  end if;

  return query
  select p.id, p.display_name, p.username, p.avatar_url
  from public.profiles p
  where p.id <> v_user_id
    and p.role = 'user'
    and p.is_discoverable = true
    and p.display_name is not null
    and (
      position(v_query in lower(p.display_name)) > 0
      or coalesce(left(lower(p.username), char_length(v_query)) = v_query, false)
    )
  order by
    (lower(coalesce(p.username, '')) = v_query) desc,
    (lower(coalesce(p.username, '')) like v_query || '%') desc,
    lower(p.display_name)
  limit 25;
end;
$$;

-- Create/reuse a one-to-one student conversation. The first participant to
-- start it is the requester; the other participant must accept the request.
create or replace function public.start_direct_conversation(p_target_user_id text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_current_role text;
  v_target_role text;
  v_target_discoverable boolean;
  v_one text;
  v_two text;
  v_conversation_id uuid;
  v_status text;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  if p_target_user_id is null or btrim(p_target_user_id) = '' or p_target_user_id = v_user_id then
    raise exception 'INVALID_RECIPIENT' using errcode = '22023';
  end if;

  select p.role into v_current_role
  from public.profiles p where p.id = v_user_id;
  if v_current_role is distinct from 'user' then
    raise exception 'STUDENT_ACCOUNT_REQUIRED' using errcode = '42501';
  end if;

  select p.role, p.is_discoverable
  into v_target_role, v_target_discoverable
  from public.profiles p
  where p.id = p_target_user_id;
  if not found or v_target_role is distinct from 'user' or v_target_discoverable is distinct from true then
    raise exception 'STUDENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_one := least(v_user_id, p_target_user_id);
  v_two := greatest(v_user_id, p_target_user_id);

  select d.id, d.status
  into v_conversation_id, v_status
  from public.direct_conversations d
  where d.participant_one_id = v_one
    and d.participant_two_id = v_two;

  if found then
    if v_status = 'declined' then
      raise exception 'MESSAGE_REQUEST_DECLINED' using errcode = '42501';
    end if;
    return v_conversation_id;
  end if;

  insert into public.direct_conversations (
    participant_one_id, participant_two_id, created_by, status
  ) values (
    v_one, v_two, v_user_id, 'pending'
  )
  on conflict (participant_one_id, participant_two_id) do nothing
  returning id into v_conversation_id;

  if v_conversation_id is null then
    select d.id, d.status
    into v_conversation_id, v_status
    from public.direct_conversations d
    where d.participant_one_id = v_one
      and d.participant_two_id = v_two;
  end if;

  if v_status = 'declined' then
    raise exception 'MESSAGE_REQUEST_DECLINED' using errcode = '42501';
  end if;
  return v_conversation_id;
end;
$$;

-- Inbox returns only the caller's conversations and the other participant's
-- public name/avatar. A pending request appears to its recipient only after
-- the requester sends the first message.
create or replace function public.get_my_direct_conversations()
returns table (
  id uuid,
  peer_id text,
  peer_name text,
  peer_username text,
  peer_avatar_url text,
  status text,
  created_by text,
  last_message_text text,
  last_message_at timestamptz,
  created_at timestamptz
)
language plpgsql
stable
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
    d.id,
    p.id,
    coalesce(p.display_name, p.username, 'Student'),
    p.username,
    p.avatar_url,
    d.status,
    d.created_by,
    d.last_message_text,
    d.last_message_at,
    d.created_at
  from public.direct_conversations d
  join public.profiles p
    on p.id = case
      when d.participant_one_id = v_user_id then d.participant_two_id
      else d.participant_one_id
    end
  where (d.participant_one_id = v_user_id or d.participant_two_id = v_user_id)
    and d.status in ('pending', 'accepted')
    and (
      d.status = 'accepted'
      or d.created_by = v_user_id
      or exists (
        select 1
        from public.direct_messages dm
        where dm.direct_conversation_id = d.id
      )
    )
  order by d.last_message_at desc, d.created_at desc
  limit 100;
end;
$$;

-- Only the recipient of a pending request can accept it.
create or replace function public.accept_direct_message_request(p_conversation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_result uuid;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  update public.direct_conversations d
  set status = 'accepted', updated_at = now()
  where d.id = p_conversation_id
    and (d.participant_one_id = v_user_id or d.participant_two_id = v_user_id)
    and d.created_by <> v_user_id
    and d.status = 'pending'
  returning d.id into v_result;

  if v_result is null then
    raise exception 'MESSAGE_REQUEST_ACCEPT_DENIED' using errcode = '42501';
  end if;
  return v_result;
end;
$$;

-- Declining hides this thread from the inbox and prevents the requester from
-- sending further messages or repeatedly recreating the same request.
create or replace function public.decline_direct_message_request(p_conversation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_result uuid;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  update public.direct_conversations d
  set status = 'declined', updated_at = now()
  where d.id = p_conversation_id
    and (d.participant_one_id = v_user_id or d.participant_two_id = v_user_id)
    and d.created_by <> v_user_id
    and d.status = 'pending'
  returning d.id into v_result;

  if v_result is null then
    raise exception 'MESSAGE_REQUEST_DECLINE_DENIED' using errcode = '42501';
  end if;
  return v_result;
end;
$$;

-- During the pending phase, the requester may send exactly one message. The
-- recipient must accept before either participant can continue chatting.
create or replace function public.send_direct_message(
  p_conversation_id uuid,
  p_content text
)
returns public.direct_messages
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_conversation public.direct_conversations%rowtype;
  v_message public.direct_messages%rowtype;
  v_content text := btrim(coalesce(p_content, ''));
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  if char_length(v_content) not between 1 and 2000 then
    raise exception 'INVALID_MESSAGE_CONTENT' using errcode = '22023';
  end if;

  select * into v_conversation
  from public.direct_conversations d
  where d.id = p_conversation_id
    and (d.participant_one_id = v_user_id or d.participant_two_id = v_user_id)
  for update;

  if not found then
    raise exception 'DIRECT_CONVERSATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_conversation.status = 'pending' then
    if v_conversation.created_by <> v_user_id or exists (
      select 1 from public.direct_messages dm
      where dm.direct_conversation_id = p_conversation_id
    ) then
      raise exception 'MESSAGE_REQUEST_MUST_BE_ACCEPTED' using errcode = '42501';
    end if;
  elsif v_conversation.status <> 'accepted' then
    raise exception 'DIRECT_CONVERSATION_NOT_ACTIVE' using errcode = '42501';
  end if;

  insert into public.direct_messages (direct_conversation_id, sender_id, content)
  values (p_conversation_id, v_user_id, v_content)
  returning * into v_message;

  update public.direct_conversations
  set last_message_text = left(v_content, 300),
      last_message_at = v_message.created_at,
      updated_at = now()
  where id = p_conversation_id;

  return v_message;
end;
$$;

revoke all on function public.sync_my_public_profile(text, text, text) from public, anon;
revoke all on function public.search_student_profiles(text) from public, anon;
revoke all on function public.start_direct_conversation(text) from public, anon;
revoke all on function public.get_my_direct_conversations() from public, anon;
revoke all on function public.accept_direct_message_request(uuid) from public, anon;
revoke all on function public.decline_direct_message_request(uuid) from public, anon;
revoke all on function public.send_direct_message(uuid, text) from public, anon;

grant execute on function public.sync_my_public_profile(text, text, text) to authenticated;
grant execute on function public.search_student_profiles(text) to authenticated;
grant execute on function public.start_direct_conversation(text) to authenticated;
grant execute on function public.get_my_direct_conversations() to authenticated;
grant execute on function public.accept_direct_message_request(uuid) to authenticated;
grant execute on function public.decline_direct_message_request(uuid) to authenticated;
grant execute on function public.send_direct_message(uuid, text) to authenticated;

-- Enable Postgres Changes for direct inbox/chat updates without enabling public
-- table access. Skip safely if this project has not created the publication.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'direct_conversations'
    ) then
      execute 'alter publication supabase_realtime add table public.direct_conversations';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'direct_messages'
    ) then
      execute 'alter publication supabase_realtime add table public.direct_messages';
    end if;
  end if;
end;
$$;

commit;
