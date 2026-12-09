import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, I18nManager, RefreshControl, ScrollView, Share, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { usePosts } from '../../../lib/use-posts';
import { useStartChat } from '../../../lib/use-start-chat';
import { useFollowerCounts } from '../../../lib/use-follower-counts';
import { getClubCover } from '../../../lib/images';

import Avatar from '../../../components/Avatar';
import PostCard from '../../../components/PostCard';
import Banner from '../../../components/ui/Banner';
import Button from '../../../components/ui/Button';
import CoverImage from '../../../components/ui/CoverImage';
import EmptyState from '../../../components/ui/EmptyState';
import Icon from '../../../components/ui/Icon';
import IconButton from '../../../components/ui/IconButton';
import StatRow, { type Stat } from '../../../components/ui/StatRow';
import UnderlineTabs from '../../../components/ui/UnderlineTabs';

type ClubDetails = {
  id: number;
  name: string;
  description: string | null;
  avatar_url: string | null;
  status: string;
  owner_id: string | null;
  university_id: number | null;
};
type University = { name: string };

const COVER_HEIGHT = 210;
const LOGO_SIZE = 84;

export default function ClubDetailsScreen() {
  const { colors, shadows, type: t } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const startChat = useStartChat();
  const { followedIds, toggleFollow, myClub } = useApp();
  const params = useLocalSearchParams<{ id: string }>();
  const clubId = Number(params.id);

  const [club, setClub] = useState<ClubDetails | null>(null);
  const [university, setUniversity] = useState<University | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<'about' | 'posts'>('about');
  const [refreshing, setRefreshing] = useState(false);

  const postsState = usePosts(Number.isFinite(clubId) ? [clubId] : []);
  const followerCounts = useFollowerCounts(Number.isFinite(clubId) ? [clubId] : []);

  const loadClub = useCallback(async () => {
    if (!Number.isFinite(clubId)) {
      setErrorMsg('Club not found.');
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('clubs')
      .select('id, name, description, avatar_url, status, owner_id, university_id')
      .eq('id', clubId)
      .maybeSingle();

    if (error) {
      setErrorMsg(error.message);
    } else if (!data) {
      setErrorMsg('Club not found.');
    } else {
      setErrorMsg(null);
      setClub(data as ClubDetails);
      if (data.university_id) {
        // Best effort – the page works without the university name
        const { data: uni } = await supabase.from('universities').select('name').eq('id', data.university_id).maybeSingle();
        setUniversity((uni as University) ?? null);
      }
    }
    setLoading(false);
  }, [supabase, clubId]);

  useEffect(() => {
    loadClub();
  }, [loadClub]);

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadClub(), postsState.refresh()]);
    setRefreshing(false);
  };

  const isOwn = !!club && myClub?.id === club.id;
  const isFollowing = !!club && followedIds.includes(club.id);

  const shareClub = () => {
    if (!club) return;
    Share.share({
      message: club.description ? `${club.name} on ClubPost – ${club.description}` : `${club.name} on ClubPost`,
    }).catch(() => {});
  };

  // Keep the cover actions in one safe-area-aware row. Using the same button
  // treatment for both actions avoids the old mismatched white/blue circles.
  // The row also mirrors naturally for Arabic/RTL layouts.
  const coverActionButtonStyle = {
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 7,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  };

  const topButtons = (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 30,
        elevation: 20,
        paddingTop: Math.max(insets.top, 8) + 8,
        paddingLeft: Math.max(insets.left, 16),
        paddingRight: Math.max(insets.right, 16),
        flexDirection: I18nManager.isRTL ? 'row-reverse' : 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <IconButton
        icon={I18nManager.isRTL ? 'arrow-right' : 'arrow-left'}
        label={tr('common.back')}
        size={44}
        variant="white"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
        style={coverActionButtonStyle}
      />
      {club ? (
        <IconButton
          icon="share"
          label={tr('club.share')}
          size={44}
          variant="white"
          onPress={shareClub}
          style={coverActionButtonStyle}
        />
      ) : (
        <View style={{ width: 44, height: 44 }} />
      )}
    </View>
  );

  // ----- loading / error states -----
  if (loading || !club) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <CoverImage source={null} height={COVER_HEIGHT}>
          {topButtons}
        </CoverImage>
        <View style={{ padding: 20 }}>
          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
          ) : (
            <Banner>{errorMsg ?? tr('club.notFound')}</Banner>
          )}
        </View>
      </View>
    );
  }

  const followers = followerCounts ? followerCounts[club.id] ?? 0 : null;
  const stats: Stat[] = [];
  if (followers !== null) stats.push({ value: followers, label: followers === 1 ? tr('club.follower') : tr('club.followers') });
  if (!postsState.loading) {
    stats.push({ value: postsState.posts.length >= 50 ? '50+' : postsState.posts.length, label: tr('club.posts') });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View>
          {/* Cover: bundled category cover if provided, otherwise a gradient */}
          <CoverImage source={getClubCover(club.name)} height={COVER_HEIGHT} />

          {/* Sheet */}
          <View
            style={{
              marginTop: -28,
              backgroundColor: colors.bg,
              borderTopLeftRadius: 28,
              borderTopRightRadius: 28,
              paddingHorizontal: 20,
              paddingTop: LOGO_SIZE / 2 + 14,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={{ fontSize: 26, fontWeight: '800', color: colors.navy, letterSpacing: -0.3 }} numberOfLines={2}>
                  {club.name}
                </Text>
                {university?.name ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                    <Icon name="university" size={14} color={colors.muted} />
                    <Text style={{ color: colors.muted, fontSize: 14, marginLeft: 6 }} numberOfLines={1}>
                      {university.name}
                    </Text>
                  </View>
                ) : null}
              </View>
              {!isOwn && (
                <Button
                  label={isFollowing ? tr('club.following') : tr('club.follow')}
                  variant={isFollowing ? 'secondary' : 'primary'}
                  icon={isFollowing ? 'check' : undefined}
                  onPress={() => toggleFollow(club.id)}
                />
              )}
            </View>

            {isOwn && (
              <View style={{ alignSelf: 'flex-start', backgroundColor: colors.tint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 10 }}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                  {tr('profile.yourClub')}{club.status !== 'approved' ? ` · ${club.status}` : ''}
                </Text>
              </View>
            )}

            {stats.length > 0 && (
              <View style={{ marginTop: 18 }}>
                <StatRow stats={stats} />
              </View>
            )}

            {!isOwn && (
              <View style={{ marginTop: 14 }}>
                <Button label={tr('club.messageClub')} variant="soft" icon="message" fullWidth onPress={() => startChat(club.id, club.name)} />
              </View>
            )}

            <View style={{ marginTop: 20 }}>
              <UnderlineTabs
                tabs={[
                  { key: 'about', label: tr('club.about') },
                  { key: 'posts', label: tr('club.posts') },
                ]}
                value={tab}
                onChange={setTab}
              />
            </View>

            <View style={{ paddingTop: 18 }}>
              {tab === 'about' ? (
                <View>
                  <Text style={[t.heading, { marginBottom: 8 }]}>{tr('club.aboutTitle')}</Text>
                  <Text style={[t.body, { color: club.description ? colors.text : colors.muted }]}>
                    {club.description || tr('club.noDescription') }
                  </Text>
                </View>
              ) : (
                <View>
                  {postsState.errorMsg && <Banner>{postsState.errorMsg}</Banner>}
                  {postsState.loading ? (
                    <ActivityIndicator color={colors.primary} style={{ marginTop: 20 }} />
                  ) : postsState.posts.length === 0 ? (
                    <EmptyState icon="message" message={tr('club.noPosts')} />
                  ) : (
                    postsState.posts.map((p) => (
                      <PostCard
                        key={p.id}
                        item={p}
                        currentUserId={postsState.currentUserId}
                        isLiking={postsState.likingIds.includes(p.id)}
                        onToggleLike={postsState.toggleLike}
                        onEditPost={(id) => router.push({ pathname: '/create-post', params: { id: String(id) } })}
                        onDeletePost={postsState.deletePost}
                      />
                    ))
                  )}
                </View>
              )}
            </View>
          </View>

          {/* Club logo overlapping cover and sheet */}
          <View
            style={[
              {
                position: 'absolute',
                top: COVER_HEIGHT - 28 - LOGO_SIZE / 2,
                left: 20,
                padding: 4,
                borderRadius: 26,
                backgroundColor: colors.surface,
              },
              shadows.card,
            ]}
          >
            <Avatar url={club.avatar_url} name={club.name} size={LOGO_SIZE} shape="rounded" />
          </View>
        </View>
      </ScrollView>

      {/* Fixed over the cover/content while scrolling */}
      {topButtons}
    </View>
  );
}
