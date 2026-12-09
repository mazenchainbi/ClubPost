import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useTheme } from '../../../lib/theme-context';
import Screen from '../../../components/ui/Screen';
import ScreenHeader from '../../../components/ui/ScreenHeader';
import UnderlineTabs from '../../../components/ui/UnderlineTabs';
import Icon from '../../../components/ui/Icon';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Avatar from '../../../components/Avatar';

type ActivityTab = 'achievements' | 'events';

type UserAchievement = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  project_url: string | null;
  owner_name: string | null;
  owner_avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

function openProject(url: string) {
  Linking.openURL(url).catch(() => Alert.alert('Could not open link', 'Please check that the project URL is valid.'));
}

function AchievementCard({
  item,
  onEdit,
  onDelete,
}: {
  item: UserAchievement;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors, shadows } = useTheme();

  return (
    <Card padding={16} style={{ marginBottom: 12, ...shadows.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: colors.tint,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12,
          }}
        >
          <Icon name="code" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
          <Text style={{ color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: '800' }}>{item.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>
            Added {new Date(item.created_at).toLocaleDateString()}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
          <Pressable
            onPress={onEdit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${item.title}`}
            style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 5 }}
          >
            <Icon name="edit" size={16} color={colors.primary} />
          </Pressable>
          <Pressable
            onPress={onDelete}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.title}`}
            style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="trash" size={16} color={colors.danger} />
          </Pressable>
        </View>
      </View>

      {item.description ? (
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 13 }}>{item.description}</Text>
      ) : null}

      {item.project_url ? (
        <Pressable
          onPress={() => openProject(item.project_url!)}
          accessibilityRole="link"
          accessibilityLabel="Open project or repository link"
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 14,
            paddingHorizontal: 12,
            paddingVertical: 9,
            borderRadius: 999,
            backgroundColor: colors.tint,
          }}
        >
          <Icon name="external-link" size={15} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginLeft: 7 }}>View project / repository</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

export default function ActivitiesScreen() {
  const { colors, type: t } = useTheme();
  const supabase = useSupabase();
  const { user } = useUser();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActivityTab>('achievements');
  const [items, setItems] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAchievements = useCallback(async () => {
    if (!user?.id) {
      setItems([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('user_achievements')
      .select('id, owner_id, title, description, project_url, owner_name, owner_avatar_url, created_at, updated_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    setItems((data ?? []) as UserAchievement[]);
    setErrorMessage(null);
    setLoading(false);
  }, [supabase, user?.id]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadAchievements().catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : 'Could not load your achievements.');
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [loadAchievements])
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadAchievements();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not refresh your achievements.');
    } finally {
      setRefreshing(false);
    }
  }, [loadAchievements]);

  const deleteAchievement = (item: UserAchievement) => {
    Alert.alert('Delete achievement?', `“${item.title}” will be removed from your public profile.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const { data, error } = await supabase
            .from('user_achievements')
            .delete()
            .eq('id', item.id)
            .eq('owner_id', user?.id ?? '')
            .select('id')
            .maybeSingle();
          if (error || !data) {
            Alert.alert('Could not delete achievement', error?.message ?? 'The achievement was not found or you do not have permission to delete it.');
            return;
          }
          setItems((current) => current.filter((entry) => entry.id !== item.id));
        },
      },
    ]);
  };

  const displayName = user?.fullName || user?.username || 'ClubPost member';

  return (
    <Screen padded>
      <ScreenHeader
        title="Activities"
        subtitle="Showcase the work and milestones you’re proud of."
        right={
          activeTab === 'achievements' ? (
            <Button label="Add" icon="plus" size="sm" onPress={() => router.push('/achievement-editor')} />
          ) : undefined
        }
      />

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
          contentContainerStyle={{ paddingTop: 18, paddingBottom: 112, flexGrow: 1 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
          }
        >
          <View
            style={{
              padding: 17,
              borderRadius: 20,
              backgroundColor: colors.tint,
              borderWidth: 1,
              borderColor: colors.border,
              marginBottom: 18,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Avatar url={user?.imageUrl} name={displayName} size={46} kind="user" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>Your achievements</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
                  {items.length} {items.length === 1 ? 'achievement' : 'achievements'} shared with the ClubPost community
                </Text>
              </View>
            </View>
          </View>

          {loading ? (
            <View style={{ paddingVertical: 42, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[t.subtitle, { marginTop: 10 }]}>Loading your achievements…</Text>
            </View>
          ) : errorMessage ? (
            <View style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Icon name="refresh-cw" size={26} color={colors.danger} />
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: 10 }}>Couldn’t load achievements</Text>
              <Text style={[t.subtitle, { textAlign: 'center', marginTop: 5 }]}>{errorMessage}</Text>
              <Button label="Try again" onPress={refresh} size="sm" style={{ marginTop: 14 }} />
            </View>
          ) : items.length === 0 ? (
            <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingVertical: 34 }}>
              <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 17 }}>
                <Icon name="trophy" size={34} color={colors.primary} />
              </View>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>Show what you’ve built</Text>
              <Text style={[t.subtitle, { textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 290 }]}>
                Add a project, GitHub repository, app, award, or any milestone you’re proud of. Other ClubPost members can view it.
              </Text>
              <Button label="Add your first achievement" icon="plus" onPress={() => router.push('/achievement-editor')} style={{ marginTop: 18 }} />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={t.heading}>Your work</Text>
                <Pressable
                  onPress={() => router.push({ pathname: '/member/[id]', params: { id: user?.id ?? '', name: displayName, avatarUrl: user?.imageUrl ?? '' } })}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5 }}
                >
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginRight: 4 }}>Preview public profile</Text>
                  <Icon name="chevron-right" size={16} color={colors.primary} />
                </Pressable>
              </View>
              {items.map((item) => (
                <AchievementCard
                  key={item.id}
                  item={item}
                  onEdit={() => router.push({ pathname: '/achievement-editor', params: { id: item.id } })}
                  onDelete={() => deleteAchievement(item)}
                />
              ))}
            </>
          )}
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: 18, paddingBottom: 112, justifyContent: 'center' }}
        >
          <View style={{ alignItems: 'center', padding: 24, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
              <Icon name="calendar" size={34} color={colors.primary} />
            </View>
            <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800', textAlign: 'center' }}>Campus events are coming soon</Text>
            <Text style={[t.subtitle, { textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 280 }]}>
              Upcoming meetups, workshops and events shared by your clubs will appear here.
            </Text>
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}
