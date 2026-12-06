import { useCallback, useEffect, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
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
import FadeIn from '../../../components/ui/FadeIn';
import IconButton from '../../../components/ui/IconButton';
import { ConversationRowSkeleton } from '../../../components/ui/Skeleton';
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, () => {
        loadConversations();
      })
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
        <View style={{ paddingHorizontal: 20, paddingTop: 4 }}>
          <ConversationRowSkeleton />
          <ConversationRowSkeleton />
          <ConversationRowSkeleton />
          <ConversationRowSkeleton />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id.toString()}
          refreshing={refreshing}
          onRefresh={onRefresh}
          showsVerticalScrollIndicator={false}
          // top padding keeps the first card's shadow from being clipped; the separator gives every card real breathing room
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 110, flexGrow: 1 }}
          ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
          renderItem={({ item, index }) => {
            const viewingAsClubOwner = !!userId && item.club?.owner_id === userId && item.student_id !== userId;
            const title = viewingAsClubOwner ? item.student_name : (item.club?.name ?? 'Club');
            const avatarUrl = viewingAsClubOwner ? null : (item.club?.avatar_url ?? null);
            const hasMessage = !!item.last_message_text;

            return (
              <FadeIn delay={index < 8 ? index * 45 : 0} offset={index < 8 ? 10 : 0}>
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
                          {timeAgo(item.last_message_at, true)}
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
                        {item.last_message_text ?? 'Start the conversation…'}
                      </Text>
                    </View>
                  </View>
                </Card>
              </FadeIn>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="message"
              title="No messages yet"
              message={
                ownedApprovedClubId
                  ? 'When students message your club, their chats will show up here.'
                  : 'Open a club and tap "Message" to start a chat.'
              }
              actionLabel={ownedApprovedClubId ? undefined : 'Find a club'}
              onAction={ownedApprovedClubId ? undefined : () => router.navigate('/clubs')}
            />
          }
        />
      )}

      {/* Start a new conversation: pick a club in Discover */}
      {!ownedApprovedClubId && (
        <View style={[{ position: 'absolute', right: 20, bottom: 20, borderRadius: 28 }, shadows.floating]}>
          <IconButton icon="edit" label="Start a new conversation" size={56} variant="primary" onPress={() => router.navigate('/clubs')} />
        </View>
      )}
    </Screen>
  );
}
