import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from './app-context';
import { useSupabase } from './supabase';

type FollowerCountRow = {
  club_id: number | string;
  follower_count: number | string;
};

type FollowerCountSnapshot = {
  key: string;
  values: Record<number, number>;
};

/**
 * Loads aggregate counts through a narrowly scoped SECURITY DEFINER RPC.
 * We intentionally do not count club_follows rows on the client because RLS may
 * only expose the signed-in user's own follow records.
 */
export function useFollowerCounts(clubIds: number[]) {
  const supabase = useSupabase();
  const [isFocused, setIsFocused] = useState(false);
  const { followVersion } = useApp();

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );
  const key = Array.from(new Set(clubIds.filter((id) => Number.isSafeInteger(id) && id > 0)))
    .sort((a, b) => a - b)
    .join(',');
  const stableClubIds = useMemo(() => (key ? key.split(',').map(Number) : []), [key]);
  const [snapshot, setSnapshot] = useState<FollowerCountSnapshot | null>(null);
  const counts = snapshot?.key === key ? snapshot.values : null;

  useEffect(() => {
    if (!isFocused) return;

    let active = true;
    let latestRequestId = 0;
    if (stableClubIds.length === 0) {
      setSnapshot({ key, values: {} });
      return () => {
        active = false;
      };
    }

    const loadCounts = async () => {
      const requestId = ++latestRequestId;
      const { data, error } = await supabase.rpc('get_club_follower_counts', {
        p_club_ids: stableClubIds,
      });
      if (!active || requestId !== latestRequestId) return;
      if (error) {
        // Retain the last successful snapshot instead of flashing a false zero.
        console.warn('Loading club follower counts failed', error.message);
        return;
      }

      const next: Record<number, number> = Object.fromEntries(stableClubIds.map((id) => [id, 0]));
      for (const row of (data ?? []) as FollowerCountRow[]) {
        const clubId = Number(row.club_id);
        const count = Number(row.follower_count);
        if (Number.isSafeInteger(clubId) && Number.isFinite(count) && count >= 0) {
          next[clubId] = count;
        }
      }
      setSnapshot({ key, values: next });
    };

    void loadCounts();
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isFocused) void loadCounts();
    });

    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, [key, stableClubIds, supabase, followVersion, isFocused]);

  return counts;
}
