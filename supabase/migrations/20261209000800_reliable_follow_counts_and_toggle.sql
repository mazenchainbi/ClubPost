-- 20261209000800_reliable_follow_counts_and_toggle.sql
-- Fixes inaccurate follower totals caused by counting only rows visible through
-- per-user RLS, removes duplicate follow edges, and makes follow toggles atomic.

BEGIN;

-- A user can follow a club only once. Keep one existing row per pair before
-- adding the unique index; duplicate rows otherwise inflate follower totals.
DELETE FROM public.club_follows AS duplicate_row
USING public.club_follows AS kept_row
WHERE duplicate_row.user_id = kept_row.user_id
  AND duplicate_row.club_id = kept_row.club_id
  AND duplicate_row.ctid > kept_row.ctid;

CREATE UNIQUE INDEX IF NOT EXISTS club_follows_user_club_unique_idx
  ON public.club_follows (user_id, club_id);

CREATE INDEX IF NOT EXISTS club_follows_club_id_idx
  ON public.club_follows (club_id);

-- Follow/unfollow is a desired-state operation, not a blind INSERT/DELETE
-- toggle. This handles rapid taps and retries without duplicate rows.
CREATE OR REPLACE FUNCTION public.set_my_club_follow(
  p_club_id bigint,
  p_following boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_user_id text := auth.jwt() ->> 'sub';
BEGIN
  IF v_user_id IS NULL OR length(v_user_id) = 0 THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_club_id IS NULL OR p_club_id <= 0 OR p_following IS NULL THEN
    RAISE EXCEPTION 'INVALID_FOLLOW_INPUT' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.clubs AS c WHERE c.id = p_club_id
  ) THEN
    RAISE EXCEPTION 'CLUB_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  -- Serialize changes for this specific user/club pair.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(v_user_id || ':' || p_club_id::text, 0)
  );

  IF p_following THEN
    INSERT INTO public.club_follows (user_id, club_id)
    VALUES (v_user_id, p_club_id)
    ON CONFLICT (user_id, club_id) DO NOTHING;
  ELSE
    DELETE FROM public.club_follows AS cf
    WHERE cf.user_id = v_user_id
      AND cf.club_id = p_club_id;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.club_follows AS cf
    WHERE cf.user_id = v_user_id
      AND cf.club_id = p_club_id
  );
END;
$$;

-- Return aggregate totals only; never expose the list of people following a club.
-- This intentionally bypasses row-level filtering for the aggregate, but only
-- authenticated Clerk sessions can call it and no user identifiers are returned.
CREATE OR REPLACE FUNCTION public.get_club_follower_counts(p_club_ids bigint[])
RETURNS TABLE (club_id bigint, follower_count bigint)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF auth.jwt() ->> 'sub' IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF COALESCE(cardinality(p_club_ids), 0) > 100 THEN
    RAISE EXCEPTION 'TOO_MANY_CLUB_IDS' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(cardinality(p_club_ids), 0) = 0 THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT c.id::bigint, COUNT(cf.user_id)::bigint
  FROM public.clubs AS c
  LEFT JOIN public.club_follows AS cf ON cf.club_id = c.id
  WHERE c.id = ANY (p_club_ids)
  GROUP BY c.id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_my_club_follow(bigint, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_club_follower_counts(bigint[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_my_club_follow(bigint, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_club_follower_counts(bigint[]) TO authenticated;

COMMENT ON FUNCTION public.set_my_club_follow(bigint, boolean) IS
  'Sets the signed-in Clerk user follow state for one club; safe for retries and rapid taps.';
COMMENT ON FUNCTION public.get_club_follower_counts(bigint[]) IS
  'Returns aggregate follower totals for up to 100 clubs without exposing follower identities.';

COMMIT;
