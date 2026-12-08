import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { useTheme } from '../../../lib/theme-context';
import Screen from '../../../components/ui/Screen';
import ScreenHeader from '../../../components/ui/ScreenHeader';
import UnderlineTabs from '../../../components/ui/UnderlineTabs';
import Icon, { type IconName } from '../../../components/ui/Icon';
import Button from '../../../components/ui/Button';

type ActivityTab = 'achievements' | 'events';

type ActivityStats = {
  followedClubs: number;
  discussionsCreated: number;
  commentsWritten: number;
  votesCast: number;
};

type AchievementDefinition = {
  id: string;
  title: string;
  description: string;
  icon: IconName;
  metric: keyof ActivityStats;
  target: number;
};

const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first-follow',
    title: 'First Connection',
    description: 'Follow your first club and find your community.',
    icon: 'users',
    metric: 'followedClubs',
    target: 1,
  },
  {
    id: 'club-explorer',
    title: 'Club Explorer',
    description: 'Follow five clubs around your campus.',
    icon: 'university',
    metric: 'followedClubs',
    target: 5,
  },
  {
    id: 'discussion-starter',
    title: 'Discussion Starter',
    description: 'Create your first community discussion.',
    icon: 'message',
    metric: 'discussionsCreated',
    target: 1,
  },
  {
    id: 'conversation-maker',
    title: 'Conversation Maker',
    description: 'Write five comments and keep conversations going.',
    icon: 'send',
    metric: 'commentsWritten',
    target: 5,
  },
  {
    id: 'community-voice',
    title: 'Community Voice',
    description: 'Cast ten votes on community discussions.',
    icon: 'heart',
    metric: 'votesCast',
    target: 10,
  },
];

const EMPTY_STATS: ActivityStats = {
  followedClubs: 0,
  discussionsCreated: 0,
  commentsWritten: 0,
  votesCast: 0,
};

function AchievementCard({
  achievement,
  count,
}: {
  achievement: AchievementDefinition;
  count: number;
}) {
  const { colors, shadows } = useTheme();
  const progress = Math.min(1, count / achievement.target);
  const unlocked = count >= achievement.target;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        padding: 15,
        marginBottom: 12,
        borderRadius: 18,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: unlocked ? colors.success : colors.border,
        ...shadows.card,
      }}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 13,
          backgroundColor: unlocked ? colors.successBg : colors.tint,
        }}
      >
        <Icon name={achievement.icon} size={23} color={unlocked ? colors.success : colors.primary} />
      </View>

      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ flex: 1, color: colors.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
            {achievement.title}
          </Text>
          <Text
            style={{
              color: unlocked ? colors.success : colors.muted,
              fontSize: 11,
              fontWeight: '700',
            }}
          >
            {unlocked ? 'UNLOCKED' : `${Math.min(count, achievement.target)}/${achievement.target}`}
          </Text>
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 }}>
          {achievement.description}
        </Text>
        <View style={{ height: 5, borderRadius: 99, backgroundColor: colors.tint, overflow: 'hidden', marginTop: 10 }}>
          <View
            style={{
              height: '100%',
              width: `${progress * 100}%`,
              borderRadius: 99,
              backgroundColor: unlocked ? colors.success : colors.primary,
            }}
          />
        </View>
      </View>
    </View>
  );
}

export default function ActivitiesScreen() {
  const { colors, type: t } = useTheme();
  const supabase = useSupabase();
  const { user } = useUser();
  const { followedIds } = useApp();
  const [activeTab, setActiveTab] = useState<ActivityTab>('achievements');
  const [stats, setStats] = useState<ActivityStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!user?.id) {
      setStats({ ...EMPTY_STATS, followedClubs: followedIds.length });
      setLoading(false);
      return;
    }

    setErrorMessage(null);
    const [discussionsResult, commentsResult, votesResult] = await Promise.all([
      supabase
        .from('discussions')
        .select('id', { count: 'exact', head: true })
        .eq('author_id', user.id),
      supabase
        .from('discussion_comments')
        .select('id', { count: 'exact', head: true })
        .eq('author_id', user.id),
      supabase
        .from('discussion_votes')
        .select('discussion_id', { count: 'exact', head: true })
        .eq('user_id', user.id),
    ]);

    const firstError = discussionsResult.error ?? commentsResult.error ?? votesResult.error;
    if (firstError) {
      setErrorMessage(firstError.message || 'Could not load your achievements.');
      setLoading(false);
      return;
    }

    setStats({
      followedClubs: followedIds.length,
      discussionsCreated: discussionsResult.count ?? 0,
      commentsWritten: commentsResult.count ?? 0,
      votesCast: votesResult.count ?? 0,
    });
    setLoading(false);
  }, [followedIds.length, supabase, user?.id]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadStats().catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : 'Could not load your achievements.');
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [loadStats])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadStats();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not refresh your achievements.');
    } finally {
      setRefreshing(false);
    }
  }, [loadStats]);

  const unlockedCount = useMemo(
    () => ACHIEVEMENTS.filter((achievement) => stats[achievement.metric] >= achievement.target).length,
    [stats]
  );

  return (
    <Screen padded>
      <ScreenHeader title="Activities" subtitle="Celebrate your progress and see what’s happening on campus." />

      <UnderlineTabs
        tabs={[
          { key: 'achievements', label: 'Achievements' },
          { key: 'events', label: 'Events' },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === 'achievements' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 18, paddingBottom: 112 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        >
          <View
            style={{
              padding: 18,
              borderRadius: 20,
              backgroundColor: colors.tint,
              borderWidth: 1,
              borderColor: colors.border,
              marginBottom: 20,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 13,
                }}
              >
                <Icon name="award" size={26} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800' }}>Your journey</Text>
                <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
                  {loading ? 'Checking your progress…' : `${unlockedCount} of ${ACHIEVEMENTS.length} achievements unlocked`}
                </Text>
              </View>
            </View>
          </View>

          <Text style={[t.heading, { marginBottom: 12 }]}>Achievements</Text>

          {loading ? (
            <View style={{ paddingVertical: 42, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[t.subtitle, { marginTop: 10 }]}>Loading your progress…</Text>
            </View>
          ) : errorMessage ? (
            <View style={{ paddingVertical: 22, alignItems: 'center' }}>
              <Icon name="refresh-cw" size={26} color={colors.danger} />
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: 10 }}>Couldn’t load achievements</Text>
              <Text style={[t.subtitle, { textAlign: 'center', marginTop: 5 }]}>{errorMessage}</Text>
              <Button label="Try again" onPress={refresh} size="sm" style={{ marginTop: 14 }} />
            </View>
          ) : (
            ACHIEVEMENTS.map((achievement) => (
              <AchievementCard
                key={achievement.id}
                achievement={achievement}
                count={stats[achievement.metric]}
              />
            ))
          )}
          <Text style={[t.subtitle, { fontSize: 11, textAlign: 'center', marginTop: 4 }]}>Achievements update as you participate in ClubPost.</Text>
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: 18, paddingBottom: 112, justifyContent: 'center' }}
        >
          <View
            style={{
              alignItems: 'center',
              padding: 24,
              borderRadius: 22,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: 25,
                backgroundColor: colors.tint,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 18,
              }}
            >
              <Icon name="calendar" size={34} color={colors.primary} />
            </View>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800', textAlign: 'center' }}>
              Campus events are coming soon
            </Text>
            <Text style={[t.subtitle, { textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 280 }]}>
              Upcoming meetups, workshops and events shared by your clubs will appear here.
            </Text>
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
