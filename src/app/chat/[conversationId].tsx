import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useKeyboard } from '../../../lib/use-keyboard';
import { clockTime, dayKey, dayLabel } from '../../../lib/time';

import Avatar from '../../../components/Avatar';
import Banner from '../../../components/ui/Banner';
import Icon from '../../../components/ui/Icon';

type MessageRow = {
  id: string;
  sender_id: string;
  content: string;
  created_at: string;
};

type DirectConversationState = {
  id: string;
  participant_one_id: string;
  participant_two_id: string;
  created_by: string;
  status: 'pending' | 'accepted' | 'declined';
};

type PendingLocationInvitation = { id: string; requester_id: string; expires_at: string };

type ChatItem =
  | { type: 'day'; key: string; label: string }
  | { type: 'msg'; key: string; message: MessageRow };

const GROUP_GAP_MS = 5 * 60 * 1000; // messages further apart than this start a new group

export default function ChatScreen() {
  const { colors, shadows } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboard();
  const listRef = useRef<FlatList<ChatItem>>(null);
  const initialIds = useRef<Set<string> | null>(null); // ids present when the chat first loaded
  const supabase = useSupabase();
  const { user } = useUser();
  const params = useLocalSearchParams<{
    conversationId: string;
    title?: string;
    clubOwnerId?: string;
    conversationType?: string;
    peerAvatarUrl?: string;
  }>();

  const conversationId = String(params.conversationId ?? '');
  const isDirectConversation = params.conversationType === 'direct';
  const clubConversationId = Number(conversationId);
  const validConversationId = isDirectConversation
    ? /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(conversationId)
    : Number.isSafeInteger(clubConversationId) && clubConversationId > 0;
  const title = params.title ?? tr('chat.titleFallback');
  const userId = user?.id;
  const senderType: 'student' | 'club' =
    userId && params.clubOwnerId === userId ? 'club' : 'student';

  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingLocationInvitation, setPendingLocationInvitation] = useState<PendingLocationInvitation | null>(null);
  const [directConversation, setDirectConversation] = useState<DirectConversationState | null>(null);
  const [requestActionLoading, setRequestActionLoading] = useState(false);

  const loadPendingLocationInvitation = useCallback(async () => {
    if (isDirectConversation || !userId || !validConversationId) {
      setPendingLocationInvitation(null);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('live_location_sessions')
        .select('id, requester_id, expires_at')
        .eq('conversation_id', clubConversationId)
        .eq('recipient_id', userId)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!error) setPendingLocationInvitation((data as PendingLocationInvitation | null) ?? null);
    } catch (queryError) {
      console.warn('[live-location] Could not refresh the pending invitation:', queryError);
    }
  }, [supabase, userId, isDirectConversation, validConversationId, clubConversationId]);

  useFocusEffect(
    useCallback(() => {
      if (isDirectConversation) return;
      void loadPendingLocationInvitation();
      const poll = setInterval(() => void loadPendingLocationInvitation(), 5_000);
      return () => clearInterval(poll);
    }, [loadPendingLocationInvitation, isDirectConversation]),
  );

  const loadDirectConversation = useCallback(async () => {
    if (!isDirectConversation || !validConversationId || !userId) {
      setDirectConversation(null);
      return;
    }

    const { data, error } = await supabase
      .from('direct_conversations')
      .select('id, participant_one_id, participant_two_id, created_by, status')
      .eq('id', conversationId)
      .maybeSingle();

    if (error) {
      setErrorMsg(error.message);
      return;
    }
    if (!data) {
      setErrorMsg(tr('messages.directConversationUnavailable'));
      return;
    }
    setDirectConversation(data as DirectConversationState);
  }, [supabase, conversationId, isDirectConversation, validConversationId, userId, tr]);

  const loadMessages = useCallback(async () => {
    if (!validConversationId) {
      setErrorMsg(tr('chat.invalidConversation'));
      setLoading(false);
      return;
    }

    if (isDirectConversation) {
      const { data, error } = await supabase
        .from('direct_messages')
        .select('id, direct_conversation_id, sender_id, content, created_at')
        .eq('direct_conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .limit(200);

      if (error) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg(null);
        const rows = (data ?? []).map((row: any) => ({
          id: String(row.id),
          sender_id: row.sender_id,
          content: row.content,
          created_at: row.created_at,
        })) as MessageRow[];
        if (!initialIds.current) initialIds.current = new Set(rows.map((r) => r.id));
        setMessages(rows);
      }
    } else {
      const { data, error } = await supabase
        .from('messages')
        .select('id, conversation_id, sender_id, sender_type, content, created_at')
        .eq('conversation_id', clubConversationId)
        .order('created_at', { ascending: true })
        .limit(200);

      if (error) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg(null);
        const rows = (data ?? []).map((row: any) => ({
          id: String(row.id),
          sender_id: row.sender_id,
          content: row.content,
          created_at: row.created_at,
        })) as MessageRow[];
        if (!initialIds.current) initialIds.current = new Set(rows.map((r) => r.id));
        setMessages(rows);
      }
    }
    setLoading(false);
  }, [supabase, conversationId, isDirectConversation, validConversationId, clubConversationId, tr]);

  useEffect(() => {
    void loadMessages();
    if (isDirectConversation) void loadDirectConversation();
  }, [loadMessages, loadDirectConversation, isDirectConversation]);

  useEffect(() => {
    if (!validConversationId) return;

    let channel = supabase.channel(`${isDirectConversation ? 'direct-room' : 'room'}-${conversationId}`);
    if (isDirectConversation) {
      channel = channel.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'direct_conversations',
          filter: `id=eq.${conversationId}`,
        },
        (payload) => {
          const updated = payload.new as DirectConversationState;
          setDirectConversation(updated);
        },
      );
      channel = channel.on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'direct_messages',
          filter: `direct_conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const row = payload.new as { id: string; sender_id: string; content: string; created_at: string };
          const incoming: MessageRow = {
            id: String(row.id),
            sender_id: row.sender_id,
            content: row.content,
            created_at: row.created_at,
          };
          setMessages((prev) => (prev.some((message) => message.id === incoming.id) ? prev : [...prev, incoming]));
        },
      );
    } else {
      channel = channel.on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${clubConversationId}`,
        },
        (payload) => {
          const row = payload.new as { id: number; sender_id: string; content: string; created_at: string };
          const incoming: MessageRow = {
            id: String(row.id),
            sender_id: row.sender_id,
            content: row.content,
            created_at: row.created_at,
          };
          setMessages((prev) => (prev.some((message) => message.id === incoming.id) ? prev : [...prev, incoming]));
        },
      );
    }
    channel.subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, conversationId, isDirectConversation, validConversationId, clubConversationId]);

  const acceptMessageRequest = useCallback(async () => {
    if (!directConversation || !userId || requestActionLoading) return;
    setRequestActionLoading(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.rpc('accept_direct_message_request', {
        p_conversation_id: conversationId,
      });
      if (error) throw new Error(error.message);
      setDirectConversation({ ...directConversation, status: 'accepted' });
    } catch (error: unknown) {
      setErrorMsg(error instanceof Error ? error.message : tr('common.error'));
    } finally {
      setRequestActionLoading(false);
    }
  }, [supabase, conversationId, directConversation, userId, requestActionLoading, tr]);

  const declineMessageRequest = useCallback(async () => {
    if (!directConversation || !userId || requestActionLoading) return;
    setRequestActionLoading(true);
    setErrorMsg(null);
    try {
      const { error } = await supabase.rpc('decline_direct_message_request', {
        p_conversation_id: conversationId,
      });
      if (error) throw new Error(error.message);
      router.replace('/(tabs)/messages');
    } catch (error: unknown) {
      setErrorMsg(error instanceof Error ? error.message : tr('common.error'));
    } finally {
      setRequestActionLoading(false);
    }
  }, [supabase, conversationId, directConversation, userId, requestActionLoading, router, tr]);

  const sendMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || !userId || sending || !validConversationId || !canCompose) return;

    setSending(true);
    setErrorMsg(null);
    setText('');

    try {
      if (isDirectConversation) {
        const { data, error } = await supabase.rpc('send_direct_message', {
          p_conversation_id: conversationId,
          p_content: trimmed,
        });
        if (error) throw new Error(error.message);

        const rawMessage = (Array.isArray(data) ? data[0] : data) as {
          id: string;
          sender_id: string;
          content: string;
          created_at: string;
        } | null;
        if (rawMessage) {
          const incoming: MessageRow = {
            id: String(rawMessage.id),
            sender_id: rawMessage.sender_id,
            content: rawMessage.content,
            created_at: rawMessage.created_at,
          };
          setMessages((prev) => (prev.some((message) => message.id === incoming.id) ? prev : [...prev, incoming]));
        } else {
          await loadMessages();
        }
        return;
      }

      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: clubConversationId,
          sender_id: userId,
          sender_type: senderType,
          content: trimmed,
        })
        .select('id, conversation_id, sender_id, sender_type, content, created_at')
        .single();
      if (error) throw new Error(error.message);
      if (data) {
        const incoming: MessageRow = {
          id: String(data.id),
          sender_id: data.sender_id,
          content: data.content,
          created_at: data.created_at,
        };
        setMessages((prev) => (prev.some((message) => message.id === incoming.id) ? prev : [...prev, incoming]));
      }
    } catch (error: unknown) {
      setErrorMsg(error instanceof Error ? error.message : tr('common.error'));
      setText(trimmed);
    } finally {
      setSending(false);
    }
  };

  // Keep the latest message visible when the keyboard opens
  useEffect(() => {
    if (keyboard.open) setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
  }, [keyboard.open]);

  // Messages interleaved with a date separator whenever the day changes
  const items = useMemo<ChatItem[]>(() => {
    const out: ChatItem[] = [];
    let lastDay = '';
    for (const m of messages) {
      const k = dayKey(m.created_at);
      if (k !== lastDay) {
        out.push({ type: 'day', key: `day-${k}`, label: dayLabel(m.created_at, language) });
        lastDay = k;
      }
      out.push({ type: 'msg', key: `msg-${m.id}`, message: m });
    }
    return out;
  }, [messages, language]);

  const isPendingRecipient = Boolean(
    isDirectConversation && directConversation?.status === 'pending' && directConversation.created_by !== userId,
  );
  const isPendingInitiatorAfterFirstMessage = Boolean(
    isDirectConversation &&
      directConversation?.status === 'pending' &&
      directConversation.created_by === userId &&
      messages.length > 0,
  );
  const directConversationReady = !isDirectConversation || Boolean(directConversation);
  const canCompose =
    directConversationReady &&
    (!isDirectConversation || directConversation?.status === 'accepted' ||
      (directConversation?.status === 'pending' && directConversation.created_by === userId && messages.length === 0));
  const canSend = !!text.trim() && !sending && canCompose;

  // Android (edge-to-edge) does not resize for the keyboard, so lift the composer ourselves.
  // iOS is handled by KeyboardAvoidingView.
  const composerBottom = keyboard.open
    ? Platform.OS === 'android'
      ? keyboard.height + 10
      : 10
    : Math.max(insets.bottom, 10);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            paddingTop: insets.top + 8,
            paddingBottom: 12,
            paddingHorizontal: 16,
            backgroundColor: colors.surface,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/messages'))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={tr('chat.goBack')}
          style={{ marginRight: 12 }}
        >
          <Icon name="arrow-left" size={24} color={colors.navy} />
        </Pressable>
        <Avatar url={isDirectConversation ? params.peerAvatarUrl : undefined} name={title} size={40} kind={isDirectConversation ? 'user' : 'club'} />
        <Text style={{ flex: 1, marginLeft: 12, fontSize: 17, fontWeight: '700', color: colors.navy }} numberOfLines={1}>
          {title}
        </Text>
        {!isDirectConversation ? (
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/live-location/[conversationId]',
              params: { conversationId: String(conversationId), title },
            })
          }
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={tr('chat.liveLocation')}
          style={{ width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tint }}
        >
          <Icon name="map-pin" size={21} color={colors.primary} />
        </Pressable>
        ) : null}
      </View>

      {!isDirectConversation && pendingLocationInvitation && (
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/live-location/[conversationId]',
              params: { conversationId: String(conversationId), title },
            })
          }
          accessibilityRole="button"
          style={{
            marginHorizontal: 16,
            marginTop: 10,
            padding: 13,
            borderRadius: 15,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.tint,
            borderWidth: 1,
            borderColor: colors.tintStrong,
          }}
        >
          <Icon name="map-pin" size={21} color={colors.primary} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={{ color: colors.navy, fontWeight: '800', fontSize: 13 }}>
              {tr('liveLocation.invitationTitle')}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
              {tr('liveLocation.openInvitation')}
            </Text>
          </View>
          <Icon name="chevron-right" size={19} color={colors.primary} />
        </Pressable>
      )}

      {isDirectConversation && isPendingRecipient ? (
        <View style={{ marginHorizontal: 16, marginTop: 12, padding: 14, borderRadius: 16, backgroundColor: colors.warningBg, borderWidth: 1, borderColor: colors.warningBorder }}>
          <Text style={{ color: colors.navy, fontWeight: '800', fontSize: 14 }}>{tr('messages.messageRequestTitle')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 5 }}>{tr('messages.messageRequestHint')}</Text>
          <View style={{ flexDirection: 'row', marginTop: 12 }}>
            <Pressable
              onPress={() => void acceptMessageRequest()}
              disabled={requestActionLoading}
              style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', marginRight: 8, opacity: requestActionLoading ? 0.6 : 1 }}
            >
              {requestActionLoading ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{tr('messages.acceptRequest')}</Text>}
            </Pressable>
            <Pressable
              onPress={() => void declineMessageRequest()}
              disabled={requestActionLoading}
              style={{ flex: 1, paddingVertical: 11, borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', opacity: requestActionLoading ? 0.6 : 1 }}
            >
              <Text style={{ color: colors.danger, fontWeight: '800' }}>{tr('messages.declineRequest')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {isDirectConversation && directConversation?.status === 'pending' && directConversation.created_by === userId && messages.length > 0 ? (
        <View style={{ marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: colors.tint }}>
          <Text style={{ color: colors.navy, fontSize: 13, textAlign: 'center' }}>{tr('messages.waitingForRequestAcceptance')}</Text>
        </View>
      ) : null}

      {isDirectConversation && directConversation?.status === 'declined' ? (
        <View style={{ marginHorizontal: 16, marginTop: 12, padding: 12, borderRadius: 14, backgroundColor: colors.dangerBg }}>
          <Text style={{ color: colors.danger, fontSize: 13, textAlign: 'center' }}>{tr('messages.requestWasDeclined')}</Text>
        </View>
      ) : null}

      {errorMsg && (
        <View style={{ marginHorizontal: 20, marginTop: 12 }}>
          <Banner>{errorMsg}</Banner>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={16}
          maxToRenderPerBatch={12}
          windowSize={9}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, flexGrow: 1 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: initialIds.current !== null && messages.length > initialIds.current.size })}
          renderItem={({ item, index }) => {
            if (item.type === 'day') {
              return (
                <View style={{ alignItems: 'center', marginTop: index === 0 ? 4 : 14, marginBottom: 12 }}>
                  <View style={{ backgroundColor: colors.bubbleOther, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5 }}>
                    <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{item.label}</Text>
                  </View>
                </View>
              );
            }

            const m = item.message;
            const isMine = m.sender_id === userId;

            // Group consecutive messages from the same sender: tight spacing, one avatar and one tail per group
            const next = items[index + 1];
            const endsGroup =
              !next ||
              next.type === 'day' ||
              next.message.sender_id !== m.sender_id ||
              new Date(next.message.created_at).getTime() - new Date(m.created_at).getTime() > GROUP_GAP_MS;

            return (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-end',
                  justifyContent: isMine ? 'flex-end' : 'flex-start',
                  marginBottom: endsGroup ? 14 : 4,
                }}
              >
                {!isMine && (
                  <View style={{ width: 28, marginRight: 8 }}>{endsGroup ? <Avatar url={isDirectConversation ? params.peerAvatarUrl : undefined} name={title} size={28} kind={isDirectConversation ? 'user' : 'club'} /> : null}</View>
                )}
                <View
                  style={{
                    maxWidth: '78%',
                    paddingHorizontal: 14,
                    paddingTop: 10,
                    paddingBottom: endsGroup ? 7 : 10,
                    borderRadius: 20,
                    borderBottomRightRadius: isMine && endsGroup ? 6 : 20,
                    borderBottomLeftRadius: !isMine && endsGroup ? 6 : 20,
                    backgroundColor: isMine ? colors.primary : colors.bubbleOther,
                  }}
                >
                  <Text style={{ fontSize: 15.5, lineHeight: 21, color: isMine ? colors.onPrimary : colors.navy }}>{m.content}</Text>
                  {endsGroup && (
                    <Text
                      style={{
                        fontSize: 11,
                        marginTop: 3,
                        alignSelf: 'flex-end',
                        color: isMine ? colors.onPrimary : colors.muted,
                      }}
                    >
                      {clockTime(m.created_at, language)}
                    </Text>
                  )}
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: colors.muted, marginTop: 64, paddingHorizontal: 24, lineHeight: 21 }}>
              {tr('chat.emptyWithName', { name: title })}
            </Text>
          }
        />
      )}

      {/* Composer */}
      {isDirectConversation && (isPendingRecipient || isPendingInitiatorAfterFirstMessage || directConversation?.status === 'declined') ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 14, paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 13, lineHeight: 19 }}>
            {directConversation?.status === 'declined' ? tr('messages.requestWasDeclined') : isPendingRecipient ? tr('messages.acceptToReply') : tr('messages.waitingForRequestAcceptance')}
          </Text>
        </View>
      ) : (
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
          value={text}
          onChangeText={setText}
          placeholder={tr('chat.typeMessage')}
          placeholderTextColor={colors.mutedLight}
          multiline
          maxLength={2000}
          style={{
            flex: 1,
            backgroundColor: colors.bg,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 22,
            paddingHorizontal: 16,
            paddingTop: 11,
            paddingBottom: 11,
            minHeight: 50,
            fontSize: 15.5,
            color: colors.text,
            maxHeight: 120,
            marginRight: 10,
            writingDirection: 'auto',
          }}
        />
        <Pressable
          onPress={sendMessage}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={tr('chat.send')}
          accessibilityState={{ disabled: !canSend }}
          hitSlop={4}
          style={({ pressed }) => [
            {
              width: 52,
              height: 52,
              flexShrink: 0,
              alignSelf: 'center',
              marginLeft: 2,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: canSend
                ? (pressed ? colors.primaryPressed : colors.primary)
                : colors.tintStrong,
              borderWidth: canSend ? 0 : 1,
              borderColor: canSend ? 'transparent' : colors.border,
              transform: [{ scale: pressed && canSend ? 0.96 : 1 }],
            },
            canSend ? shadows.card : null,
          ]}
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Icon name="send" size={20} color={canSend ? colors.onPrimary : colors.primary} />
          )}
        </Pressable>
      </View>
      )}
    </KeyboardAvoidingView>
  );
}
