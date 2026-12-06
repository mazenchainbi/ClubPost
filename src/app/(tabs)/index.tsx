import { useCallback, useEffect, useState } from 'react';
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
import Button from '../../../components/ui/Button';
import CoverImage from '../../../components/ui/CoverImage';
import EmptyState from '../../../components/ui/EmptyState';
import FadeIn from '../../../components/ui/FadeIn';
import GradientBox from '../../../components/ui/GradientBox';
import Icon from '../../../components/ui/Icon';
import PressableScale from '../../../components/ui/PressableScale';
import { PostSkeleton } from '../../../components/ui/Skeleton';
import { SectionHeader } from '../../../components/ui/ScreenHeader';

type ClubChip = { id: number; name: string; avatar_url: string | null };

function PromoBanner({ onBrowse }: { onBrowse: () => void }) {
  return (
    <CoverImage source={images.backgrounds.hero} height={150} radius={22}>
      {images.backgrounds.hero ? (
        <GradientBox
          stops={[
            { offset: 0, color: colors.navy, opacity: 0.1 },
            { offset: 1, color: colors.navy, opacity: 0.78 },
          ]}
        />
      ) : null}
      <View style={{ flex: 1, justifyContent: 'flex-end', padding: 16 }}>
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800', lineHeight: 25, marginBottom: 10 }}>
          Explore. Join. Be Part{'\n'}of Our Community.
        </Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button label="Browse Clubs" variant="light" size="sm" iconRight="arrow-right" onPress={onBrowse} />
        </View>
      </View>
    </CoverImage>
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
            // vertical padding keeps the card shadows from being clipped by the scroller
            contentContainerStyle={{ paddingTop: 2, paddingBottom: 12, paddingRight: 4 }}
          >
            {clubs.map((c) => (
              <PressableScale
                key={c.id}
                onPress={() => openClub(c.id)}
                accessibilityRole="button"
                accessibilityLabel={c.name}
                style={[
                  {
                    width: 104,
                    marginRight: 12,
                    borderRadius: 20,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                  },
                  shadows.card,
                ]}
                contentStyle={({ pressed }) => ({
                  alignItems: 'center',
                  paddingVertical: 14,
                  paddingHorizontal: 8,
                  borderRadius: 19,
                  backgroundColor: pressed ? colors.tintStrong : 'transparent',
                })}
              >
                <Avatar url={c.avatar_url} name={c.name} size={56} shape="rounded" />
                <Text style={{ marginTop: 8, fontSize: 13, fontWeight: '600', color: colors.navy, textAlign: 'center' }} numberOfLines={2}>
                  {c.name}
                </Text>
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
