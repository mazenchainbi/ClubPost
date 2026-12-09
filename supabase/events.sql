-- ClubPost community events with capacity-safe RSVPs.
-- Run in Supabase Dashboard -> SQL Editor.
-- The authenticated Clerk user ID is read from auth.jwt()->>'sub' and stored as TEXT.

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  creator_id text not null,
  creator_name text not null check (char_length(btrim(creator_name)) between 1 and 120),
  creator_avatar_url text null check (
    creator_avatar_url is null
    or (char_length(creator_avatar_url) <= 2048 and creator_avatar_url ~* '^https://[^[:space:]]+$')
  ),
  category text not null check (category in ('project', 'workshop', 'meetup', 'football', 'other')),
  title text not null check (char_length(btrim(title)) between 4 and 100),
  description text not null check (char_length(btrim(description)) between 10 and 2000),
  schedule text null check (schedule is null or char_length(btrim(schedule)) <= 120),
  location text null check (location is null or char_length(btrim(location)) <= 160),
  max_participants integer not null check (max_participants between 2 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.event_participants (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id text not null,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists events_created_at_idx
  on public.events (created_at desc);
create index if not exists events_category_created_at_idx
  on public.events (category, created_at desc);
create index if not exists event_participants_user_idx
  on public.event_participants (user_id, joined_at desc);

alter table public.events enable row level security;
alter table public.event_participants enable row level security;

-- Clients may read events and delete only their own events. Creation and RSVP
-- writes must go through the guarded RPC functions below.
revoke all on table public.events from anon, authenticated;
grant select, delete on table public.events to authenticated;

drop policy if exists "Signed-in members can read events" on public.events;
create policy "Signed-in members can read events"
  on public.events for select to authenticated
  using ((auth.jwt() ->> 'sub') is not null);

drop policy if exists "Creators can delete their own events" on public.events;
create policy "Creators can delete their own events"
  on public.events for delete to authenticated
  using (creator_id = (auth.jwt() ->> 'sub'));

-- Participant rows are deliberately not directly readable or writable by the
-- app. get_events() returns only aggregate counts and the caller's own RSVP flag.
revoke all on table public.event_participants from anon, authenticated;

create or replace function public.create_event(
  p_title text,
  p_description text,
  p_category text,
  p_max_participants integer,
  p_schedule text,
  p_location text,
  p_creator_name text,
  p_creator_avatar_url text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_event_id uuid;
  v_creator_name text := left(btrim(coalesce(p_creator_name, 'Student')), 120);
  v_avatar_url text := p_creator_avatar_url;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if char_length(btrim(coalesce(p_title, ''))) not between 4 and 100 then
    raise exception 'INVALID_EVENT_TITLE' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) not between 10 and 2000 then
    raise exception 'INVALID_EVENT_DESCRIPTION' using errcode = '22023';
  end if;
  if p_category is null or p_category not in ('project', 'workshop', 'meetup', 'football', 'other') then
    raise exception 'INVALID_EVENT_CATEGORY' using errcode = '22023';
  end if;
  if p_max_participants is null or p_max_participants not between 2 and 500 then
    raise exception 'INVALID_EVENT_CAPACITY' using errcode = '22023';
  end if;
  if p_schedule is not null and char_length(btrim(p_schedule)) > 120 then
    raise exception 'EVENT_SCHEDULE_TOO_LONG' using errcode = '22023';
  end if;
  if p_location is not null and char_length(btrim(p_location)) > 160 then
    raise exception 'EVENT_LOCATION_TOO_LONG' using errcode = '22023';
  end if;
  if v_avatar_url is not null and (char_length(v_avatar_url) > 2048 or v_avatar_url !~* '^https://[^[:space:]]+$') then
    v_avatar_url := null;
  end if;

  insert into public.events (
    creator_id, creator_name, creator_avatar_url, category, title, description,
    schedule, location, max_participants
  ) values (
    v_user_id,
    coalesce(nullif(v_creator_name, ''), 'Student'),
    v_avatar_url,
    p_category,
    btrim(p_title),
    btrim(p_description),
    nullif(btrim(coalesce(p_schedule, '')), ''),
    nullif(btrim(coalesce(p_location, '')), ''),
    p_max_participants
  )
  returning id into v_event_id;

  -- The organizer occupies one of the available participant slots.
  insert into public.event_participants (event_id, user_id)
  values (v_event_id, v_user_id);

  return v_event_id;
end;
$$;

create or replace function public.get_events()
returns table (
  id uuid,
  creator_id text,
  creator_name text,
  creator_avatar_url text,
  category text,
  title text,
  description text,
  schedule text,
  location text,
  max_participants integer,
  participant_count integer,
  joined_by_me boolean,
  created_at timestamptz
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
    e.id,
    e.creator_id,
    e.creator_name,
    e.creator_avatar_url,
    e.category,
    e.title,
    e.description,
    e.schedule,
    e.location,
    e.max_participants,
    (select count(*)::integer from public.event_participants ep where ep.event_id = e.id),
    exists (
      select 1 from public.event_participants ep
      where ep.event_id = e.id and ep.user_id = v_user_id
    ),
    e.created_at
  from public.events e
  order by e.created_at desc
  limit 100;
end;
$$;

create or replace function public.join_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_event public.events%rowtype;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  -- Serialize joins for this event. Concurrent requests wait here, then see
  -- the updated participant count before deciding whether a slot is available.
  select * into v_event
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'EVENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = p_event_id;

  if exists (
    select 1 from public.event_participants ep
    where ep.event_id = p_event_id and ep.user_id = v_user_id
  ) then
    return jsonb_build_object('status', 'already_joined', 'participant_count', v_count);
  end if;

  if v_count >= v_event.max_participants then
    return jsonb_build_object('status', 'full', 'participant_count', v_count);
  end if;

  insert into public.event_participants (event_id, user_id)
  values (p_event_id, v_user_id);

  return jsonb_build_object('status', 'joined', 'participant_count', v_count + 1);
end;
$$;

create or replace function public.leave_event(p_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_event public.events%rowtype;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  select * into v_event
  from public.events e
  where e.id = p_event_id
  for update;

  if not found then
    raise exception 'EVENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_event.creator_id = v_user_id then
    raise exception 'EVENT_CREATOR_CANNOT_LEAVE' using errcode = '42501';
  end if;

  delete from public.event_participants ep
  where ep.event_id = p_event_id and ep.user_id = v_user_id;

  select count(*)::integer into v_count
  from public.event_participants ep
  where ep.event_id = p_event_id;

  return jsonb_build_object('status', 'left', 'participant_count', v_count);
end;
$$;

revoke all on function public.create_event(text, text, text, integer, text, text, text, text) from public, anon;
revoke all on function public.get_events() from public, anon;
revoke all on function public.join_event(uuid) from public, anon;
revoke all on function public.leave_event(uuid) from public, anon;
grant execute on function public.create_event(text, text, text, integer, text, text, text, text) to authenticated;
grant execute on function public.get_events() to authenticated;
grant execute on function public.join_event(uuid) to authenticated;
grant execute on function public.leave_event(uuid) to authenticated;
