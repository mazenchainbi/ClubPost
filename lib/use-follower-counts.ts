import { useEffect, useState } from 'react';
import { useSupabase } from './supabase';

// Number of followers per club, read from club_follows.
// Returns null until loaded or if the query is not allowed – callers then simply hide the number.
// NOTE: this is only accurate if your RLS policy lets signed-in users read club_follows rows
// of other users. If it only returns the caller's own rows, counts would be wrong – see README.
export function useFollowerCounts(clubIds: number[]) {
  const supabase = useSupabase();
  const [counts, setCounts] = useState<Record<number, number> | null>(null);
  const key = clubIds.join(',');

  useEffect(() => {
    if (clubIds.length === 0) {
      setCounts({});
      return;
    }
    let active = true;
    supabase
      .from('club_follows')
      .select('club_id')
      .in('club_id', clubIds)
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data) {
          setCounts(null);
          return;
        }
        const map: Record<number, number> = {};
        for (const id of clubIds) map[id] = 0;
        for (const r of data as { club_id: number }[]) map[r.club_id] = (map[r.club_id] ?? 0) + 1;
        setCounts(map);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, supabase]);

  return counts;
}
