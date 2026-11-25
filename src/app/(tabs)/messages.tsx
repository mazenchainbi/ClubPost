import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import Avatar from '../../../components/Avatar';

type ConversationRow = {
  id: number;
  club_id: number;
  student_id: string;
  student_name: string;
  last_message_text: string | null;
  last_message_at: string;
  club: { id: number; name: string; avatar_url: string | null; owner_id: string } | null;
};

function formatTime(iso: string) {
  const date = new Date(iso);
  const diffSec = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return date.toLocaleDateString();
}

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
    <View className="flex-1 bg-[#FAF7F2] pt-16 px-5">
      <Text className="text-3xl font-bold text-[#3D3D3D]">Messages</Text>
      <Text className="text-[#8A8A8A] text-base mt-1 mb-5">
        {ownedApprovedClubId ? 'Chats with students and clubs' : 'Your conversations with clubs'}
      </Text>

      {errorMsg && (
        <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
          <Text className="text-red-600 text-sm">{errorMsg}</Text>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#C56A53" className="mt-10" />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id.toString()}
          refreshing={refreshing}
          onRefresh={onRefresh}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 100 }}
          renderItem={({ item }) => {
            const viewingAsClubOwner =
              !!userId && item.club?.owner_id === userId && item.student_id !== userId;
            const title = viewingAsClubOwner ? item.student_name : (item.club?.name ?? 'Club');
            const avatarUrl = viewingAsClubOwner ? null : (item.club?.avatar_url ?? null);

            return (
              <Pressable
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
                className="flex-row items-center bg-white rounded-3xl p-4 mb-3 border border-[#F0EBE5] active:bg-[#F3EEE8]"
              >
                <View className="mr-3">
                  <Avatar url={avatarUrl} name={title} size={48} />
                </View>
                <View className="flex-1 mr-2">
                  <Text className="font-bold text-base text-[#3D3D3D]" numberOfLines={1}>
                    {title}
                  </Text>
                  <Text className="text-[#8A8A8A] text-sm mt-0.5" numberOfLines={1}>
                    {item.last_message_text ?? 'Start the conversation…'}
                  </Text>
                </View>
                <Text className="text-[#8A8A8A] text-xs">{formatTime(item.last_message_at)}</Text>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View className="items-center mt-20">
              <Text className="text-5xl mb-3">💬</Text>
              <Text className="text-[#8A8A8A] text-base text-center">
                No messages yet. Tap "Message" on any club to start a chat.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}