import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import Avatar from '../../../components/Avatar';
import Card from '../../../components/ui/Card';
import Screen from '../../../components/ui/Screen';
import ScreenHeader from '../../../components/ui/ScreenHeader';
import Banner from '../../../components/ui/Banner';
import EmptyState from '../../../components/ui/EmptyState';
import IconButton from '../../../components/ui/IconButton';
import { timeAgo } from '../../../lib/time';


type ConversationRow = {
  id: number;
  club_id: number;
  student_id: string;
  student_name: string;
  last_message_text: string | null;
  last_message_at: string;
  club: { id: number; name: string; avatar_url: string | null; owner_id: string } | null;
};

const ConversationSeparator = () => <View style={{ height: 14 }} />;

export default function MessagesScreen() {
  const { colors, shadows } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const { myClub } = useApp();

  const [conversations, setConversations] = useState<ConversationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const userId = user?.id;
  const ownedApprovedClubId = myClub?.status === 'approved' ? myClub.id : null;
  const isFocusedRef = useRef(false);
  const requestIdRef = useRef(0);

  const loadConversations = useCallback(async () => {
    if (!isFocusedRef.current) return;

    const requestId = ++requestIdRef.current;
    if (!userId) {
      setConversations([]);
      setLoading(false);
      return;
    }

    const filter = ownedApprovedClubId
      ? `student_id.eq.${userId},club_id.eq.${ownedApprovedClubId}`
      : `student_id.eq.${userId}`;

    try {
      const { data, error } = await supabase
        .from('conversations')
        .select('id, club_id, student_id, student_name, last_message_text, last_message_at, clubs(id, name, avatar_url, owner_id)')
        .or(filter)
        .order('last_message_at', { ascending: false })
        .limit(50);

      // Ignore results from an older request or a screen that is no longer visible.
      if (!isFocusedRef.current || requestId !== requestIdRef.current) return;

      if (error) {
        setErrorMsg(error.message);
      } else {
        setErrorMsg(null);
        setConversations(
          (data ?? []).map((row: any) => ({
            ...row,
            club: Array.isArray(row.clubs) ? row.clubs[0] ?? null : row.clubs ?? null,
          }))
        );
      }
    } catch (error: unknown) {
      if (!isFocusedRef.current || requestId !== requestIdRef.current) return;
      setErrorMsg(error instanceof Error ? error.message : 'Could not load conversations.');
    } finally {
      if (isFocusedRef.current && requestId === requestIdRef.current) setLoading(false);
    }
  }, [supabase, userId, ownedApprovedClubId]);

  // Fetch only while the inbox is visible. Realtime subscriptions are scoped to this
  // user's conversations instead of listening to every conversation in the database.
  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      void loadConversations();

      let channel = supabase.channel(`inbox-${userId ?? 'signed-out'}-${ownedApprovedClubId ?? 'student'}`);
      const reloadInbox = () => void loadConversations();

      if (userId) {
        channel = channel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'conversations',
            filter: `student_id=eq.${userId}`,
          },
          reloadInbox
        );

        if (ownedApprovedClubId) {
          channel = channel.on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'conversations',
              filter: `club_id=eq.${ownedApprovedClubId}`,
            },
            reloadInbox
          );
        }

        channel.subscribe();
      }

      return () => {
        isFocusedRef.current = false;
        requestIdRef.current += 1;
        void supabase.removeChannel(channel);
      };
    }, [supabase, userId, ownedApprovedClubId, loadConversations])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadConversations();
    } finally {
      setRefreshing(false);
    }
  }, [loadConversations]);

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 20 }}>
        <ScreenHeader
          title={tr('nav.messages')}
          subtitle={ownedApprovedClubId ? tr('messages.subtitleClub') : tr('messages.subtitleStudent')}
        />
        {errorMsg && <Banner>{errorMsg}</Banner>}
      </View>

      {/* Keep the list mounted while loading. A single spinner avoids flashing a set of
          gray placeholder cards before the real inbox appears. */}
      <FlatList
        data={conversations}
        keyExtractor={(item) => item.id.toString()}
        refreshing={refreshing}
        onRefresh={onRefresh}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 110, flexGrow: 1 }}
        ItemSeparatorComponent={ConversationSeparator}
        renderItem={({ item }) => {
          const viewingAsClubOwner = !!userId && item.club?.owner_id === userId && item.student_id !== userId;
          const title = viewingAsClubOwner ? item.student_name : (item.club?.name ?? tr('messages.clubFallback'));
          const avatarUrl = viewingAsClubOwner ? null : (item.club?.avatar_url ?? null);
          const hasMessage = !!item.last_message_text;

          return (
            <Card
              padding={16}
              onPress={() =>
                router.push({
                  pathname: '/chat/[conversationId]',
                  params: {
                    conversationId: String(item.id),
                    title,
                    clubId: String(item.club_id),
                    clubOwnerId: item.club?.owner_id ?? '',
                    studentId: item.student_id,
                  },
                })
              }
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Avatar url={avatarUrl} name={title} size={52} kind={viewingAsClubOwner ? 'user' : 'club'} />
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={{ color: colors.mutedLight, fontSize: 12, marginLeft: 10 }}>
                      {timeAgo(item.last_message_at, true, language)}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: hasMessage ? colors.muted : colors.mutedLight,
                      fontSize: 14,
                      marginTop: 4,
                      fontStyle: hasMessage ? 'normal' : 'italic',
                    }}
                    numberOfLines={1}
                  >
                    {item.last_message_text ?? tr('messages.startHint')}
                  </Text>
                </View>
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 36 }} />
          ) : (
            <EmptyState
              icon="message"
              title={tr('messages.noMessages')}
              message={
                ownedApprovedClubId
                  ? tr('messages.noMessagesClub')
                  : tr('messages.noMessagesStudent')
              }
              actionLabel={ownedApprovedClubId ? undefined : tr('home.discoverClubs')}
              onAction={ownedApprovedClubId ? undefined : () => router.navigate('/clubs')}
            />
          )
        }
      />

      {!ownedApprovedClubId && (
        <View style={[{ position: 'absolute', right: 20, bottom: 20, borderRadius: 28 }, shadows.floating]}>
          <IconButton icon="edit" label={tr('messages.startConversation')} size={56} variant="primary" onPress={() => router.navigate('/clubs')} />
        </View>
      )}
    </Screen>
  );
}
