-- ClubPost: Build Together project board.
-- Clerk user IDs are kept as TEXT and validated from auth.jwt()->>'sub'.
-- All writes and sensitive reads go through SECURITY DEFINER RPCs; clients do not
-- receive direct table permissions. Project acceptance serializes on the project row.

create table if not exists public.collab_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  owner_name text not null check (char_length(btrim(owner_name)) between 1 and 120),
  owner_avatar_url text null check (
    owner_avatar_url is null or
    (char_length(owner_avatar_url) <= 2048 and owner_avatar_url ~* '^https://[^[:space:]]+$')
  ),
  title text not null check (char_length(btrim(title)) between 4 and 100),
  description text not null check (char_length(btrim(description)) between 20 and 2500),
  project_url text null check (
    project_url is null or
    (char_length(project_url) <= 2048 and project_url ~* '^https://[^[:space:]]+$')
  ),
  required_roles text[] not null,
  skills text[] not null default array[]::text[],
  max_members integer not null check (max_members between 2 and 20),
  status text not null default 'recruiting'
    check (status in ('recruiting', 'paused', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.collab_project_members (
  project_id uuid not null references public.collab_projects(id) on delete cascade,
  user_id text not null,
  member_name text not null check (char_length(btrim(member_name)) between 1 and 120),
  member_avatar_url text null check (
    member_avatar_url is null or
    (char_length(member_avatar_url) <= 2048 and member_avatar_url ~* '^https://[^[:space:]]+$')
  ),
  role_name text not null check (char_length(btrim(role_name)) between 2 and 60),
  joined_at timestamptz not null default now(),
  primary key (project_id, user_id)
);

create table if not exists public.collab_project_applications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.collab_projects(id) on delete cascade,
  applicant_id text not null,
  applicant_name text not null check (char_length(btrim(applicant_name)) between 1 and 120),
  applicant_avatar_url text null check (
    applicant_avatar_url is null or
    (char_length(applicant_avatar_url) <= 2048 and applicant_avatar_url ~* '^https://[^[:space:]]+$')
  ),
  preferred_role text not null check (char_length(btrim(preferred_role)) between 2 and 60),
  message text not null default '' check (char_length(message) <= 600),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, applicant_id)
);

create index if not exists collab_projects_status_created_idx
  on public.collab_projects (status, created_at desc);
create index if not exists collab_projects_owner_created_idx
  on public.collab_projects (owner_id, created_at desc);
create index if not exists collab_project_members_user_idx
  on public.collab_project_members (user_id, joined_at desc);
create index if not exists collab_project_applications_project_status_idx
  on public.collab_project_applications (project_id, status, created_at asc);
create index if not exists collab_project_applications_user_idx
  on public.collab_project_applications (applicant_id, updated_at desc);

alter table public.collab_projects enable row level security;
alter table public.collab_project_members enable row level security;
alter table public.collab_project_applications enable row level security;

revoke all on table public.collab_projects from anon, authenticated;
revoke all on table public.collab_project_members from anon, authenticated;
revoke all on table public.collab_project_applications from anon, authenticated;

