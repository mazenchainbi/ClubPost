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
  username: string | null;
  myClub: MyClub | null;
  followedIds: number[];
  followVersion: number;
  chooseRole: (role: Role) => Promise<string | null>; // returns an error message or null
  saveUsername: (username: string) => Promise<{ username: string | null; error: string | null }>;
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
  const [username, setUsernameState] = useState<string | null>(null);
  const [myClub, setMyClub] = useState<MyClub | null>(null);
  const [followedIds, setFollowedIds] = useState<number[]>([]);
  const [followVersion, setFollowVersion] = useState(0);
  const followRequestsRef = useRef<Set<string>>(new Set());
  const refreshRequestRef = useRef(0);
  const activeUserIdRef = useRef<string | null>(null);
  const latestUserIdRef = useRef<string | null>(userId);
  latestUserIdRef.current = userId;

  const refresh = useCallback(async () => {
    const requestId = ++refreshRequestRef.current;
    const db = supabaseRef.current;
    if (!userId) {
      activeUserIdRef.current = null;
      setRole(null);
      setUsernameState(null);
      setMyClub(null);
      setFollowedIds([]);
      return;
    }

    // Never show the previous account's follow state after an account switch.
    if (activeUserIdRef.current !== userId) {
      activeUserIdRef.current = userId;
      setRole(null);
      setUsernameState(null);
      setMyClub(null);
      setFollowedIds([]);
    }
    try {
      const [p, c, f] = await Promise.all([
        db.from('profiles').select('role, username').eq('id', userId).maybeSingle(),
        db
          .from('clubs')
          .select('id, name, status, avatar_url, ai_reasoning')
          .eq('owner_id', userId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        db.from('club_follows').select('club_id').eq('user_id', userId),
      ]);
      if (requestId !== refreshRequestRef.current) return;
      setRole((p.data?.role as Role) ?? null);
      setUsernameState(typeof p.data?.username === 'string' && p.data.username.length > 0 ? p.data.username : null);
      setMyClub((c.data as MyClub) ?? null);
      if (f.error) {
        // Keep the last known state on transient failures; showing zero would be misleading.
        console.warn('Loading followed clubs failed', f.error.message);
      } else {
        setFollowedIds(
          Array.from(
            new Set(
              (f.data ?? [])
                .map((r: { club_id: number | string }) => Number(r.club_id))
                .filter((id: number) => Number.isSafeInteger(id) && id > 0),
            ),
          ),
        );
      }
    } catch (e) {
      if (requestId === refreshRequestRef.current) {
        console.warn('AppProvider refresh failed', e);
      }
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

  const saveUsername = useCallback(
    async (rawUsername: string): Promise<{ username: string | null; error: string | null }> => {
      if (!userId || role !== 'user') {
        return { username: null, error: 'STUDENT_ACCOUNT_REQUIRED' };
      }

      const candidate = rawUsername.trim().replace(/^@+/, '').toLowerCase();
      const { data, error } = await supabaseRef.current.rpc('set_my_username', {
        p_username: candidate,
      });

      if (error) {
        return { username: null, error: error.message || 'USERNAME_SAVE_FAILED' };
      }

      if (latestUserIdRef.current !== userId) {
        return { username: null, error: 'SESSION_CHANGED' };
      }

      const savedUsername = typeof data === 'string' ? data : candidate;
      setUsernameState(savedUsername);
      return { username: savedUsername, error: null };
    },
    [userId, role],
  );

  const toggleFollow = useCallback(
    async (clubId: number) => {
      if (!userId || !Number.isSafeInteger(clubId) || clubId <= 0) return;
      // Ignore repeated taps while this user/club pair is being persisted.
      const requestKey = `${userId}:${clubId}`;
      if (followRequestsRef.current.has(requestKey)) return;
      followRequestsRef.current.add(requestKey);

      const wasFollowing = followedIds.includes(clubId);
      const shouldFollow = !wasFollowing;
      const applyLocalState = (following: boolean) => {
        setFollowedIds((current) => {
          const alreadyFollowing = current.includes(clubId);
          if (following === alreadyFollowing) return current;
          return following
            ? [...current, clubId]
            : current.filter((id) => id !== clubId);
        });
      };

      // Optimistic state keeps every Follow button responsive.
      applyLocalState(shouldFollow);

      try {
        const { data, error } = await supabaseRef.current.rpc('set_my_club_follow', {
          p_club_id: clubId,
          p_following: shouldFollow,
        });
        if (error) throw error;
        if (latestUserIdRef.current !== userId) return;

        // The database is the source of truth; don't assume the optimistic state won.
        applyLocalState(data === true);
        setFollowVersion((version) => version + 1);
      } catch (error: unknown) {
        if (latestUserIdRef.current !== userId) return;
        applyLocalState(wasFollowing);
        console.warn(
          'toggleFollow failed',
          error instanceof Error ? error.message : String(error),
        );
      } finally {
        followRequestsRef.current.delete(requestKey);
      }
    },
    [userId, followedIds]
  );

  const value = useMemo(
    () => ({ loading, role, username, myClub, followedIds, followVersion, chooseRole, saveUsername, toggleFollow, refresh }),
    [loading, role, username, myClub, followedIds, followVersion, chooseRole, saveUsername, toggleFollow, refresh]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}