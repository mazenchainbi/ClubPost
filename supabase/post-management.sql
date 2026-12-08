-- ClubPost post management (edit/delete permissions)
-- Run this in Supabase Dashboard -> SQL Editor after applying your existing post schema.
-- Posts store the Clerk user ID in author_id, so ownership is checked against the JWT sub claim.

-- The existing read/insert policies are left untouched. This migration only adds owner-only
-- update/delete permissions so a user can manage posts they originally created.
grant update, delete on public.posts to anon, authenticated;

drop policy if exists "Users can update their own posts" on public.posts;
create policy "Users can update their own posts"
  on public.posts for update to public
  using (author_id = (auth.jwt() ->> 'sub'))
  with check (author_id = (auth.jwt() ->> 'sub'));

drop policy if exists "Users can delete their own posts" on public.posts;
create policy "Users can delete their own posts"
  on public.posts for delete to public
  using (author_id = (auth.jwt() ->> 'sub'));
