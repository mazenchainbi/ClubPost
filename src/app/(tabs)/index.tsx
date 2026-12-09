import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { usePosts, type Post } from '../../../lib/use-posts';
import { useDiscussions, type Discussion } from '../../../lib/use-discussions';
import { images } from '../../../lib/images';

import Avatar from '../../../components/Avatar';
import PostCard from '../../../components/PostCard';
import DiscussionCard from '../../../components/DiscussionCard';
import Screen from '../../../components/ui/Screen';
import Banner from '../../../components/ui/Banner';
import CoverImage from '../../../components/ui/CoverImage';
import EmptyState from '../../../components/ui/EmptyState';
import GradientBox from '../../../components/ui/GradientBox';
import Icon from '../../../components/ui/Icon';
import PressableScale from '../../../components/ui/PressableScale';
import { SectionHeader } from '../../../components/ui/ScreenHeader';
import UnderlineTabs from '../../../components/ui/UnderlineTabs';

// Your Clubs tiles: the tile is only 8dp wider than the logo (4dp each side) so nothing is visibly indented
const CLUB_LOGO = 64;
const CLUB_SLACK = 4;
const CLUB_TILE_W = CLUB_LOGO + CLUB_SLACK * 2;

type ClubChip = { id: number; name: string; avatar_url: string | null };

function PromoBanner({ onBrowse }: { onBrowse: () => void }) {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  return (
    <PressableScale
      onPress={onBrowse}
      accessibilityRole="button"
      accessibilityLabel={tr('home.browseClubs')}
      accessibilityHint="Opens the clubs directory"
      scaleTo={0.985}
      style={{ width: '100%', borderRadius: 22, overflow: 'hidden' }}
      contentStyle={{ width: '100%', borderRadius: 22 }}
    >
      <CoverImage source={images.backgrounds.hero} height={150} radius={22}>
        {images.backgrounds.hero ? (
          <GradientBox
            stops={[
              { offset: 0, color: colors.heroBg, opacity: 0.1 },
              { offset: 1, color: colors.heroBg, opacity: 0.78 },
            ]}
          />
        ) : null}
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'flex-start', padding: 16 }}>
          <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25, marginBottom: 10 }}>
            {tr('home.promoFirst')}{'\n'}{tr('home.promoSecond')}
          </Text>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderRadius: 999,
              paddingVertical: 8,
              paddingHorizontal: 14,
            }}
          >
            <Text style={{ color: colors.primary, fontSize: 14, fontWeight: '800' }}>{tr('home.browseClubs')}</Text>
            <Icon name="arrow-right" size={16} color={colors.primary} />
          </View>
        </View>
      </CoverImage>
    </PressableScale>
  );
}

