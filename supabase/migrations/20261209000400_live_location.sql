-- Live location sharing for an existing one-to-one student <-> club-owner conversation.
-- Coordinates are NEVER written to Postgres. Only consent and session metadata are stored.

create table if not exists public.live_location_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id bigint not null references public.conversations(id) on delete cascade,
  requester_id text not null,
  recipient_id text not null,
  duration_minutes integer not null check (duration_minutes in (15, 30, 60)),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'declined', 'ended', 'expired')),
  requester_consented_at timestamptz not null default now(),
  recipient_consented_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ended_at timestamptz,
  ended_by text,
  constraint live_location_distinct_participants check (requester_id <> recipient_id),
  constraint live_location_end_metadata check (
    (status in ('ended', 'declined', 'expired') and ended_at is not null)
    or (status in ('pending', 'active') and ended_at is null)
  )
);

create index if not exists live_location_sessions_conversation_idx
  on public.live_location_sessions (conversation_id, created_at desc);

create index if not exists live_location_sessions_expiry_idx
  on public.live_location_sessions (expires_at)
  where status in ('pending', 'active');

-- One outstanding invitation or active share per conversation.
create unique index if not exists live_location_one_open_session_per_conversation
  on public.live_location_sessions (conversation_id)
  where status in ('pending', 'active');

alter table public.live_location_sessions enable row level security;

revoke all on public.live_location_sessions from anon, authenticated;
grant select on public.live_location_sessions to authenticated;

drop policy if exists "Participants can read their live location session" on public.live_location_sessions;
create policy "Participants can read their live location session"
  on public.live_location_sessions
  for select
  to authenticated
  using (
    (auth.jwt() ->> 'sub') is not null
    and (
      requester_id = (auth.jwt() ->> 'sub')
      or recipient_id = (auth.jwt() ->> 'sub')
    )
  );

-- Return the other participant's Clerk ID only when the caller is a member of the conversation.
create or replace function public.get_live_location_peer(p_conversation_id bigint)
returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_peer_id text;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  select case
    when c.student_id = v_user_id then cl.owner_id
    when cl.owner_id = v_user_id then c.student_id
    else null
  end
  into v_peer_id
  from public.conversations c
  join public.clubs cl on cl.id = c.club_id
  where c.id = p_conversation_id
  limit 1;

  if v_peer_id is null or v_peer_id = v_user_id then
    raise exception 'CONVERSATION_ACCESS_DENIED' using errcode = '42501';
  end if;

  return v_peer_id;
end;
$$;

-- The requester has explicitly opted in by sending the invitation. The recipient
-- must separately grant device permission and accept before tracking can begin.
create or replace function public.create_live_location_invitation(
  p_conversation_id bigint,
  p_duration_minutes integer
)
returns public.live_location_sessions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_student_id text;
  v_club_owner_id text;
  v_recipient_id text;
  v_session public.live_location_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if p_duration_minutes not in (15, 30, 60) then
    raise exception 'INVALID_DURATION' using errcode = '22023';
  end if;

  select c.student_id, cl.owner_id
  into v_student_id, v_club_owner_id
  from public.conversations c
  join public.clubs cl on cl.id = c.club_id
  where c.id = p_conversation_id
  limit 1;

  if not found or v_student_id is null or v_club_owner_id is null then
    raise exception 'CONVERSATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_user_id = v_student_id then
    v_recipient_id := v_club_owner_id;
  elsif v_user_id = v_club_owner_id then
    v_recipient_id := v_student_id;
  else
    raise exception 'CONVERSATION_ACCESS_DENIED' using errcode = '42501';
  end if;

  -- Expire old outstanding sessions before inserting a new one.
  update public.live_location_sessions
  set status = 'expired', ended_at = now()
  where conversation_id = p_conversation_id
    and status in ('pending', 'active')
    and expires_at <= now();

  if exists (
    select 1
    from public.live_location_sessions s
    where s.conversation_id = p_conversation_id
      and s.status in ('pending', 'active')
      and s.expires_at > now()
  ) then
    raise exception 'LIVE_LOCATION_ALREADY_OPEN' using errcode = '23505';
  end if;

  -- Keep only a small consent/audit window; there are no coordinates to retain.
  delete from public.live_location_sessions
  where conversation_id = p_conversation_id
    and status in ('declined', 'ended', 'expired')
    and expires_at < now() - interval '7 days';

  insert into public.live_location_sessions (
    conversation_id,
    requester_id,
    recipient_id,
    duration_minutes,
    status,
    requester_consented_at,
    expires_at
  ) values (
    p_conversation_id,
    v_user_id,
    v_recipient_id,
    p_duration_minutes,
    'pending',
    now(),
    now() + interval '5 minutes'
  )
  returning * into v_session;

  return v_session;
end;
$$;

create or replace function public.accept_live_location_invitation(p_session_id uuid)
returns public.live_location_sessions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_session public.live_location_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  select * into v_session
  from public.live_location_sessions
  where id = p_session_id
  for update;

  if not found then
    raise exception 'LIVE_LOCATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_session.recipient_id <> v_user_id then
    raise exception 'ONLY_RECIPIENT_CAN_ACCEPT' using errcode = '42501';
  end if;

  if v_session.status <> 'pending' then
    raise exception 'LIVE_LOCATION_INVITATION_EXPIRED' using errcode = '22023';
  end if;

  if v_session.expires_at <= now() then
    update public.live_location_sessions
    set status = 'expired', ended_at = now()
    where id = p_session_id
    returning * into v_session;
    return v_session;
  end if;

  update public.live_location_sessions
  set status = 'active',
      recipient_consented_at = now(),
      expires_at = now() + make_interval(mins => duration_minutes)
  where id = p_session_id
  returning * into v_session;

  return v_session;
