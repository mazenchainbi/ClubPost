-- ClubPost: synchronize public profile details at app startup and manage
-- unique ClubPost usernames independently from Clerk's optional username.
-- Clerk identity remains TEXT in profiles.id.

begin;

-- Fail safely if earlier client-side synchronization introduced duplicate
-- usernames. Resolve those duplicates deliberately before applying this index.
do $$
begin
  if exists (
    select 1
    from public.profiles
    where username is not null and btrim(username) <> ''
    group by lower(btrim(username))
    having count(*) > 1
  ) then
    raise exception 'DUPLICATE_PROFILE_USERNAMES: resolve duplicate usernames in public.profiles before applying this migration.';
  end if;
end;
$$;

create unique index if not exists profiles_username_case_insensitive_unique_idx
  on public.profiles (lower(username))
  where username is not null and btrim(username) <> '';

-- Synchronize only Clerk-owned public attributes. Never overwrite a ClubPost
-- username with NULL just because Clerk has no username configured.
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
  v_avatar_url text := nullif(btrim(coalesce(p_avatar_url, '')), '');
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if char_length(v_display_name) not between 1 and 120 then
    raise exception 'INVALID_DISPLAY_NAME' using errcode = '22023';
  end if;

  if v_avatar_url is not null and (
    char_length(v_avatar_url) > 2048 or v_avatar_url !~* '^https://[^[:space:]]+$'
  ) then
    v_avatar_url := null;
  end if;

  update public.profiles
  set display_name = v_display_name,
      avatar_url = v_avatar_url
  where id = v_user_id
    and role = 'user';

  if not found then
    raise exception 'STUDENT_PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;
end;
$$;

-- Students choose a public ClubPost username. This is deliberately separate
-- from Clerk's username and is protected by a case-insensitive unique index.
create or replace function public.set_my_username(p_username text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_username text := lower(regexp_replace(btrim(coalesce(p_username, '')), '^@', ''));
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;

  if v_username !~ '^[a-z0-9][a-z0-9._-]{1,22}[a-z0-9]$' then
    raise exception 'INVALID_USERNAME' using errcode = '22023';
  end if;

  if v_username = any (array[
    'admin', 'administrator', 'support', 'help', 'clubpost',
    'moderator', 'staff', 'system', 'root', 'null', 'undefined'
  ]) then
    raise exception 'RESERVED_USERNAME' using errcode = '22023';
  end if;

  update public.profiles
  set username = v_username
  where id = v_user_id
    and role = 'user';

  if not found then
    raise exception 'STUDENT_PROFILE_NOT_FOUND' using errcode = 'P0002';
  end if;

  return v_username;
exception
  when unique_violation then
    raise exception 'USERNAME_TAKEN' using errcode = '23505';
end;
$$;

-- Search works whether a student has a display name, username, or both.
-- Email addresses and other private account data are never returned.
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
  select
    p.id,
    coalesce(nullif(btrim(p.display_name), ''), nullif(p.username, ''), 'Student') as display_name,
    p.username,
    p.avatar_url
  from public.profiles p
  where p.id <> v_user_id
    and p.role = 'user'
    and p.is_discoverable = true
    and (
      position(v_query in lower(coalesce(p.display_name, ''))) > 0
      or lower(coalesce(p.username, '')) like v_query || '%'
    )
  order by
    (lower(coalesce(p.username, '')) = v_query) desc,
    (lower(coalesce(p.username, '')) like v_query || '%') desc,
    lower(coalesce(p.display_name, p.username, 'Student'))
  limit 25;
end;
$$;

revoke all on function public.sync_my_public_profile(text, text, text) from public, anon;
revoke all on function public.set_my_username(text) from public, anon;
revoke all on function public.search_student_profiles(text) from public, anon;

grant execute on function public.sync_my_public_profile(text, text, text) to authenticated;
grant execute on function public.set_my_username(text) to authenticated;
grant execute on function public.search_student_profiles(text) to authenticated;

commit;