export default function HomeScreen() {
  const { resolvedMode, colors, shadows, type: t } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const { followedIds, myClub } = useApp();
  const [activeFeed, setActiveFeed] = useState<'posts' | 'discussions'>('posts');

  // Feed = clubs I follow (+ my own club once approved)
  const ids = [...followedIds];
  if (myClub?.status === 'approved' && !ids.includes(myClub.id)) ids.push(myClub.id);

  const { posts, loading, refreshing, errorMsg, likingIds, currentUserId, refresh, toggleLike, deletePost } = usePosts(ids);
  const {
    discussions,
    loading: discussionsLoading,
    refreshing: discussionsRefreshing,
    errorMsg: discussionsError,
    votingIds,
    currentUserId: discussionUserId,
    refresh: refreshDiscussions,
    toggleVote,
  } = useDiscussions(activeFeed === 'discussions');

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
    <View style={{ paddingBottom: 4 }}>
      <View style={{ marginBottom: 18 }}>
        <Text style={t.title} numberOfLines={1}>
          {firstName ? tr('home.greeting', { name: firstName }) : tr('home.greetingFallback')}
        </Text>
        <Text style={[t.subtitle, { marginTop: 2 }]}>{tr('home.discover')}</Text>
      </View>

      {myClub?.status === 'pending' && (
        <Banner kind="notice">{tr('home.pendingReview')}</Banner>
      )}
      {(activeFeed === 'posts' ? errorMsg : discussionsError) ? (
        <Banner children={(activeFeed === 'posts' ? errorMsg : discussionsError) ?? ''} />
      ) : null}

      <PromoBanner onBrowse={browseClubs} />

      {clubs.length > 0 && (
        <View style={{ marginTop: 26 }}>
          <SectionHeader title={tr('home.yourClubs')} actionLabel={tr('common.seeAll')} onAction={() => router.push('/my-clubs')} />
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
                    ellipsizeMode="tail"
                    style={{
                      // Keep the label within the logo width. The first tile is pulled
                      // slightly left to align its image with the screen margin, so a
                      // full-width label would otherwise be clipped by the ScrollView.
                      width: CLUB_LOGO,
                      maxWidth: CLUB_LOGO,
                      alignSelf: 'center',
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

      <View style={{ marginTop: 14, marginBottom: 8 }}>
        <UnderlineTabs
          tabs={[
            { key: 'posts', label: tr('home.posts') },
            { key: 'discussions', label: tr('home.discussions') },
          ]}
          value={activeFeed}
          onChange={setActiveFeed}
        />
      </View>
    </View>
  );

  return (
    <Screen padded={false}>
      <FlatList<Post | Discussion>
        data={activeFeed === 'posts' ? posts : discussions}
        // FlatList is a PureComponent; include the palette so visible cells and
        // the header refresh immediately when Light/Dark/System changes.
        extraData={`${activeFeed}:${resolvedMode}:${language}`}
        keyExtractor={(item) => item.id.toString()}
        showsVerticalScrollIndicator={false}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={7}
        refreshing={activeFeed === 'posts' ? refreshing : discussionsRefreshing}
        onRefresh={activeFeed === 'posts' ? refresh : refreshDiscussions}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: activeFeed === 'discussions' || canPost ? 110 : 28 }}
        ListHeaderComponent={header}
        renderItem={({ item }) =>
          activeFeed === 'posts' ? (
            <PostCard
              item={item as Post}
              currentUserId={currentUserId}
              isLiking={likingIds.includes(item.id)}
              onToggleLike={toggleLike}
              onClubPress={openClub}
              onEditPost={(id) => router.push({ pathname: '/create-post', params: { id: String(id) } })}
              onDeletePost={deletePost}
            />
          ) : (
            <DiscussionCard
              item={item as Discussion}
              currentUserId={discussionUserId}
              isVoting={votingIds.includes(item.id)}
              onVote={toggleVote}
              onPress={(id) => router.push({ pathname: '/discussion/[id]', params: { id: String(id) } })}
            />
          )
        }
        ListEmptyComponent={
          (activeFeed === 'posts' ? loading : discussionsLoading) ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 36 }} />
          ) : activeFeed === 'posts' ? (
            ids.length === 0 ? (
              <EmptyState
                icon="users"
                title={tr('home.nothingHere')}
                message={tr('home.followSomeClubs')}
                actionLabel={tr('home.discoverClubs')}
                onAction={browseClubs}
              />
            ) : (
              <EmptyState icon="message" message={tr('home.noFollowedPosts')} />
            )
          ) : (
            <EmptyState
              icon="message"
              title={tr('home.startConversation')}
              message={tr('home.firstDiscussion')}
            />
          )
        }
      />

      {(activeFeed === 'discussions' || canPost) && (
        <View style={{ position: 'absolute', bottom: 20, right: 20 }}>
          <PressableScale
            onPress={() => router.push(activeFeed === 'posts' ? '/create-post' : '/create-discussion')}
            accessibilityRole="button"
            accessibilityLabel={activeFeed === 'posts' ? tr('home.createPost') : tr('home.startDiscussion')}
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
            <Icon name="plus" size={18} color={colors.onPrimary} strokeWidth={2.6} />
            <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 15, marginLeft: 8 }}>
              {activeFeed === 'posts' ? tr('home.newPost') : tr('home.newDiscussion')}
            </Text>
          </PressableScale>
        </View>
      )}
    </Screen>
  );
}