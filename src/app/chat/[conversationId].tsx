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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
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

export default function ChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ChatItem>>(null);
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
      setMessages((data ?? []) as MessageRow[]);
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

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingTop: insets.top + 8,
          paddingBottom: 12,
          paddingHorizontal: 16,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Go back" style={{ marginRight: 12 }}>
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
          contentContainerStyle={{ padding: 16, paddingBottom: 20, flexGrow: 1 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          renderItem={({ item }) => {
            if (item.type === 'day') {
              return (
                <View style={{ alignItems: 'center', marginVertical: 10 }}>
                  <View style={{ backgroundColor: colors.bubbleOther, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 5 }}>
                    <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '600' }}>{item.label}</Text>
                  </View>
                </View>
              );
            }
            const m = item.message;
            const isMine = m.sender_id === userId;
            return (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: isMine ? 'flex-end' : 'flex-start', marginBottom: 10 }}>
                {!isMine && (
                  <View style={{ marginRight: 8 }}>
                    <Avatar name={title} size={28} />
                  </View>
                )}
                <View
                  style={{
                    maxWidth: '78%',
                    paddingHorizontal: 14,
                    paddingTop: 10,
                    paddingBottom: 7,
                    borderRadius: 20,
                    borderBottomRightRadius: isMine ? 6 : 20,
                    borderBottomLeftRadius: isMine ? 20 : 6,
                    backgroundColor: isMine ? colors.primary : colors.bubbleOther,
                  }}
                >
                  <Text style={{ fontSize: 15.5, lineHeight: 21, color: isMine ? '#fff' : colors.navy }}>{m.content}</Text>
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
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: colors.muted, marginTop: 64 }}>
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
          paddingBottom: Math.max(insets.bottom, 10),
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
            paddingTop: 10,
            paddingBottom: 10,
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
          style={[
            {
              width: 46,
              height: 46,
              borderRadius: 23,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: canSend ? colors.primary : colors.disabled,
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
