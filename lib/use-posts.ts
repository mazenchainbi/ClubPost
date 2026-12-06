import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from './supabase';

export type Post = {
  id: number;
  content: string;
  image_url: string | null;
  created_at: string;
  club_id: number;
  club: { id: number; name: string; avatar_url: string | null } | null;
  like_count: number;
  liked_by_me: boolean;
};

// Posts (+ like counts / liked-by-me) for a list of clubs, with optimistic like toggling.
// Logic moved unchanged from the Home screen so Home and Club Details share it.
export function usePosts(ids: number[]) {
  const supabase = useSupabase();
  const { user } = useUser();
  const currentUserId = user?.id ?? null;

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<number[]>([]);

  const idsKey = ids.join(',');

  const load = useCallback(async () => {
    if (ids.length === 0) {
      setPosts([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('posts')
      .select('id, content, image_url, created_at, club_id, clubs(id, name, avatar_url)')
      .in('club_id', ids)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    const rawPosts = data ?? [];
    const postIds = rawPosts.map((p: any) => p.id);

    const countByPost = new Map<number, number>();
    const likedByMeSet = new Set<number>();

    if (postIds.length > 0) {
      const { data: likesData, error: likesError } = await supabase
        .from('post_likes')
        .select('post_id, user_id')
        .in('post_id', postIds);

      if (!likesError && likesData) {
        for (const row of likesData) {
          countByPost.set(row.post_id, (countByPost.get(row.post_id) ?? 0) + 1);
          if (currentUserId && row.user_id === currentUserId) {
            likedByMeSet.add(row.post_id);
          }
        }
      }
    }

    setErrorMsg(null);
    setPosts(
      rawPosts.map((p: any) => ({
        ...p,
        club: Array.isArray(p.clubs) ? p.clubs[0] ?? null : p.clubs ?? null,
        like_count: countByPost.get(p.id) ?? 0,
        liked_by_me: likedByMeSet.has(p.id),
      }))
    );
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, currentUserId, supabase]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const toggleLike = async (postId: number) => {
    if (!currentUserId || likingIds.includes(postId)) return;

    const currentPost = posts.find((p) => p.id === postId);
    if (!currentPost) return;

    const wasLiked = currentPost.liked_by_me;
    const nextLiked = !wasLiked;
    const delta = nextLiked ? 1 : -1;

    setLikingIds((prev) => [...prev, postId]);
    setErrorMsg(null);

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, liked_by_me: nextLiked, like_count: Math.max(0, p.like_count + delta) }
          : p
      )
    );

    try {
      if (nextLiked) {
        const { error } = await supabase.from('post_likes').insert({
          post_id: postId,
          user_id: currentUserId,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', currentUserId);
        if (error) throw error;
      }
    } catch (err: unknown) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, liked_by_me: wasLiked, like_count: currentPost.like_count } : p
        )
      );
      const message =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : err instanceof Error
            ? err.message
            : 'Could not update like.';
      setErrorMsg(message);
    } finally {
      setLikingIds((prev) => prev.filter((id) => id !== postId));
    }
  };

  return { posts, loading, refreshing, errorMsg, likingIds, currentUserId, refresh, toggleLike };
}
