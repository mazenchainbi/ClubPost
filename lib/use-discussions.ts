import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from './supabase';

export type Discussion = {
  id: number;
  title: string;
  content: string;
  topic: string;
  author_id: string;
  author_name: string;
  author_avatar_url: string | null;
  created_at: string;
  comment_count: number;
  vote_score: number;
  user_vote: -1 | 0 | 1;
};

// Public community discussions, separate from club-authored posts.
export function useDiscussions(enabled = true) {
  const supabase = useSupabase();
  const { user } = useUser();
  const currentUserId = user?.id ?? null;

  const [discussions, setDiscussions] = useState<Discussion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [votingIds, setVotingIds] = useState<number[]>([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('discussions')
      .select('id, title, content, topic, author_id, author_name, author_avatar_url, created_at')
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    const rows = data ?? [];
    const ids = rows.map((row: any) => row.id);
    if (ids.length === 0) {
      setDiscussions([]);
      setErrorMsg(null);
      setLoading(false);
      return;
    }

    const [commentsResult, votesResult] = await Promise.all([
      supabase.from('discussion_comments').select('discussion_id').in('discussion_id', ids),
      supabase.from('discussion_votes').select('discussion_id, user_id, value').in('discussion_id', ids),
    ]);

    if (commentsResult.error || votesResult.error) {
      setErrorMsg(commentsResult.error?.message ?? votesResult.error?.message ?? 'Could not load discussions.');
      setLoading(false);
      return;
    }

    const commentCounts = new Map<number, number>();
    for (const comment of commentsResult.data ?? []) {
      commentCounts.set(comment.discussion_id, (commentCounts.get(comment.discussion_id) ?? 0) + 1);
    }

    const scores = new Map<number, number>();
    const userVotes = new Map<number, -1 | 1>();
    for (const vote of votesResult.data ?? []) {
      scores.set(vote.discussion_id, (scores.get(vote.discussion_id) ?? 0) + vote.value);
      if (currentUserId && vote.user_id === currentUserId) {
        userVotes.set(vote.discussion_id, vote.value as -1 | 1);
      }
    }

    setDiscussions(
      rows.map((row: any) => ({
        ...row,
        comment_count: commentCounts.get(row.id) ?? 0,
        vote_score: scores.get(row.id) ?? 0,
        user_vote: userVotes.get(row.id) ?? 0,
      }))
    );
    setErrorMsg(null);
    setLoading(false);
  }, [currentUserId, supabase]);

  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      load();
    }, [enabled, load])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const toggleVote = useCallback(
    async (discussionId: number, value: -1 | 1) => {
      if (!currentUserId || votingIds.includes(discussionId)) return;

      const current = discussions.find((item) => item.id === discussionId);
      if (!current) return;

      const previousVote = current.user_vote;
      const nextVote: -1 | 0 | 1 = previousVote === value ? 0 : value;
      setVotingIds((prev) => [...prev, discussionId]);
      setDiscussions((prev) =>
        prev.map((item) =>
          item.id === discussionId
            ? { ...item, user_vote: nextVote, vote_score: item.vote_score + nextVote - previousVote }
            : item
        )
      );

      try {
        if (nextVote === 0) {
          const { error } = await supabase
            .from('discussion_votes')
            .delete()
            .eq('discussion_id', discussionId)
            .eq('user_id', currentUserId);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('discussion_votes').upsert(
            { discussion_id: discussionId, user_id: currentUserId, value: nextVote },
            { onConflict: 'discussion_id,user_id' }
          );
          if (error) throw error;
        }
      } catch (err: unknown) {
        setDiscussions((prev) =>
          prev.map((item) =>
            item.id === discussionId
              ? { ...item, user_vote: previousVote, vote_score: item.vote_score - nextVote + previousVote }
              : item
          )
        );
        const message = err instanceof Error ? err.message : 'Could not update your vote.';
        setErrorMsg(message);
      } finally {
        setVotingIds((prev) => prev.filter((id) => id !== discussionId));
      }
    },
    [currentUserId, discussions, supabase, votingIds]
  );

  return { discussions, loading, refreshing, errorMsg, votingIds, currentUserId, refresh, toggleVote };
}
