import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useKeyboard } from '../../../lib/use-keyboard';
import { clockTime, dayKey, dayLabel } from '../../../lib/time';
import { colors, shadows } from '../../../lib/theme';
import Avatar from '../../../components/Avatar';
import Banner from '../../../components/ui/Banner';
import Icon from '../../../components/ui/Icon';

type MessageRow = {
  id: number;
  conversation_id: number;
  sender_id: string;
  sender_type: 'student' | 'club';
  content: string;
  created_at: string;
};

type ChatItem =
  | { type: 'day'; key: string; label: string }
  | { type: 'msg'; key: string; message: MessageRow };

const GROUP_GAP_MS = 5 * 60 * 1000; // messages further apart than this start a new group

// New messages pop in; the history that was already there when the chat opened does not animate.
function PopIn({ animate, children }: { animate: boolean; children: ReactNode }) {
  const progress = useRef(new Animated.Value(animate ? 0 : 1)).current;

  useEffect(() => {
    if (!animate) return;
    Animated.timing(progress, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [animate, progress]);

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

export default function ChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboard();
  const listRef = useRef<FlatList<ChatItem>>(null);
  const initialIds = useRef<Set<number> | null>(null); // ids present when the chat first loaded
  const supabase = useSupabase();
  const { user } = useUser();
  const params = useLocalSearchParams<{
    conversationId: string;
    title?: string;
    clubOwnerId?: string;
  }>();

  const conversationId = Number(params.conversationId);
  const title = params.title ?? 'Chat';
  const userId = user?.id;
  const senderType: 'student' | 'club' =
    userId && params.clubOwnerId === userId ? 'club' : 'student';

  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadMessages = useCallback(async () => {
    if (!Number.isFinite(conversationId)) return;
    const { data, error } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, sender_type, content, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(200);

    if (error) {
      setErrorMsg(error.message);
    } else {
      setErrorMsg(null);
      const rows = (data ?? []) as MessageRow[];
      if (!initialIds.current) initialIds.current = new Set(rows.map((r) => r.id));
      setMessages(rows);
    }
    setLoading(false);
  }, [supabase, conversationId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!Number.isFinite(conversationId)) return;

    const channel = supabase
      .channel(`room-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const incoming = payload.new as MessageRow;
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, conversationId]);

  // Keep the latest message visible when the keyboard opens
  useEffect(() => {
    if (keyboard.open) setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 60);
  }, [keyboard.open]);

  const sendMessage = async () => {
    const trimmed = text.trim();
    if (!trimmed || !userId || sending || !Number.isFinite(conversationId)) return;

    setSending(true);
    setErrorMsg(null);
    setText('');

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: userId,
        sender_type: senderType,
        content: trimmed,
      })
      .select('id, conversation_id, sender_id, sender_type, content, created_at')
      .single();

    setSending(false);

    if (error) {
      setErrorMsg(error.message);
      setText(trimmed);
      return;
    }

    if (data) {
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as MessageRow]));
    }
  };

  // Messages interleaved with a date separator whenever the day changes
  const items = useMemo<ChatItem[]>(() => {
    const out: ChatItem[] = [];
    let lastDay = '';
    for (const m of messages) {
      const k = dayKey(m.created_at);
      if (k !== lastDay) {
        out.push({ type: 'day', key: `day-${k}`, label: dayLabel(m.created_at) });
        lastDay = k;
      }
      out.push({ type: 'msg', key: `msg-${m.id}`, message: m });
    }
    return out;
  }, [messages]);

  const canSend = !!text.trim() && !sending;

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
          accessibilityLabel="Go back"
          style={{ marginRight: 12 }}
        >
          <Icon name="arrow-left" size={24} color={colors.navy} />
        </Pressable>
        <Avatar name={title} size={40} />
        <Text style={{ flex: 1, marginLeft: 12, fontSize: 17, fontWeight: '700', color: colors.navy }} numberOfLines={1}>
          {title}
        </Text>
      </View>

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

            const animate = !!initialIds.current && !initialIds.current.has(m.id);

            return (
              <PopIn animate={animate}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                    justifyContent: isMine ? 'flex-end' : 'flex-start',
                    marginBottom: endsGroup ? 14 : 4,
                  }}
                >
                  {!isMine && (
                    <View style={{ width: 28, marginRight: 8 }}>{endsGroup ? <Avatar name={title} size={28} /> : null}</View>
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
                    <Text style={{ fontSize: 15.5, lineHeight: 21, color: isMine ? '#fff' : colors.navy }}>{m.content}</Text>
                    {endsGroup && (
                      <Text
                        style={{
                          fontSize: 11,
                          marginTop: 3,
                          alignSelf: 'flex-end',
                          color: isMine ? 'rgba(255,255,255,0.75)' : colors.muted,
                        }}
                      >
                        {clockTime(m.created_at)}
                      </Text>
                    )}
                  </View>
                </View>
              </PopIn>
            );
          }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: colors.muted, marginTop: 64, paddingHorizontal: 24, lineHeight: 21 }}>
              Say hello to {title} to start the conversation.
            </Text>
          }
        />
      )}

      {/* Composer */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-end',
          paddingHorizontal: 14,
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
          placeholder="Type a message…"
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
            fontSize: 15.5,
            color: colors.navy,
            maxHeight: 120,
            marginRight: 10,
          }}
        />
        <Pressable
          onPress={sendMessage}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={({ pressed }) => [
            {
              width: 46,
              height: 46,
              borderRadius: 23,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: canSend ? (pressed ? colors.primaryPressed : colors.primary) : colors.disabled,
              transform: [{ scale: pressed && canSend ? 0.94 : 1 }],
            },
            canSend ? shadows.card : null,
          ]}
        >
          {sending ? <ActivityIndicator size="small" color="#fff" /> : <Icon name="send" size={20} color="#fff" />}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