create or replace function public.create_collab_project(
  p_title text,
  p_description text,
  p_project_url text,
  p_required_roles text[],
  p_skills text[],
  p_max_members integer,
  p_owner_name text,
  p_owner_avatar_url text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_project_id uuid;
  v_roles text[];
  v_skills text[];
  v_role text;
  v_skill text;
  v_owner_name text := left(btrim(coalesce(p_owner_name, 'Student')), 120);
  v_avatar text := p_owner_avatar_url;
  v_url text := nullif(btrim(coalesce(p_project_url, '')), '');
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  if char_length(btrim(coalesce(p_title, ''))) not between 4 and 100 then
    raise exception 'INVALID_PROJECT_TITLE' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_description, ''))) not between 20 and 2500 then
    raise exception 'INVALID_PROJECT_DESCRIPTION' using errcode = '22023';
  end if;
  if p_max_members is null or p_max_members not between 2 and 20 then
    raise exception 'INVALID_PROJECT_CAPACITY' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct btrim(role_value)), array[]::text[])
    into v_roles
  from unnest(coalesce(p_required_roles, array[]::text[])) as role_values(role_value)
  where btrim(role_value) <> '';
  if coalesce(array_length(v_roles, 1), 0) not between 1 and 8 then
    raise exception 'INVALID_PROJECT_ROLES' using errcode = '22023';
  end if;
  foreach v_role in array v_roles loop
    if char_length(v_role) not between 2 and 60 then
      raise exception 'INVALID_PROJECT_ROLE_LENGTH' using errcode = '22023';
    end if;
  end loop;

  select coalesce(array_agg(distinct btrim(skill_value)), array[]::text[])
    into v_skills
  from unnest(coalesce(p_skills, array[]::text[])) as skill_values(skill_value)
  where btrim(skill_value) <> '';
  if coalesce(array_length(v_skills, 1), 0) > 12 then
    raise exception 'TOO_MANY_PROJECT_SKILLS' using errcode = '22023';
  end if;
  foreach v_skill in array v_skills loop
    if char_length(v_skill) not between 2 and 32 then
      raise exception 'INVALID_PROJECT_SKILL_LENGTH' using errcode = '22023';
    end if;
  end loop;

  if v_url is not null and (char_length(v_url) > 2048 or v_url !~* '^https://[^[:space:]]+$') then
    raise exception 'INVALID_PROJECT_URL' using errcode = '22023';
  end if;
  if v_avatar is not null and (char_length(v_avatar) > 2048 or v_avatar !~* '^https://[^[:space:]]+$') then
    v_avatar := null;
  end if;

  insert into public.collab_projects (
    owner_id, owner_name, owner_avatar_url, title, description,
    project_url, required_roles, skills, max_members
  ) values (
    v_user_id, coalesce(nullif(v_owner_name, ''), 'Student'), v_avatar,
    btrim(p_title), btrim(p_description), v_url, v_roles, v_skills, p_max_members
  ) returning id into v_project_id;

  -- The project creator occupies the first team position.
  insert into public.collab_project_members (
    project_id, user_id, member_name, member_avatar_url, role_name
  ) values (
    v_project_id, v_user_id, coalesce(nullif(v_owner_name, ''), 'Student'), v_avatar, 'Project lead'
  );

  return v_project_id;
end;
$$;

