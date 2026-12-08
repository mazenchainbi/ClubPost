import { useCallback, useState } from 'react';
import { FlatList, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { usePosts } from '../../../lib/use-posts';
import { images } from '../../../lib/images';
import { colors, shadows, type as t } from '../../../lib/theme';
import Avatar from '../../../components/Avatar';
import PostCard from '../../../components/PostCard';
import Screen from '../../../components/ui/Screen';
import Banner from '../../../components/ui/Banner';
import CoverImage from '../../../components/ui/CoverImage';
import EmptyState from '../../../components/ui/EmptyState';
import FadeIn from '../../../components/ui/FadeIn';
import GradientBox from '../../../components/ui/GradientBox';
import Icon from '../../../components/ui/Icon';
import PressableScale from '../../../components/ui/PressableScale';
import { PostSkeleton } from '../../../components/ui/Skeleton';
import { SectionHeader } from '../../../components/ui/ScreenHeader';

// Your Clubs tiles: the tile is only 8dp wider than the logo (4dp each side) so nothing is visibly indented
const CLUB_LOGO = 64;
const CLUB_SLACK = 4;
const CLUB_TILE_W = CLUB_LOGO + CLUB_SLACK * 2;

type ClubChip = { id: number; name: string; avatar_url: string | null };

function PromoBanner({ onBrowse }: { onBrowse: () => void }) {
  return (
    <PressableScale
      onPress={onBrowse}
      accessibilityRole="button"
      accessibilityLabel="Browse clubs"
      accessibilityHint="Opens the clubs directory"
      scaleTo={0.985}
      style={{ width: '100%', borderRadius: 22, overflow: 'hidden' }}
      contentStyle={{ width: '100%', borderRadius: 22 }}
    >
      <CoverImage source={images.backgrounds.hero} height={150} radius={22}>
        {images.backgrounds.hero ? (
          <GradientBox
            stops={[
              { offset: 0, color: colors.navy, opacity: 0.1 },
              { offset: 1, color: colors.navy, opacity: 0.78 },
            ]}
          />
        ) : null}
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-start', padding: 16 }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25, marginBottom: 10 }}>
            Explore. Join. Be Part{'\n'}of Our Community.
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#FFFFFF',
              borderRadius: 999,
              paddingVertical: 8,
              paddingHorizontal: 14,
            }}
          >
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '800' }}>Browse Clubs</Text>
            <Icon name="arrow-right" size={16} color={colors.primary} />
          </View>
        </View>
      </CoverImage>
    </PressableScale>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const { followedIds, myClub } = useApp();

  // Feed = clubs I follow (+ my own club once approved)
  const ids = [...followedIds];
  if (myClub?.status === 'approved' && !ids.includes(myClub.id)) ids.push(myClub.id);

  const { posts, loading, refreshing, errorMsg, likingIds, currentUserId, refresh, toggleLike } = usePosts(ids);

  // Followed clubs strip
  const [clubs, setClubs] = useState<ClubChip[]>([]);
  const followedKey = followedIds.join(',');
  const loadClubs = useCallback(async () => {
    if (followedIds.length === 0) {
      setClubs([]);
      return;
    }
    const { data } = await supabase.from('clubs').select('id, name, avatar_url').in('id', followedIds);
    setClubs((data ?? []) as ClubChip[]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followedKey, supabase]);

  // Runs on mount and whenever the tab regains focus (one fetch, not two)
  useFocusEffect(
    useCallback(() => {
      loadClubs();
    }, [loadClubs])
  );

  const canPost = myClub?.status === 'approved';
  const firstName = user?.firstName || user?.username || null;

  const openClub = (id: number) => router.push({ pathname: '/club/[id]', params: { id: String(id) } });
  const browseClubs = () => router.navigate('/clubs');

  const header = (
    <FadeIn style={{ paddingBottom: 4 }}>
      <View style={{ marginBottom: 18 }}>
        <Text style={t.title} numberOfLines={1}>
          {firstName ? `Hello, ${firstName} 👋` : 'Hello 👋'}
        </Text>
        <Text style={[t.subtitle, { marginTop: 2 }]}>Discover what's happening</Text>
      </View>

      {myClub?.status === 'pending' && (
        <Banner kind="notice">{`${myClub.name} is under review. You'll be able to post once it's approved.`}</Banner>
      )}
      {errorMsg && <Banner>{errorMsg}</Banner>}

      <PromoBanner onBrowse={browseClubs} />

      {clubs.length > 0 && (
        <View style={{ marginTop: 26 }}>
          <SectionHeader title="Your Clubs" actionLabel="See all" onAction={() => router.push('/my-clubs')} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            // Pull the first tile left by its side slack so the logo starts exactly at the screen margin
            contentContainerStyle={{ paddingTop: 2, paddingBottom: 8, paddingRight: 4, marginLeft: -CLUB_SLACK }}
          >
            {clubs.map((c) => (
              <PressableScale
                key={c.id}
                onPress={() => openClub(c.id)}
                accessibilityRole="button"
                accessibilityLabel={c.name}
                style={{ width: CLUB_TILE_W, marginRight: 8 }}
                contentStyle={{
                  width: CLUB_TILE_W,
                  alignItems: 'center',
                  paddingVertical: 8,
                  paddingHorizontal: 0,
                  borderRadius: 16,
                  backgroundColor: 'transparent',
                }}
              >
                {/* One column: logo and name are both centered on the exact same vertical axis */}
                <View style={{ width: CLUB_TILE_W, alignItems: 'center', justifyContent: 'flex-start' }}>
                  <View style={{ width: CLUB_LOGO, height: CLUB_LOGO }}>
                    <Avatar url={c.avatar_url} name={c.name} size={CLUB_LOGO} shape="rounded" />
                  </View>
                  <Text
                    numberOfLines={2}
                    style={{
                      alignSelf: 'stretch',
                      marginTop: 8,
                      paddingHorizontal: 0,
                      fontSize: 13,
                      lineHeight: 17,
                      fontWeight: '600',
                      color: colors.navy,
                      textAlign: 'center',
                      textAlignVertical: 'center',
                      includeFontPadding: false,
                    }}
                  >
                    {c.name}
                  </Text>
                </View>
              </PressableScale>
            ))}
          </ScrollView>
        </View>
      )}

      <View style={{ marginTop: 14 }}>
        <SectionHeader title="Latest Posts" />
      </View>
    </FadeIn>
  );

  return (
    <Screen padded={false}>
      <FlatList
        data={posts}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={refresh}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: canPost ? 110 : 28 }}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => (
          <PostCard
            item={item}
            index={index}
            currentUserId={currentUserId}
            isLiking={likingIds.includes(item.id)}
            onToggleLike={toggleLike}
            onClubPress={openClub}
          />
        )}
        ListEmptyComponent={
          loading ? (
            <View>
              <PostSkeleton />
              <PostSkeleton />
            </View>
          ) : ids.length === 0 ? (
            <EmptyState
              icon="users"
              title="Nothing here yet"
              message="Follow some clubs to see their posts here."
              actionLabel="Discover clubs"
              onAction={browseClubs}
            />
          ) : (
            <EmptyState icon="message" message="No posts yet from the clubs you follow." />
          )
        }
      />

      {canPost && (
        <FadeIn delay={200} style={{ position: 'absolute', bottom: 20, right: 20 }}>
          <PressableScale
            onPress={() => router.push('/create-post')}
            accessibilityRole="button"
            accessibilityLabel="Create a new post"
            scaleTo={0.94}
            style={[{ backgroundColor: colors.primary, borderRadius: 999 }, shadows.floating]}
            contentStyle={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 20,
              paddingVertical: 14,
              borderRadius: 999,
              backgroundColor: pressed ? colors.primaryPressed : 'transparent',
            })}
          >
            <Icon name="plus" size={18} color="#fff" strokeWidth={2.6} />
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15, marginLeft: 8 }}>New post</Text>
          </PressableScale>
        </FadeIn>
      )}
    </Screen>
  );
}