end;
$$;

create or replace function public.decline_live_location_invitation(p_session_id uuid)
returns public.live_location_sessions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_session public.live_location_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  update public.live_location_sessions
  set status = 'declined', ended_at = now(), ended_by = v_user_id
  where id = p_session_id
    and recipient_id = v_user_id
    and status = 'pending'
  returning * into v_session;

  if not found then
    raise exception 'LIVE_LOCATION_DECLINE_DENIED' using errcode = '42501';
  end if;

  return v_session;
end;
$$;

-- Either participant can stop the share. This revokes Realtime channel access
-- for any subsequent connection and marks the session closed for the other app.
create or replace function public.stop_live_location_session(p_session_id uuid)
returns public.live_location_sessions
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_session public.live_location_sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  update public.live_location_sessions
  set status = 'ended', ended_at = now(), ended_by = v_user_id
  where id = p_session_id
    and status in ('pending', 'active')
    and (requester_id = v_user_id or recipient_id = v_user_id)
  returning * into v_session;

  if not found then
    raise exception 'LIVE_LOCATION_STOP_DENIED' using errcode = '42501';
  end if;

  return v_session;
end;
$$;

revoke all on function public.get_live_location_peer(bigint) from public, anon;
revoke all on function public.create_live_location_invitation(bigint, integer) from public, anon;
revoke all on function public.accept_live_location_invitation(uuid) from public, anon;
revoke all on function public.decline_live_location_invitation(uuid) from public, anon;
revoke all on function public.stop_live_location_session(uuid) from public, anon;

grant execute on function public.get_live_location_peer(bigint) to authenticated;
grant execute on function public.create_live_location_invitation(bigint, integer) to authenticated;
grant execute on function public.accept_live_location_invitation(uuid) to authenticated;
grant execute on function public.decline_live_location_invitation(uuid) to authenticated;
grant execute on function public.stop_live_location_session(uuid) to authenticated;

-- A separate topic per participant prevents either user from publishing a
-- location under the other participant's identity. A receiver may subscribe to
-- either participant's topic only while the session is active and unexpired.
drop policy if exists "Live location participants can receive private broadcasts" on realtime.messages;
create policy "Live location participants can receive private broadcasts"
  on realtime.messages
  for select
  to authenticated
  using (
    extension = 'broadcast'
    and exists (
      select 1
      from public.live_location_sessions s
      where s.status = 'active'
        and s.expires_at > now()
        and (
          s.requester_id = (auth.jwt() ->> 'sub')
          or s.recipient_id = (auth.jwt() ->> 'sub')
        )
        and realtime.topic() in (
          'clubpost-live-location:' || s.id::text || ':' || s.requester_id,
          'clubpost-live-location:' || s.id::text || ':' || s.recipient_id
        )
    )
  );

-- RESTRICTIVE guards prevent any unrelated permissive realtime.messages policy
-- from accidentally widening access to ClubPost location topics. Other channel
-- names are unaffected so existing app features keep their own policy behavior.
drop policy if exists "Restrict ClubPost live location receivers" on realtime.messages;
create policy "Restrict ClubPost live location receivers"
  on realtime.messages
  as restrictive
  for select
  to authenticated
  using (
    realtime.topic() not like 'clubpost-live-location:%'
    or (
      extension = 'broadcast'
      and exists (
        select 1
        from public.live_location_sessions s
        where s.status = 'active'
          and s.expires_at > now()
          and (
            s.requester_id = (auth.jwt() ->> 'sub')
            or s.recipient_id = (auth.jwt() ->> 'sub')
          )
          and realtime.topic() in (
            'clubpost-live-location:' || s.id::text || ':' || s.requester_id,
            'clubpost-live-location:' || s.id::text || ':' || s.recipient_id
          )
      )
    )
  );

drop policy if exists "Live location participants can send only their own broadcasts" on realtime.messages;
create policy "Live location participants can send only their own broadcasts"
  on realtime.messages
  for insert
  to authenticated
  with check (
    extension = 'broadcast'
    and exists (
      select 1
      from public.live_location_sessions s
      where s.status = 'active'
        and s.expires_at > now()
        and (s.requester_id = (auth.jwt() ->> 'sub') or s.recipient_id = (auth.jwt() ->> 'sub'))
        and realtime.topic() = 'clubpost-live-location:' || s.id::text || ':' || (auth.jwt() ->> 'sub')
    )
  );


drop policy if exists "Restrict ClubPost live location senders" on realtime.messages;
create policy "Restrict ClubPost live location senders"
  on realtime.messages
  as restrictive
  for insert
  to authenticated
  with check (
    realtime.topic() not like 'clubpost-live-location:%'
    or (
      extension = 'broadcast'
      and exists (
        select 1
        from public.live_location_sessions s
        where s.status = 'active'
          and s.expires_at > now()
          and (s.requester_id = (auth.jwt() ->> 'sub') or s.recipient_id = (auth.jwt() ->> 'sub'))
          and realtime.topic() = 'clubpost-live-location:' || s.id::text || ':' || (auth.jwt() ->> 'sub')
      )
    )
  );
