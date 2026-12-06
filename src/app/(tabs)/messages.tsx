import { useCallback, useEffect, useState } from 'react';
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
import { colors, shadows } from '../../../lib/theme';

type ConversationRow = {
  id: number;
  club_id: number;
  student_id: string;
  student_name: string;
  last_message_text: string | null;
  last_message_at: string;
  club: { id: number; name: string; avatar_url: string | null; owner_id: string } | null;
};

export default function MessagesScreen() {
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

  const loadConversations = useCallback(async () => {
    if (!userId) {
      setConversations([]);
      setLoading(false);
      return;
    }

    const filter = ownedApprovedClubId
      ? `student_id.eq.${userId},club_id.eq.${ownedApprovedClubId}`
      : `student_id.eq.${userId}`;

    const { data, error } = await supabase
      .from('conversations')
      .select('id, club_id, student_id, student_name, last_message_text, last_message_at, clubs(id, name, avatar_url, owner_id)')
      .or(filter)
      .order('last_message_at', { ascending: false })
      .limit(50);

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
    setLoading(false);
  }, [supabase, userId, ownedApprovedClubId]);

  useFocusEffect(
    useCallback(() => {
      loadConversations();
    }, [loadConversations])
  );

  // Live inbox updates via Supabase Realtime
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`inbox-${userId}-${ownedApprovedClubId ?? 'student'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => {
          loadConversations();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, userId, ownedApprovedClubId, loadConversations]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadConversations();
    setRefreshing(false);
  };

  return (
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 20 }}>
        <ScreenHeader
          title="Messages"
          subtitle={ownedApprovedClubId ? 'Chats with students and clubs' : 'Your conversations with clubs'}
        />
        {errorMsg && <Banner>{errorMsg}</Banner>}
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id.toString()}
          refreshing={refreshing}
          onRefresh={onRefresh}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 100 }}
          renderItem={({ item }) => {
            const viewingAsClubOwner =
              !!userId && item.club?.owner_id === userId && item.student_id !== userId;
            const title = viewingAsClubOwner ? item.student_name : (item.club?.name ?? 'Club');
            const avatarUrl = viewingAsClubOwner ? null : (item.club?.avatar_url ?? null);

            return (
              <Card
                padding={14}
                style={{ marginBottom: 12 }}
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
                  <Avatar url={avatarUrl} name={title} size={52} />
                  <View style={{ flex: 1, marginLeft: 12, marginRight: 8 }}>
                    <Text style={{ fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>
                      {title}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 14, marginTop: 2 }} numberOfLines={1}>
                      {item.last_message_text ?? 'Start the conversation…'}
                    </Text>
                  </View>
                  <Text style={{ color: colors.mutedLight, fontSize: 12 }}>{timeAgo(item.last_message_at, true)}</Text>
                </View>
              </Card>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="message"
              title="No messages yet"
              message='Open a club and tap "Message" to start a chat.'
            />
          }
        />
      )}

      {/* Start a new conversation: pick a club in Discover */}
      {!ownedApprovedClubId && (
        <View style={[{ position: 'absolute', right: 20, bottom: 20, borderRadius: 28 }, shadows.floating]}>
          <IconButton icon="edit" label="Start a new conversation" size={56} variant="primary" onPress={() => router.push('/clubs')} />
        </View>
      )}
    </Screen>
  );
}
