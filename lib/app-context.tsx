import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useUser } from '@clerk/expo';
import { useSupabase } from './supabase';

export type Role = 'user' | 'club';

export type MyClub = {
  id: number;
  name: string;
  status: 'pending' | 'approved' | 'rejected';
  avatar_url: string | null;
  ai_reasoning: string | null;
};

type AppContextType = {
  loading: boolean;
  role: Role | null;
  myClub: MyClub | null;
  followedIds: number[];
  chooseRole: (role: Role) => Promise<string | null>; // returns an error message or null
  toggleFollow: (clubId: number) => Promise<void>;
  refresh: () => Promise<void>;
};

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  const supabase = useSupabase();

  // Keep the latest client in a ref so effects don't re-run if the hook returns a new object
  const supabaseRef = useRef(supabase);
  supabaseRef.current = supabase;

  const userId = user?.id ?? null;

  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [myClub, setMyClub] = useState<MyClub | null>(null);
  const [followedIds, setFollowedIds] = useState<number[]>([]);

  const refresh = useCallback(async () => {
    const db = supabaseRef.current;
    if (!userId) {
      setRole(null);
      setMyClub(null);
      setFollowedIds([]);
      return;
    }
    try {
      const [p, c, f] = await Promise.all([
        db.from('profiles').select('role').eq('id', userId).maybeSingle(),
        db
          .from('clubs')
          .select('id, name, status, avatar_url, ai_reasoning')
          .eq('owner_id', userId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        db.from('club_follows').select('club_id').eq('user_id', userId),
      ]);
      setRole((p.data?.role as Role) ?? null);
      setMyClub((c.data as MyClub) ?? null);
      setFollowedIds((f.data ?? []).map((r: { club_id: number }) => r.club_id));
    } catch (e) {
      console.warn('AppProvider refresh failed', e);
    }
  }, [userId]);

  useEffect(() => {
    if (!isLoaded) return;
    let active = true;
    refresh().finally(() => {
      if (active) setLoadedFor(userId ?? '__none__');
    });
    return () => {
      active = false;
    };
  }, [isLoaded, userId, refresh]);

  // Keep the public student profile in sync for every signed-in session, not
  // only when the user happens to open Messages. ClubPost usernames are managed
  // separately and must never be cleared by a missing Clerk username.
  const profileSyncKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isLoaded || !userId || role !== 'user') {
      if (!userId) profileSyncKeyRef.current = null;
      return;
    }

    const displayName =
      user?.fullName?.trim() ||
      [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
      user?.username ||
      'Student';
    const syncKey = [userId, displayName, user?.username ?? '', user?.imageUrl ?? ''].join('|');
    if (profileSyncKeyRef.current === syncKey) return;

    let active = true;
    void (async () => {
      const { error } = await supabaseRef.current.rpc('sync_my_public_profile', {
        p_display_name: displayName,
        p_username: user?.username ?? null,
        p_avatar_url: user?.imageUrl ?? null,
      });
      if (!active) return;
      if (error) {
        console.warn('Public profile sync failed', error.message);
        return;
      }
      profileSyncKeyRef.current = syncKey;
    })();

    return () => {
      active = false;
    };
  }, [isLoaded, userId, role, user?.fullName, user?.firstName, user?.lastName, user?.username, user?.imageUrl]);

  // Loading until the data of THIS user has been fetched (avoids a wrong redirect flash)
  const loading = !isLoaded || (userId !== null && loadedFor !== userId);

  const chooseRole = useCallback(
    async (r: Role) => {
      if (!userId) return 'Not signed in';
      const { error } = await supabaseRef.current.from('profiles').upsert({ id: userId, role: r });
      if (error) return error.message;
      setRole(r);
      return null;
    },
    [userId]
  );

  const toggleFollow = useCallback(
    async (clubId: number) => {
      if (!userId) return;
      const db = supabaseRef.current;
      const isFollowing = followedIds.includes(clubId);

      // optimistic update
      setFollowedIds((prev) => (isFollowing ? prev.filter((id) => id !== clubId) : [...prev, clubId]));

      const { error } = isFollowing
        ? await db.from('club_follows').delete().eq('user_id', userId).eq('club_id', clubId)
        : await db.from('club_follows').insert({ user_id: userId, club_id: clubId });

      if (error) {
        console.warn('toggleFollow failed', error.message);
        // rollback
        setFollowedIds((prev) => (isFollowing ? [...prev, clubId] : prev.filter((id) => id !== clubId)));
      }
    },
    [userId, followedIds]
  );

  const value = useMemo(
    () => ({ loading, role, myClub, followedIds, chooseRole, toggleFollow, refresh }),
    [loading, role, myClub, followedIds, chooseRole, toggleFollow, refresh]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}