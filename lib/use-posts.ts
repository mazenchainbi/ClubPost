import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from './supabase';

export type Post = {
  id: number;
  content: string;
  image_url: string | null;
  created_at: string;
  club_id: number;
  author_id: string;
  club: { id: number; name: string; avatar_url: string | null } | null;
  like_count: number;
  liked_by_me: boolean;
};

// Posts (+ like counts / liked-by-me) for a list of clubs, with optimistic like toggling.
// Logic is shared by Home and Club Details.
export function usePosts(ids: number[]) {
  const supabase = useSupabase();
  const { user } = useUser();
  const currentUserId = user?.id ?? null;

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<number[]>([]);
  const pendingLikes = useRef(new Set<number>());

  const idsKey = ids.join(',');

  const load = useCallback(async () => {
    if (ids.length === 0) {
      setPosts([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('posts')
      .select('id, content, image_url, created_at, club_id, author_id, clubs(id, name, avatar_url)')
      .in('club_id', ids)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    const rawPosts = data ?? [];
    const postIds = rawPosts.map((post: any) => post.id);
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
          if (currentUserId && row.user_id === currentUserId) likedByMeSet.add(row.post_id);
        }
      }
    }

    setErrorMsg(null);
    setPosts(
      rawPosts.map((post: any) => ({
        ...post,
        club: Array.isArray(post.clubs) ? post.clubs[0] ?? null : post.clubs ?? null,
        like_count: countByPost.get(post.id) ?? 0,
        liked_by_me: likedByMeSet.has(post.id),
      }))
    );
    setLoading(false);
  }, [idsKey, currentUserId, supabase]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const toggleLike = useCallback(
    async (postId: number) => {
      if (!currentUserId || pendingLikes.current.has(postId)) return;

      const currentPost = posts.find((post) => post.id === postId);
      if (!currentPost) return;

      const wasLiked = currentPost.liked_by_me;
      const nextLiked = !wasLiked;
      pendingLikes.current.add(postId);
      setLikingIds(Array.from(pendingLikes.current));
      setErrorMsg(null);

      // Keep the UI responsive, but prevent a second request for this post until this one settles.
      setPosts((previous) =>
        previous.map((post) =>
          post.id === postId
            ? { ...post, liked_by_me: nextLiked, like_count: Math.max(0, post.like_count + (nextLiked ? 1 : -1)) }
            : post
        )
      );

      try {
        if (nextLiked) {
          const { error } = await supabase.from('post_likes').upsert(
            { post_id: postId, user_id: currentUserId },
            { onConflict: 'post_id,user_id', ignoreDuplicates: true }
          );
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
        setPosts((previous) =>
          previous.map((post) =>
            post.id === postId
              ? { ...post, liked_by_me: wasLiked, like_count: currentPost.like_count }
              : post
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
        pendingLikes.current.delete(postId);
        setLikingIds(Array.from(pendingLikes.current));
      }
    },
    [currentUserId, posts, supabase]
  );

  const deletePost = useCallback(
    async (postId: number): Promise<boolean> => {
      if (!currentUserId) return false;
      const post = posts.find((item) => item.id === postId);

      const { data, error } = await supabase
        .from('posts')
        .delete()
        .eq('id', postId)
        .eq('author_id', currentUserId)
        .select('id')
        .maybeSingle();

      if (error || !data) {
        setErrorMsg(error?.message ?? 'This post could not be deleted. Make sure you are the author and that the Supabase policy is installed.');
        return false;
      }

      setPosts((previous) => previous.filter((item) => item.id !== postId));
      setErrorMsg(null);

      // Remove the associated image from our public bucket when it belongs to this bucket.
      if (post?.image_url) {
        const marker = '/post-images/';
        const markerIndex = post.image_url.indexOf(marker);
        if (markerIndex >= 0) {
          const storagePath = post.image_url.slice(markerIndex + marker.length).split('?')[0];
          if (storagePath) {
            try {
              await supabase.storage.from('post-images').remove([decodeURIComponent(storagePath)]);
            } catch {
              // The post is already deleted; a failed media cleanup should not undo that success.
            }
          }
        }
      }
      return true;
    },
    [currentUserId, posts, supabase]
  );

  return { posts, loading, refreshing, errorMsg, likingIds, currentUserId, refresh, toggleLike, deletePost };
}
