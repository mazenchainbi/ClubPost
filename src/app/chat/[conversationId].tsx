import { useCallback, useEffect, useState } from 'react';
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
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';

type MessageRow = {
  id: number;
  conversation_id: number;
  sender_id: string;
  sender_type: 'student' | 'club';
  content: string;
  created_at: string;
};

export default function ChatScreen() {
  const router = useRouter();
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

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-[#FAF7F2] pt-14"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-5 pb-4 border-b border-[#E8E1D9]">
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Text className="text-[#C56A53] text-base font-semibold">← Back</Text>
        </Pressable>
        <Text className="text-lg font-bold text-[#3D3D3D] flex-1 text-center mx-3" numberOfLines={1}>
          {title}
        </Text>
        <View className="w-12" />
      </View>

      {errorMsg && (
        <View className="bg-red-50 border border-red-200 rounded-2xl p-3 mx-5 mt-3">
          <Text className="text-red-600 text-xs">{errorMsg}</Text>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#C56A53" className="mt-10" />
      ) : (
        <FlatList
          data={messages}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={{ padding: 20, paddingBottom: 24 }}
          renderItem={({ item }) => {
            const isMine = item.sender_id === userId;
            return (
              <View
                className={`max-w-[80%] rounded-3xl px-4 py-3 mb-3 ${
                  isMine
                    ? 'self-end bg-[#C56A53]'
                    : 'self-start bg-white border border-[#E8E1D9]'
                }`}
              >
                <Text className={`text-base leading-5 ${isMine ? 'text-white' : 'text-[#3D3D3D]'}`}>
                  {item.content}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text className="text-center text-[#8A8A8A] mt-16">
              Say hello to {title} to start the conversation.
            </Text>
          }
        />
      )}

      {/* Composer */}
      <View className="flex-row items-center px-4 py-3 bg-white border-t border-[#E8E1D9]">
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Write a message…"
          placeholderTextColor="#8A8A8A"
          multiline
          maxLength={2000}
          className="flex-1 bg-[#FAF7F2] border border-[#E8E1D9] rounded-2xl px-4 py-2.5 text-base text-[#3D3D3D] max-h-28 mr-3"
        />
        <Pressable
          onPress={sendMessage}
          disabled={!text.trim() || sending}
          className={`px-4 py-3 rounded-full ${
            text.trim() && !sending ? 'bg-[#C56A53]' : 'bg-[#E3C4BB]'
          }`}
        >
          <Text className="text-white font-bold">Send</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}