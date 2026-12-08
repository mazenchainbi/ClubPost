import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../../lib/supabase';
import { colors, radii } from '../../../lib/theme';
import { timeAgo } from '../../../lib/time';
import Avatar from '../../../components/Avatar';
import Banner from '../../../components/ui/Banner';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Icon from '../../../components/ui/Icon';
import type { Discussion } from '../../../lib/use-discussions';

type Comment = {
  id: number;
  discussion_id: number;
  author_id: string;
  author_name: string;
  author_avatar_url: string | null;
  content: string;
  created_at: string;
};

export default function DiscussionDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const discussionId = Number(rawId);

  const [discussion, setDiscussion] = useState<Discussion | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!Number.isFinite(discussionId) || discussionId <= 0) {
      setError('This discussion could not be found.');
      setLoading(false);
      return;
    }

    const [discussionResult, commentsResult, votesResult] = await Promise.all([
      supabase
        .from('discussions')
        .select('id, title, content, topic, author_id, author_name, author_avatar_url, created_at')
        .eq('id', discussionId)
        .maybeSingle(),
      supabase
        .from('discussion_comments')
        .select('id, discussion_id, author_id, author_name, author_avatar_url, content, created_at')
        .eq('discussion_id', discussionId)
        .order('created_at', { ascending: true }),
      supabase.from('discussion_votes').select('user_id, value').eq('discussion_id', discussionId),
    ]);

    if (discussionResult.error || commentsResult.error || votesResult.error) {
      setError(
        discussionResult.error?.message ??
          commentsResult.error?.message ??
          votesResult.error?.message ??
          'Could not load this discussion.'
      );
      setLoading(false);
      return;
    }

    if (!discussionResult.data) {
      setDiscussion(null);
      setComments([]);
      setError('This discussion no longer exists.');
      setLoading(false);
      return;
    }

    const voteRows = votesResult.data ?? [];
    const currentUserId = user?.id ?? null;
    const score = voteRows.reduce((total: number, row: any) => total + row.value, 0);
    const ownVote = voteRows.find((row: any) => row.user_id === currentUserId)?.value ?? 0;

    setDiscussion({
      ...discussionResult.data,
      comment_count: commentsResult.data?.length ?? 0,
      vote_score: score,
      user_vote: ownVote as -1 | 0 | 1,
    } as Discussion);
    setComments((commentsResult.data ?? []) as Comment[]);
    setError(null);
    setLoading(false);
  }, [discussionId, supabase, user?.id]);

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

  const submitComment = async () => {
    const content = commentText.trim();
    if (!user?.id || !discussion || content.length === 0 || sending) return;

    setSending(true);
    setError(null);
    const authorName =
      user.fullName || user.username || user.primaryEmailAddress?.emailAddress?.split('@')[0] || 'Student';

    try {
      const { data, error: insertError } = await supabase
        .from('discussion_comments')
        .insert({
          discussion_id: discussion.id,
          author_id: user.id,
          author_name: authorName,
          author_avatar_url: user.imageUrl || null,
          content,
        })
        .select('id, discussion_id, author_id, author_name, author_avatar_url, content, created_at')
        .single();

      if (insertError) throw insertError;
      setComments((prev) => [...prev, data as Comment]);
      setDiscussion((prev) => (prev ? { ...prev, comment_count: prev.comment_count + 1 } : prev));
      setCommentText('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not add your comment.');
    } finally {
      setSending(false);
    }
  };

  const toggleVote = async (value: -1 | 1) => {
    if (!user?.id || !discussion || voting) return;

    const previousVote = discussion.user_vote;
    const nextVote: -1 | 0 | 1 = previousVote === value ? 0 : value;
    setVoting(true);
    setDiscussion((prev) =>
      prev ? { ...prev, user_vote: nextVote, vote_score: prev.vote_score + nextVote - previousVote } : prev
    );

    try {
      if (nextVote === 0) {
        const { error: deleteError } = await supabase
          .from('discussion_votes')
          .delete()
          .eq('discussion_id', discussion.id)
          .eq('user_id', user.id);
        if (deleteError) throw deleteError;
      } else {
        const { error: upsertError } = await supabase.from('discussion_votes').upsert(
          { discussion_id: discussion.id, user_id: user.id, value: nextVote },
          { onConflict: 'discussion_id,user_id' }
        );
        if (upsertError) throw upsertError;
      }
    } catch (err: unknown) {
      setDiscussion((prev) =>
        prev ? { ...prev, user_vote: previousVote, vote_score: prev.vote_score - nextVote + previousVote } : prev
      );
      setError(err instanceof Error ? err.message : 'Could not update your vote.');
    } finally {
      setVoting(false);
    }
  };

  const isOwner = Boolean(user?.id && discussion?.author_id === user.id);

  const showDiscussionActions = () => {
    if (!isOwner || !discussion || !user?.id) return;
    Alert.alert('Discussion options', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Edit discussion',
        onPress: () => router.push({ pathname: '/create-discussion', params: { id: String(discussion.id) } }),
      },
      {
        text: 'Delete discussion',
        style: 'destructive',
        onPress: () =>
          Alert.alert('Delete discussion?', 'Its comments and votes will also be deleted.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                const { data, error: deleteError } = await supabase
                  .from('discussions')
                  .delete()
                  .eq('id', discussion.id)
                  .eq('author_id', user.id)
                  .select('id')
                  .maybeSingle();
                if (deleteError || !data) {
                  setError(deleteError?.message ?? 'This discussion could not be deleted. Check the ownership policy in Supabase.');
                  return;
                }
                router.replace('/(tabs)');
              },
            },
          ]),
      },
    ]);
  };

  const topPad = Platform.OS === 'android' ? insets.top + 8 : insets.top + 4;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: topPad }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12, minHeight: 42 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" style={{ padding: 6, marginRight: 10 }}>
          <Icon name="arrow-left" size={22} color={colors.navy} />
        </Pressable>
        <Text style={{ color: colors.navy, fontSize: 17, fontWeight: '800', flex: 1 }}>Discussion</Text>
        {isOwner ? (
          <Pressable
            onPress={showDiscussionActions}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Discussion options"
            style={({ pressed }) => ({
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? colors.tint : 'transparent',
            })}
          >
            <Icon name="more-horizontal" size={22} color={colors.muted} />
          </Pressable>
        ) : (
          <Pressable onPress={refresh} disabled={refreshing} hitSlop={10} accessibilityRole="button" style={{ padding: 6 }}>
            <Icon name="refresh-cw" size={19} color={colors.muted} />
          </Pressable>
        )}
      </View>

      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 22 }}
          >
            {error ? <Banner>{error}</Banner> : null}
            {discussion ? (
              <>
                <Card padding={17} style={{ marginBottom: 22 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                    <Avatar url={discussion.author_avatar_url} name={discussion.author_name || 'Student'} size={40} kind="user" />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '700' }}>{discussion.author_name || 'Student'}</Text>
                      <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{timeAgo(discussion.created_at, true)}</Text>
                    </View>
                    <View style={{ backgroundColor: colors.tint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }}>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{discussion.topic}</Text>
                    </View>
                  </View>
                  <Text style={{ color: colors.navy, fontSize: 21, lineHeight: 28, fontWeight: '800', marginBottom: 10 }}>{discussion.title}</Text>
                  <Text style={{ color: colors.text, fontSize: 15, lineHeight: 23 }}>{discussion.content}</Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 17, paddingTop: 13, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Pressable onPress={() => toggleVote(1)} disabled={voting} hitSlop={8} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel="Upvote">
                      <Icon name="arrow-up" size={21} color={discussion.user_vote === 1 ? colors.primary : colors.muted} strokeWidth={discussion.user_vote === 1 ? 2.8 : 2} />
                    </Pressable>
                    <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '800', marginHorizontal: 5 }}>{discussion.vote_score}</Text>
                    <Pressable onPress={() => toggleVote(-1)} disabled={voting} hitSlop={8} style={{ padding: 4, marginRight: 14 }} accessibilityRole="button" accessibilityLabel="Downvote">
                      <Icon name="arrow-down" size={21} color={discussion.user_vote === -1 ? colors.like : colors.muted} strokeWidth={discussion.user_vote === -1 ? 2.8 : 2} />
                    </Pressable>
                    <Icon name="message" size={18} color={colors.muted} />
                    <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', marginLeft: 6 }}>
                      {discussion.comment_count} {discussion.comment_count === 1 ? 'comment' : 'comments'}
                    </Text>
                  </View>
                </Card>

                <Text style={{ color: colors.navy, fontSize: 17, fontWeight: '800', marginBottom: 13 }}>Comments</Text>
                {comments.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                    <Icon name="message" size={26} color={colors.mutedLight} />
                    <Text style={{ color: colors.muted, fontSize: 14, marginTop: 9 }}>Be the first to join the conversation.</Text>
                  </View>
                ) : (
                  comments.map((comment) => (
                    <View key={comment.id} style={{ flexDirection: 'row', marginBottom: 18 }}>
                      <Avatar url={comment.author_avatar_url} name={comment.author_name || 'Student'} size={34} kind="user" />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
                          <Text style={{ color: colors.navy, fontSize: 13, fontWeight: '700' }}>{comment.author_name || 'Student'}</Text>
                          <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 8 }}>{timeAgo(comment.created_at, true)}</Text>
                        </View>
                        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 4 }}>{comment.content}</Text>
                      </View>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </ScrollView>

          {discussion ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, paddingTop: 10, paddingBottom: Math.max(insets.bottom, 12), borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }}>
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder="Add a comment..."
                placeholderTextColor={colors.mutedLight}
                multiline
                maxLength={2000}
                editable={!sending}
                style={{ flex: 1, maxHeight: 112, minHeight: 44, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radii.lg, paddingHorizontal: 14, paddingVertical: 11, color: colors.navy, fontSize: 14, lineHeight: 20, marginRight: 10 }}
              />
              <Button
                label="Send"
                icon="send"
                size="sm"
                loading={sending}
                disabled={!commentText.trim() || sending}
                onPress={submitComment}
                style={{ minWidth: 82, marginBottom: 1 }}
              />
            </View>
          ) : null}
        </>
      )}
    </KeyboardAvoidingView>
  );
}
