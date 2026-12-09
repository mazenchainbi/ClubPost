import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useKeyboard } from '../../../lib/use-keyboard';
import Icon from '../../../components/ui/Icon';

type GroupRoom = {
  id: string;
  group_type: 'project' | 'event';
  title: string;
  project_id: string | null;
  event_id: string | null;
};

type GroupMessage = {
  id: string;
  group_id: string;
  sender_id: string;
  sender_name: string;
  sender_avatar_url: string | null;
  content: string;
  created_at: string;
};

function formatMessageTime(value: string, language: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' });
}

export default function ActivityGroupChatScreen() {
  const { colors } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboard();
  const supabase = useSupabase();
  const { user } = useUser();
  const { groupId } = useLocalSearchParams<{ groupId: string }>();

  const [room, setRoom] = useState<GroupRoom | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [memberCount, setMemberCount] = useState(0);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const messagesListRef = useRef<FlatList<GroupMessage>>(null);
  const stickToBottomRef = useRef(true);
  const composerBottom = keyboard.open ? 8 : Math.max(insets.bottom, 10);

  useEffect(() => {
    if (!keyboard.open) return;
    const timeout = setTimeout(() => messagesListRef.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(timeout);
  }, [keyboard.open]);

  const loadChat = useCallback(async () => {
    if (!groupId) throw new Error(tr('groupChat.notFound'));

    const [roomResult, messageResult, memberResult] = await Promise.all([
      supabase
        .from('activity_group_chats')
        .select('id, group_type, title, project_id, event_id')
        .eq('id', groupId)
        .maybeSingle(),
      supabase
        .from('activity_group_chat_messages')
        .select('id, group_id, sender_id, sender_name, sender_avatar_url, content, created_at')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('activity_group_chat_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('group_id', groupId),
    ]);

    if (roomResult.error) throw roomResult.error;
    if (messageResult.error) throw messageResult.error;
    if (memberResult.error) throw memberResult.error;
    if (!roomResult.data) throw new Error(tr('groupChat.notMember'));

    setRoom(roomResult.data as GroupRoom);
    setMessages(((messageResult.data ?? []) as GroupMessage[]).reverse());
    setMemberCount(memberResult.count ?? 0);
    setErrorMessage(null);
  }, [groupId, supabase, tr]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      void loadChat()
        .catch((error: unknown) => {
          if (active) {
            setErrorMessage(error instanceof Error ? error.message : tr('groupChat.loadFailed'));
            setRoom(null);
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      if (!groupId) return () => { active = false; };

      const channel = supabase
        .channel(`activity-group-chat-${groupId}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'activity_group_chat_messages',
            filter: `group_id=eq.${groupId}`,
          },
          (payload) => {
            const incoming = payload.new as GroupMessage;
            if (!incoming?.id) return;
            setMessages((current) => {
              if (current.some((message) => message.id === incoming.id)) return current;
              return [...current, incoming].slice(-100);
            });
          },
        )
        .subscribe();

      return () => {
        active = false;
        void supabase.removeChannel(channel);
      };
    }, [groupId, loadChat, supabase, tr]),
  );

  const sendMessage = useCallback(async () => {
    const content = draft.trim();
    if (!content || !groupId || !user?.id || sending) return;
    if (content.length > 2000) {
      setErrorMessage(tr('groupChat.messageTooLong'));
      return;
    }

    const senderName =
      user.fullName?.trim() ||
      [user.firstName, user.lastName].filter(Boolean).join(' ').trim() ||
      user.username ||
      tr('common.student');

    setSending(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase
        .from('activity_group_chat_messages')
        .insert({
          group_id: groupId,
          sender_id: user.id,
          sender_name: senderName.slice(0, 120),
          sender_avatar_url: user.imageUrl || null,
          content,
        })
        .select('id, group_id, sender_id, sender_name, sender_avatar_url, content, created_at')
        .single();

      if (error) throw error;
      const sent = data as GroupMessage;
      stickToBottomRef.current = true;
      setMessages((current) => {
        if (current.some((message) => message.id === sent.id)) return current;
        return [...current, sent].slice(-100);
      });
      setDraft('');
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('groupChat.sendFailed'));
    } finally {
      setSending(false);
    }
  }, [draft, groupId, sending, supabase, tr, user]);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/activities');
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior="padding"
    >
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 18,
          paddingBottom: 12,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable
          onPress={close}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={tr('common.back')}
          style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}
        >
          <Icon name="arrow-left" size={21} color={colors.primary} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }} numberOfLines={1}>
            {room?.title ?? tr('groupChat.title')}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>
            {room?.group_type === 'event' ? tr('groupChat.eventLabel') : tr('groupChat.projectLabel')}
            {room ? ` · ${tr('groupChat.members', { count: memberCount })}` : ''}
          </Text>
        </View>
        <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="users" size={18} color={colors.primary} />
        </View>
      </View>

      {errorMessage && !room ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
          <Icon name="help" size={34} color={colors.danger} />
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16, marginTop: 12, textAlign: 'center' }}>
            {errorMessage === tr('groupChat.notMember') ? tr('groupChat.notMember') : tr('groupChat.loadFailed')}
          </Text>
          <Pressable onPress={close} style={{ marginTop: 18, minHeight: 42, paddingHorizontal: 18, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{tr('common.back')}</Text>
          </Pressable>
        </View>
      ) : loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <>
          <FlatList
            ref={messagesListRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14, flexGrow: 1, justifyContent: messages.length ? 'flex-end' : 'center' }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            scrollEventThrottle={100}
            onScroll={({ nativeEvent }) => {
              const distanceFromBottom = nativeEvent.contentSize.height
                - nativeEvent.layoutMeasurement.height
                - nativeEvent.contentOffset.y;
              stickToBottomRef.current = distanceFromBottom < 100;
            }}
            onContentSizeChange={() => {
              if (stickToBottomRef.current) messagesListRef.current?.scrollToEnd({ animated: true });
            }}
            renderItem={({ item }) => {
              const own = item.sender_id === user?.id;
              return (
                <View style={{ alignSelf: own ? 'flex-end' : 'flex-start', maxWidth: '88%', marginBottom: 12 }}>
                  {!own ? (
                    <Text style={{ color: colors.muted, fontSize: 11, fontWeight: '700', marginLeft: 5, marginBottom: 4 }}>
                      {item.sender_name}
                    </Text>
                  ) : null}
                  <View
                    style={{
                      backgroundColor: own ? colors.primary : colors.surface,
                      borderWidth: own ? 0 : 1,
                      borderColor: colors.border,
                      borderRadius: 17,
                      borderBottomRightRadius: own ? 5 : 17,
                      borderBottomLeftRadius: own ? 17 : 5,
                      paddingHorizontal: 13,
                      paddingVertical: 9,
                    }}
                  >
                    <Text style={{ color: own ? colors.onPrimary : colors.text, fontSize: 14, lineHeight: 20 }}>{item.content}</Text>
                    <Text style={{ color: own ? `${colors.onPrimary}BB` : colors.mutedLight, fontSize: 10, textAlign: 'right', marginTop: 5 }}>
                      {formatMessageTime(item.created_at, language)}
                    </Text>
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', padding: 24 }}>
                <View style={{ width: 58, height: 58, borderRadius: 20, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
                  <Icon name="message" size={25} color={colors.primary} />
                </View>
                <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>{tr('groupChat.emptyTitle')}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 6, lineHeight: 18 }}>{tr('groupChat.emptyHint')}</Text>
              </View>
            }
          />

          {errorMessage ? (
            <Text style={{ color: colors.danger, fontSize: 12, paddingHorizontal: 16, paddingBottom: 7 }}>{errorMessage}</Text>
          ) : null}

          <View style={{ paddingHorizontal: 14, paddingTop: 9, paddingBottom: composerBottom, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', alignItems: 'flex-end', gap: 9 }}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={tr('groupChat.placeholder')}
              placeholderTextColor={colors.mutedLight}
              multiline
              maxLength={2000}
              editable={!sending && !!room}
              textAlignVertical="center"
              style={{ flex: 1, minWidth: 0, maxWidth: '100%', minHeight: 43, maxHeight: 112, borderRadius: 16, paddingHorizontal: 14, paddingTop: 11, paddingBottom: 10, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, color: colors.text, fontSize: 14 }}
              onSubmitEditing={() => void sendMessage()}
              blurOnSubmit={false}
            />
            <Pressable
              onPress={() => void sendMessage()}
              disabled={sending || !draft.trim() || !room}
              accessibilityRole="button"
              accessibilityLabel={tr('groupChat.send')}
              style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', opacity: sending || !draft.trim() || !room ? 0.5 : 1 }}
            >
              {sending ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="send" size={18} color={colors.onPrimary} />}
            </Pressable>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
