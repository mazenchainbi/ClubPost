import { useCallback, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSupabase } from '../../lib/supabase';
import { useApp } from '../../lib/app-context';
import { useStartChat } from '../../lib/use-start-chat';
import { useFollowerCounts } from '../../lib/use-follower-counts';
import ClubListItem, { type ClubSummary } from '../../components/ClubListItem';
import Screen from '../../components/ui/Screen';
import ScreenHeader from '../../components/ui/ScreenHeader';
import IconButton from '../../components/ui/IconButton';
import EmptyState from '../../components/ui/EmptyState';
import Banner from '../../components/ui/Banner';
import FadeIn from '../../components/ui/FadeIn';
import { ClubRowSkeleton } from '../../components/ui/Skeleton';

// Clubs I follow (plus my own club, if I represent one).
export default function MyClubsScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const startChat = useStartChat();
  const { followedIds, toggleFollow, myClub } = useApp();

  const [clubs, setClubs] = useState<ClubSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ids = [...followedIds];
  if (myClub?.status === 'approved' && !ids.includes(myClub.id)) ids.push(myClub.id);
  const idsKey = ids.join(',');

  const load = useCallback(async () => {
    if (ids.length === 0) {
      setClubs([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('clubs')
      .select('id, name, description, avatar_url')
      .in('id', ids)
      .order('name');
    if (error) setErrorMsg(error.message);
    else {
      setErrorMsg(null);
      setClubs((data ?? []) as ClubSummary[]);
    }
    setLoading(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, supabase]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const followerCounts = useFollowerCounts(clubs.map((c) => c.id));

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <IconButton
          icon="arrow-left"
          label="Go back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          style={{ marginRight: 12, marginTop: 2 }}
        />
        <View style={{ flex: 1 }}>
          <ScreenHeader title="My Clubs" subtitle="Clubs you follow" />
        </View>
      </View>

      {errorMsg && <Banner>{errorMsg}</Banner>}

      {loading ? (
        <View style={{ paddingTop: 4 }}>
          <ClubRowSkeleton />
          <ClubRowSkeleton />
          <ClubRowSkeleton />
        </View>
      ) : (
        <FlatList
          data={clubs}
          keyExtractor={(item) => item.id.toString()}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 4, paddingBottom: 32 }}
          renderItem={({ item, index }) => (
            <FadeIn delay={index < 8 ? index * 45 : 0} offset={index < 8 ? 10 : 0}>
            <ClubListItem
              club={item}
              isFollowing={followedIds.includes(item.id)}
              isOwn={myClub?.id === item.id}
              followers={followerCounts ? followerCounts[item.id] ?? 0 : null}
              onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(item.id) } })}
              onToggleFollow={() => toggleFollow(item.id)}
              onMessage={myClub?.id === item.id ? undefined : () => startChat(item.id, item.name)}
            />
            </FadeIn>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="users"
              title="No clubs yet"
              message="Follow clubs to see them here."
              actionLabel="Discover clubs"
              onAction={() => router.navigate('/clubs')}
            />
          }
        />
      )}
    </Screen>
  );
}
