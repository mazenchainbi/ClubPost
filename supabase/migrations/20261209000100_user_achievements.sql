-- User-created public achievements / project portfolio for ClubPost.
-- Clerk user IDs are TEXT values and are checked against the JWT `sub` claim.
-- Run once in Supabase Dashboard -> SQL Editor.

create table if not exists public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  title text not null check (char_length(btrim(title)) between 2 and 100),
  description text not null default '' check (char_length(description) <= 1500),
  project_url text null check (
    project_url is null
    or (
      char_length(project_url) <= 2048
      and project_url ~* '^https://[^[:space:]]+$'
    )
  ),
  owner_name text null check (owner_name is null or char_length(owner_name) <= 120),
  owner_avatar_url text null check (
    owner_avatar_url is null
    or (char_length(owner_avatar_url) <= 2048 and owner_avatar_url ~* '^https://[^[:space:]]+$')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists user_achievements_owner_created_idx
  on public.user_achievements (owner_id, created_at desc);

alter table public.user_achievements enable row level security;

-- Only signed-in app users receive privileges. RLS then makes entries public
-- to signed-in ClubPost members while restricting writes to the owner.
grant select, insert, update, delete on public.user_achievements to authenticated;

drop policy if exists "Signed-in members can view achievements" on public.user_achievements;
create policy "Signed-in members can view achievements"
  on public.user_achievements
  for select
  to authenticated
  using ((auth.jwt() ->> 'sub') is not null);

drop policy if exists "Members can create their own achievements" on public.user_achievements;
create policy "Members can create their own achievements"
  on public.user_achievements
  for insert
  to authenticated
  with check (owner_id = (auth.jwt() ->> 'sub'));

drop policy if exists "Members can update their own achievements" on public.user_achievements;
create policy "Members can update their own achievements"
  on public.user_achievements
  for update
  to authenticated
  using (owner_id = (auth.jwt() ->> 'sub'))
  with check (owner_id = (auth.jwt() ->> 'sub'));

drop policy if exists "Members can delete their own achievements" on public.user_achievements;
create policy "Members can delete their own achievements"
  on public.user_achievements
  for delete
  to authenticated
  using (owner_id = (auth.jwt() ->> 'sub'));

create or replace function public.set_user_achievements_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_user_achievements_updated_at on public.user_achievements;
create trigger set_user_achievements_updated_at
before update on public.user_achievements
for each row execute function public.set_user_achievements_updated_at();
