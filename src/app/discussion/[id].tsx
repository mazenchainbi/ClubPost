import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../../lib/supabase';
import { useKeyboard } from '../../../lib/use-keyboard';
import { timeAgo } from '../../../lib/time';
import Avatar from '../../../components/Avatar';
import Banner from '../../../components/ui/Banner';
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
  const { colors, shadows } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboard();
  const commentsScrollRef = useRef<ScrollViewInstance>(null);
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
  const [optionsMode, setOptionsMode] = useState<'actions' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const topicKey = discussion?.topic === 'Studies' ? 'discussion.topicStudies' : discussion?.topic === 'Technology' ? 'discussion.topicTechnology' : discussion?.topic === 'Campus' ? 'discussion.topicCampus' : discussion?.topic === 'Events' ? 'discussion.topicEvents' : 'discussion.topicGeneral';

  // Keep the latest comments visible when the keyboard opens or a comment is added.
  useEffect(() => {
    if (!keyboard.open) return;
    const frame = requestAnimationFrame(() => commentsScrollRef.current?.scrollToEnd({ animated: true }));
    return () => cancelAnimationFrame(frame);
  }, [keyboard.open, comments.length]);

  const load = useCallback(async () => {
    if (!Number.isFinite(discussionId) || discussionId <= 0) {
      setError(tr('discussion.loadFailed'));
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
          tr('discussion.loadFailed')
      );
      setLoading(false);
      return;
    }

    if (!discussionResult.data) {
      setDiscussion(null);
      setComments([]);
      setError(tr('discussion.loadFailed'));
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
  }, [discussionId, supabase, user?.id, tr]);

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
      setError(err instanceof Error ? err.message : tr('discussion.commentFailed'));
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
      setError(err instanceof Error ? err.message : tr('discussion.voteFailed'));
    } finally {
      setVoting(false);
    }
  };

  const isOwner = Boolean(user?.id && discussion?.author_id === user.id);

  const showDiscussionActions = () => {
    if (!isOwner || !discussion || !user?.id) return;
    setOptionsMode('actions');
  };

  const editDiscussion = () => {
    if (!discussion) return;
    setOptionsMode(null);
    router.push({ pathname: '/create-discussion', params: { id: String(discussion.id) } });
  };

  const deleteDiscussion = async () => {
    if (!discussion || !user?.id || deleting) return;
    setDeleting(true);

    const { data, error: deleteError } = await supabase
      .from('discussions')
      .delete()
      .eq('id', discussion.id)
      .eq('author_id', user.id)
      .select('id')
      .maybeSingle();

    setDeleting(false);
    if (deleteError || !data) {
      setOptionsMode(null);
      setError(deleteError?.message ?? tr('discussion.updateOwnershipFailed'));
      return;
    }

    setOptionsMode(null);
    router.replace('/(tabs)');
  };

  const topPad = Platform.OS === 'android' ? insets.top + 8 : insets.top + 4;
  // Mirrors the Messages composer: iOS uses KeyboardAvoidingView, while Android
  // edge-to-edge keyboards need an explicit bottom offset from useKeyboard().
  const composerBottom = keyboard.open
    ? Platform.OS === 'android'
      ? keyboard.height + 10
      : 10
    : Math.max(insets.bottom, 10);
  const canSendComment = Boolean(commentText.trim()) && !sending;

  return (
    <>
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: topPad }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, marginBottom: 12, minHeight: 42 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" style={{ padding: 6, marginRight: 10 }}>
          <Icon name="arrow-left" size={22} color={colors.navy} />
        </Pressable>
        <Text style={{ color: colors.navy, fontSize: 17, fontWeight: '800', flex: 1 }}>{tr('discussion.detailTitle')}</Text>
        {isOwner ? (
          <Pressable
            onPress={showDiscussionActions}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={tr('discussion.optionsAccessibility')}
            android_ripple={{ color: colors.tintStrong, borderless: true }}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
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
            ref={commentsScrollRef}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 22 }}
          >
            {error ? <Banner>{error}</Banner> : null}
            {discussion ? (
              <>
                <Card padding={17} style={{ marginBottom: 22 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                    <Pressable
                      onPress={() => router.push({ pathname: '/member/[id]', params: { id: discussion.author_id, name: discussion.author_name || 'Student', avatarUrl: discussion.author_avatar_url || '' } })}
                      disabled={!discussion.author_id}
                      accessibilityRole="button"
                      accessibilityLabel={tr('common.viewMemberProfile', { name: discussion.author_name || tr('common.member') })}
                      style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}
                    >
                      <Avatar url={discussion.author_avatar_url} name={discussion.author_name || 'Student'} size={40} kind="user" />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '700' }}>{discussion.author_name || 'Student'}</Text>
                        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{timeAgo(discussion.created_at, true, language)}</Text>
                      </View>
                    </Pressable>
                    <View style={{ backgroundColor: colors.tint, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }}>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700' }}>{tr(topicKey)}</Text>
                    </View>
                  </View>
                  <Text style={{ color: colors.navy, fontSize: 21, lineHeight: 28, fontWeight: '800', marginBottom: 10 }}>{discussion.title}</Text>
                  <Text style={{ color: colors.text, fontSize: 15, lineHeight: 23 }}>{discussion.content}</Text>

                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 17, paddingTop: 13, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Pressable onPress={() => toggleVote(1)} disabled={voting} hitSlop={8} style={{ padding: 4 }} accessibilityRole="button" accessibilityLabel={tr('common.upvote')}>
                      <Icon name="arrow-up" size={21} color={discussion.user_vote === 1 ? colors.primary : colors.muted} strokeWidth={discussion.user_vote === 1 ? 2.8 : 2} />
                    </Pressable>
                    <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '800', marginHorizontal: 5 }}>{discussion.vote_score}</Text>
                    <Pressable onPress={() => toggleVote(-1)} disabled={voting} hitSlop={8} style={{ padding: 4, marginRight: 14 }} accessibilityRole="button" accessibilityLabel={tr('common.downvote')}>
                      <Icon name="arrow-down" size={21} color={discussion.user_vote === -1 ? colors.like : colors.muted} strokeWidth={discussion.user_vote === -1 ? 2.8 : 2} />
                    </Pressable>
                    <Icon name="message" size={18} color={colors.muted} />
                    <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', marginLeft: 6 }}>
                      {discussion.comment_count} {discussion.comment_count === 1 ? 'comment' : 'comments'}
                    </Text>
                  </View>
                </Card>

                <Text style={{ color: colors.navy, fontSize: 17, fontWeight: '800', marginBottom: 13 }}>{tr('discussion.commentsTitle')}</Text>
                {comments.length === 0 ? (
                  <View style={{ alignItems: 'center', paddingVertical: 24 }}>
                    <Icon name="message" size={26} color={colors.mutedLight} />
                    <Text style={{ color: colors.muted, fontSize: 14, marginTop: 9 }}>{tr('discussion.firstComment')}</Text>
                  </View>
                ) : (
                  comments.map((comment) => (
                    <View key={comment.id} style={{ flexDirection: 'row', marginBottom: 18 }}>
                      <Pressable
                        onPress={() => router.push({ pathname: '/member/[id]', params: { id: comment.author_id, name: comment.author_name || 'Student', avatarUrl: comment.author_avatar_url || '' } })}
                        disabled={!comment.author_id}
                        accessibilityRole="button"
                        accessibilityLabel={tr('common.viewMemberProfile', { name: comment.author_name || tr('common.member') })}
                      >
                        <Avatar url={comment.author_avatar_url} name={comment.author_name || 'Student'} size={34} kind="user" />
                      </Pressable>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Pressable
                          onPress={() => router.push({ pathname: '/member/[id]', params: { id: comment.author_id, name: comment.author_name || 'Student', avatarUrl: comment.author_avatar_url || '' } })}
                          disabled={!comment.author_id}
                          accessibilityRole="button"
                          style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}
                        >
                          <Text style={{ color: colors.navy, fontSize: 13, fontWeight: '700' }}>{comment.author_name || 'Student'}</Text>
                          <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 8 }}>{timeAgo(comment.created_at, true, language)}</Text>
                        </Pressable>
                        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 4 }}>{comment.content}</Text>
                      </View>
                    </View>
                  ))
                )}
              </>
            ) : null}
          </ScrollView>

          {discussion ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 16,
                paddingTop: 10,
                paddingBottom: composerBottom,
                backgroundColor: colors.surface,
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <TextInput
                value={commentText}
                onChangeText={setCommentText}
                placeholder={tr('discussion.commentPlaceholder')}
                placeholderTextColor={colors.mutedLight}
                multiline
                maxLength={2000}
                editable={!sending}
                returnKeyType="default"
                blurOnSubmit={false}
                style={{
                  flex: 1,
                  minHeight: 50,
                  maxHeight: 120,
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 22,
                  paddingHorizontal: 16,
                  paddingTop: 11,
                  paddingBottom: 11,
                  marginRight: 10,
                  color: colors.text,
                  fontSize: 15.5,
                  lineHeight: 21,
                  writingDirection: 'auto',
                }}
              />
              <Pressable
                onPress={submitComment}
                disabled={!canSendComment}
                accessibilityRole="button"
                accessibilityLabel={tr('discussion.send')}
                accessibilityState={{ disabled: !canSendComment }}
                hitSlop={4}
                style={({ pressed }) => [
                  {
                    width: 52,
                    height: 52,
                    flexShrink: 0,
                    alignSelf: 'center',
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: canSendComment
                      ? pressed ? colors.primaryPressed : colors.primary
                      : colors.tintStrong,
                    borderWidth: canSendComment ? 0 : 1,
                    borderColor: canSendComment ? 'transparent' : colors.border,
                    transform: [{ scale: pressed && canSendComment ? 0.96 : 1 }],
                  },
                  canSendComment ? shadows.card : null,
                ]}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Icon name="send" size={20} color={canSendComment ? colors.onPrimary : colors.primary} />
                )}
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </KeyboardAvoidingView>

    <Modal
      visible={optionsMode !== null}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => setOptionsMode(null)}
    >
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(13, 27, 54, 0.46)' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr('common.closeDiscussionOptions')}
          onPress={() => setOptionsMode(null)}
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
        />

        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingHorizontal: 20,
            paddingTop: 12,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
            borderWidth: 1,
            borderColor: colors.border,
            shadowColor: '#102B5C',
            shadowOpacity: 0.16,
            shadowRadius: 22,
            shadowOffset: { width: 0, height: -6 },
            elevation: 24,
          }}
        >
          <View style={{ width: 38, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 20 }} />

          {optionsMode === 'actions' ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
                <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
                  <Icon name="more-horizontal" size={23} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.navy, fontSize: 19, fontWeight: '800', letterSpacing: -0.2 }}>{tr('discussion.optionsTitle')}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>{tr('discussion.manageHint')}</Text>
                </View>
                <Pressable
                  onPress={() => setOptionsMode(null)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={tr('common.close')}
                  style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="x" size={17} color={colors.muted} />
                </Pressable>
              </View>

              <Pressable
                onPress={editDiscussion}
                accessibilityRole="button"
                accessibilityLabel={tr('discussion.editAction')}
                android_ripple={{ color: colors.tintStrong }}
                style={{
                  width: '100%',
                  minHeight: 76,
                  alignSelf: 'stretch',
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderRadius: 18,
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  marginBottom: 10,
                  overflow: 'hidden',
                }}
              >
                <View style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 15, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 13 }}>
                  <Icon name="edit" size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.navy, fontSize: 15, fontWeight: '800' }}>{tr('discussion.editAction')}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 }}>{tr('discussion.editHint')}</Text>
                </View>
                <Icon name="chevron-right" size={20} color={colors.mutedLight} />
              </Pressable>

              <Pressable
                onPress={() => setOptionsMode('delete')}
                accessibilityRole="button"
                accessibilityLabel={tr('discussion.deleteAction')}
                android_ripple={{ color: colors.dangerBg }}
                style={{
                  width: '100%',
                  minHeight: 76,
                  alignSelf: 'stretch',
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderRadius: 18,
                  backgroundColor: colors.dangerBg,
                  borderWidth: 1,
                  borderColor: colors.dangerBg,
                  overflow: 'hidden',
                }}
              >
                <View style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 15, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center', marginRight: 13 }}>
                  <Icon name="trash" size={20} color={colors.danger} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ color: colors.danger, fontSize: 15, fontWeight: '800' }}>{tr('discussion.deleteAction')}</Text>
                  <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 }}>{tr('discussion.deleteHint')}</Text>
                </View>
                <Icon name="chevron-right" size={20} color={colors.danger} />
              </Pressable>

              <Pressable
                onPress={() => setOptionsMode(null)}
                accessibilityRole="button"
                android_ripple={{ color: colors.tintStrong }}
                style={{
                  width: '100%',
                  height: 50,
                  alignSelf: 'stretch',
                  borderRadius: 16,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.bg,
                  borderWidth: 1,
                  borderColor: colors.border,
                  marginTop: 14,
                  overflow: 'hidden',
                }}
              >
                <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '800' }}>{tr('common.cancel')}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <View style={{ alignItems: 'center', paddingTop: 4, paddingBottom: 18 }}>
                <View style={{ width: 58, height: 58, borderRadius: 20, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
                  <Icon name="trash" size={25} color={colors.danger} />
                </View>
                <Text style={{ color: colors.navy, fontSize: 19, fontWeight: '800', textAlign: 'center' }}>{tr('discussion.deleteConfirmTitle')}</Text>
                <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: 'center', marginTop: 8, maxWidth: 290 }}>
                  {tr('discussion.deleteConfirmBody')}
                </Text>
              </View>

              <Pressable
                onPress={deleteDiscussion}
                disabled={deleting}
                accessibilityRole="button"
                android_ripple={{ color: '#C9343C' }}
                style={{ height: 52, width: '100%', borderRadius: 16, backgroundColor: colors.danger, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', opacity: deleting ? 0.7 : 1, overflow: 'hidden' }}
              >
                {deleting ? <ActivityIndicator color={colors.white} /> : <Icon name="trash" size={18} color={colors.white} />}
                <Text style={{ color: colors.white, fontSize: 14, fontWeight: '800', marginLeft: 9 }}>{deleting ? 'Deleting...' : 'Delete discussion'}</Text>
              </Pressable>
              <Pressable
                onPress={() => setOptionsMode('actions')}
                disabled={deleting}
                accessibilityRole="button"
                android_ripple={{ color: colors.tintStrong }}
                style={{ height: 48, width: '100%', alignSelf: 'stretch', borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, marginTop: 10, overflow: 'hidden' }}
              >
                <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '700' }}>{tr('discussion.back')}</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    </Modal>
    </>
  );
}
