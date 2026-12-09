import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSupabase } from '../../lib/supabase';
import { useApp } from '../../lib/app-context';
import { useStartChat } from '../../lib/use-start-chat';
import { useFollowerCounts } from '../../lib/use-follower-counts';
import ClubListItem, { type ClubSummary } from '../../components/ClubListItem';
import Screen from '../../components/ui/Screen';
import Icon from '../../components/ui/Icon';
import EmptyState from '../../components/ui/EmptyState';
import Banner from '../../components/ui/Banner';


// Clubs I follow (plus my own club, if I represent one).
export default function MyClubsScreen() {
  const { colors, type } = useTheme();
  const { t: tr } = useLanguage();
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
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: 16,
        }}
      >
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={tr('common.back')}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 14,
            marginRight: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.tintStrong : colors.tint,
            borderWidth: 1,
            borderColor: colors.border,
            opacity: pressed ? 0.82 : 1,
          })}
        >
          <Icon name="arrow-left" size={21} color={colors.primary} strokeWidth={2.3} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={type.title} numberOfLines={1}>
            {tr('myClubs.title')}
          </Text>
          <Text style={[type.subtitle, { marginTop: 2 }]} numberOfLines={2}>
            {tr('myClubs.subtitle')}
          </Text>
        </View>
      </View>

      {errorMsg && <Banner>{errorMsg}</Banner>}

      <FlatList
        data={clubs}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={7}
        contentContainerStyle={{ paddingTop: 4, paddingBottom: 32, flexGrow: 1 }}
        renderItem={({ item }) => (
          <ClubListItem
            club={item}
            isFollowing={followedIds.includes(item.id)}
            isOwn={myClub?.id === item.id}
            followers={followerCounts ? followerCounts[item.id] ?? 0 : null}
            onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(item.id) } })}
            onToggleFollow={() => toggleFollow(item.id)}
            onMessage={myClub?.id === item.id ? undefined : () => startChat(item.id, item.name)}
            messageAsButton
          />
        )}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
          ) : (
            <EmptyState
              icon="users"
              title={tr('myClubs.emptyTitle')}
              message={tr('myClubs.emptyHint')}
              actionLabel={tr('common.discoverClubs')}
              onAction={() => router.navigate('/clubs')}
            />
          )
        }
      />
    </Screen>
  );
}