create or replace function public.get_collab_projects()
returns table (
  id uuid,
  owner_id text,
  owner_name text,
  owner_avatar_url text,
  title text,
  description text,
  project_url text,
  required_roles text[],
  skills text[],
  max_members integer,
  member_count integer,
  status text,
  is_member boolean,
  application_status text,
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
    p.id, p.owner_id, p.owner_name, p.owner_avatar_url, p.title, p.description,
    p.project_url, p.required_roles, p.skills, p.max_members,
    (select count(*)::integer from public.collab_project_members m where m.project_id = p.id),
    p.status,
    exists (select 1 from public.collab_project_members m where m.project_id = p.id and m.user_id = v_user_id),
    (select a.status from public.collab_project_applications a where a.project_id = p.id and a.applicant_id = v_user_id),
    p.created_at
  from public.collab_projects p
  where p.status <> 'cancelled'
  order by (p.status = 'recruiting') desc, p.created_at desc
  limit 100;
end;
$$;

create or replace function public.get_collab_project_detail(p_project_id uuid)
returns table (
  id uuid,
  owner_id text,
  owner_name text,
  owner_avatar_url text,
  title text,
  description text,
  project_url text,
  required_roles text[],
  skills text[],
  max_members integer,
  member_count integer,
  status text,
  is_member boolean,
  is_owner boolean,
  application_status text,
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
    p.id, p.owner_id, p.owner_name, p.owner_avatar_url, p.title, p.description,
    p.project_url, p.required_roles, p.skills, p.max_members,
    (select count(*)::integer from public.collab_project_members m where m.project_id = p.id),
    p.status,
    exists (select 1 from public.collab_project_members m where m.project_id = p.id and m.user_id = v_user_id),
    (p.owner_id = v_user_id),
    (select a.status from public.collab_project_applications a where a.project_id = p.id and a.applicant_id = v_user_id),
    p.created_at
  from public.collab_projects p
  where p.id = p_project_id
    and (p.status <> 'cancelled' or p.owner_id = v_user_id);
end;
$$;

create or replace function public.get_collab_project_team(p_project_id uuid)
returns table (
  user_id text,
  member_name text,
  member_avatar_url text,
  role_name text,
  joined_at timestamptz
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
  if not exists (select 1 from public.collab_projects p where p.id = p_project_id and p.status <> 'cancelled') then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  return query
  select m.user_id, m.member_name, m.member_avatar_url, m.role_name, m.joined_at
  from public.collab_project_members m
  where m.project_id = p_project_id
  order by (m.role_name = 'Project lead') desc, m.joined_at asc;
end;
$$;

create or replace function public.apply_to_collab_project(
  p_project_id uuid,
  p_preferred_role text,
  p_message text,
  p_applicant_name text,
  p_applicant_avatar_url text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_project public.collab_projects%rowtype;
  v_existing public.collab_project_applications%rowtype;
  v_count integer;
  v_role text := btrim(coalesce(p_preferred_role, ''));
  v_name text := left(btrim(coalesce(p_applicant_name, 'Student')), 120);
  v_avatar text := p_applicant_avatar_url;
  v_message text := btrim(coalesce(p_message, ''));
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  select * into v_project from public.collab_projects p where p.id = p_project_id for update;
  if not found or v_project.status = 'cancelled' then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_project.owner_id = v_user_id then
    raise exception 'PROJECT_OWNER_CANNOT_APPLY' using errcode = '42501';
  end if;
  if v_project.status <> 'recruiting' then
    return jsonb_build_object('status', 'closed');
  end if;
  if char_length(v_role) not between 2 and 60 or not (v_role = any(v_project.required_roles)) then
    raise exception 'INVALID_PREFERRED_ROLE' using errcode = '22023';
  end if;
  if char_length(v_message) > 600 then
    raise exception 'APPLICATION_MESSAGE_TOO_LONG' using errcode = '22023';
  end if;
  if v_avatar is not null and (char_length(v_avatar) > 2048 or v_avatar !~* '^https://[^[:space:]]+$') then
    v_avatar := null;
  end if;
  if exists (select 1 from public.collab_project_members m where m.project_id = p_project_id and m.user_id = v_user_id) then
    return jsonb_build_object('status', 'member');
  end if;
  select count(*)::integer into v_count from public.collab_project_members m where m.project_id = p_project_id;
  if v_count >= v_project.max_members then
    return jsonb_build_object('status', 'full');
  end if;

  select * into v_existing from public.collab_project_applications a
  where a.project_id = p_project_id and a.applicant_id = v_user_id for update;

  if found and v_existing.status in ('pending', 'accepted') then
    return jsonb_build_object('status', v_existing.status);
  elsif found then
    update public.collab_project_applications
    set applicant_name = coalesce(nullif(v_name, ''), 'Student'),
        applicant_avatar_url = v_avatar,
        preferred_role = v_role,
        message = v_message,
        status = 'pending',
        updated_at = now()
    where id = v_existing.id;
  else
    insert into public.collab_project_applications (
      project_id, applicant_id, applicant_name, applicant_avatar_url,
      preferred_role, message
    ) values (
      p_project_id, v_user_id, coalesce(nullif(v_name, ''), 'Student'), v_avatar,
      v_role, v_message
    );
  end if;
  return jsonb_build_object('status', 'pending');
end;
$$;

create or replace function public.get_collab_project_applications(p_project_id uuid)
returns table (
  id uuid,
  applicant_id text,
  applicant_name text,
  applicant_avatar_url text,
  preferred_role text,
  message text,
  status text,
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
  if not exists (
    select 1 from public.collab_projects p where p.id = p_project_id and p.owner_id = v_user_id
  ) then
    raise exception 'PROJECT_OWNER_REQUIRED' using errcode = '42501';
  end if;
  return query
  select a.id, a.applicant_id, a.applicant_name, a.applicant_avatar_url,
         a.preferred_role, a.message, a.status, a.created_at
  from public.collab_project_applications a
  where a.project_id = p_project_id
  order by (a.status = 'pending') desc, a.created_at asc;
end;
$$;

create or replace function public.review_collab_project_application(
  p_application_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_project_id uuid;
  v_project public.collab_projects%rowtype;
  v_application public.collab_project_applications%rowtype;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  if p_decision is null or p_decision not in ('accepted', 'rejected') then
    raise exception 'INVALID_APPLICATION_DECISION' using errcode = '22023';
  end if;
  select a.project_id into v_project_id
  from public.collab_project_applications a where a.id = p_application_id;
  if not found then
    raise exception 'APPLICATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Lock the project first, so concurrent acceptances cannot exceed capacity.
  select * into v_project from public.collab_projects p where p.id = v_project_id for update;
  if not found or v_project.owner_id <> v_user_id then
    raise exception 'PROJECT_OWNER_REQUIRED' using errcode = '42501';
  end if;
  select * into v_application from public.collab_project_applications a
  where a.id = p_application_id for update;
  if v_application.status <> 'pending' then
    return jsonb_build_object('status', v_application.status);
  end if;

  if p_decision = 'accepted' then
    if v_project.status <> 'recruiting' then
      return jsonb_build_object('status', 'closed');
    end if;
    select count(*)::integer into v_count
    from public.collab_project_members m where m.project_id = v_project_id;
    if v_count >= v_project.max_members then
      return jsonb_build_object('status', 'full', 'member_count', v_count);
    end if;
    insert into public.collab_project_members (
      project_id, user_id, member_name, member_avatar_url, role_name
    ) values (
      v_project_id, v_application.applicant_id, v_application.applicant_name,
      v_application.applicant_avatar_url, v_application.preferred_role
    ) on conflict (project_id, user_id) do nothing;
    update public.collab_project_applications
    set status = 'accepted', updated_at = now()
    where id = p_application_id;
    select count(*)::integer into v_count
    from public.collab_project_members m where m.project_id = v_project_id;
    return jsonb_build_object('status', 'accepted', 'member_count', v_count);
  end if;

  update public.collab_project_applications
  set status = 'rejected', updated_at = now()
  where id = p_application_id;
  return jsonb_build_object('status', 'rejected');
end;
$$;

create or replace function public.leave_collab_project(p_project_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id text := auth.jwt() ->> 'sub';
  v_project public.collab_projects%rowtype;
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'AUTHENTICATION_REQUIRED' using errcode = '28000';
  end if;
  select * into v_project from public.collab_projects p where p.id = p_project_id for update;
  if not found then
    raise exception 'PROJECT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_project.owner_id = v_user_id then
    raise exception 'PROJECT_OWNER_CANNOT_LEAVE' using errcode = '42501';
  end if;
  delete from public.collab_project_members m
  where m.project_id = p_project_id and m.user_id = v_user_id;
  update public.collab_project_applications a
  set status = 'withdrawn', updated_at = now()
  where a.project_id = p_project_id and a.applicant_id = v_user_id and a.status = 'accepted';
  select count(*)::integer into v_count
  from public.collab_project_members m where m.project_id = p_project_id;
  return jsonb_build_object('status', 'left', 'member_count', v_count);
end;
$$;

create or replace function public.set_collab_project_status(p_project_id uuid, p_status text)
returns void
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
  if p_status is null or p_status not in ('recruiting', 'paused', 'completed', 'cancelled') then
    raise exception 'INVALID_PROJECT_STATUS' using errcode = '22023';
  end if;
  update public.collab_projects
  set status = p_status, updated_at = now()
  where id = p_project_id and owner_id = v_user_id;
  if not found then
    raise exception 'PROJECT_OWNER_REQUIRED' using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.create_collab_project(text, text, text, text[], text[], integer, text, text) from public, anon;
revoke all on function public.get_collab_projects() from public, anon;
revoke all on function public.get_collab_project_detail(uuid) from public, anon;
revoke all on function public.get_collab_project_team(uuid) from public, anon;
revoke all on function public.apply_to_collab_project(uuid, text, text, text, text) from public, anon;
revoke all on function public.get_collab_project_applications(uuid) from public, anon;
revoke all on function public.review_collab_project_application(uuid, text) from public, anon;
revoke all on function public.leave_collab_project(uuid) from public, anon;
revoke all on function public.set_collab_project_status(uuid, text) from public, anon;

grant execute on function public.create_collab_project(text, text, text, text[], text[], integer, text, text) to authenticated;
grant execute on function public.get_collab_projects() to authenticated;
grant execute on function public.get_collab_project_detail(uuid) to authenticated;
grant execute on function public.get_collab_project_team(uuid) to authenticated;
grant execute on function public.apply_to_collab_project(uuid, text, text, text, text) to authenticated;
grant execute on function public.get_collab_project_applications(uuid) to authenticated;
grant execute on function public.review_collab_project_application(uuid, text) to authenticated;
grant execute on function public.leave_collab_project(uuid) to authenticated;
grant execute on function public.set_collab_project_status(uuid, text) to authenticated;

notify pgrst, 'reload schema';
