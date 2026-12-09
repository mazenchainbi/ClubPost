import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import Screen from '../../../components/ui/Screen';
import Avatar from '../../../components/Avatar';
import Button from '../../../components/ui/Button';
import Icon from '../../../components/ui/Icon';
import Card from '../../../components/ui/Card';

type PublicAchievement = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  project_url: string | null;
  owner_name: string | null;
  owner_avatar_url: string | null;
  created_at: string;
};

function openProject(url: string) {
  Linking.openURL(url).catch(() => undefined);
}

export default function MemberAchievementsScreen() {
  const { colors, type: t, shadows } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const params = useLocalSearchParams<{ id: string; name?: string; avatarUrl?: string }>();
  const memberId = Array.isArray(params.id) ? params.id[0] : params.id;
  const routeName = Array.isArray(params.name) ? params.name[0] : params.name;
  const routeAvatar = Array.isArray(params.avatarUrl) ? params.avatarUrl[0] : params.avatarUrl;
  const [items, setItems] = useState<PublicAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!memberId || memberId.length > 256) {
      setErrorMessage(tr('common.memberNotFound'));
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('user_achievements')
      .select('id, owner_id, title, description, project_url, owner_name, owner_avatar_url, created_at')
      .eq('owner_id', memberId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    setItems((data ?? []) as PublicAchievement[]);
    setErrorMessage(null);
    setLoading(false);
  }, [memberId, supabase, tr]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      load().catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : tr('member.loadFailed'));
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [load, tr])
  );

  const refresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('member.refreshFailed'));
    } finally {
      setRefreshing(false);
    }
  };

  const name = items[0]?.owner_name || routeName || tr('common.member');
  const avatarUrl = items[0]?.owner_avatar_url || routeAvatar || null;
  const isOwnProfile = Boolean(user?.id && memberId === user.id);

  return (
    <Screen padded>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.back')} style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Icon name="arrow-left" size={20} color={colors.navy} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={t.heading}>{tr('member.achievements')}</Text>
          <Text style={t.subtitle}>{tr('member.portfolio')}</Text>
        </View>
        {isOwnProfile ? <Button label={tr('member.manage')} size="sm" onPress={() => router.push('/(tabs)/activities')} /> : null}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 40, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />}
      >
        <View style={{ alignItems: 'center', padding: 22, borderRadius: 22, backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border, marginBottom: 22 }}>
          <View style={{ padding: 4, borderRadius: 60, backgroundColor: colors.surface, ...shadows.card }}>
            <Avatar url={avatarUrl} name={name} size={82} kind="user" />
          </View>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800', marginTop: 12, textAlign: 'center' }} numberOfLines={2}>{name}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 5 }}>{tr('member.projectsHint')}</Text>
        </View>

        <Text style={[t.heading, { marginBottom: 12 }]}>{tr('member.showcase')}</Text>

        {loading ? (
          <View style={{ paddingVertical: 42, alignItems: 'center' }}>
            <ActivityIndicator color={colors.primary} size="large" />
            <Text style={[t.subtitle, { marginTop: 10 }]}>{tr('member.loading')}</Text>
          </View>
        ) : errorMessage ? (
          <View style={{ padding: 18, borderRadius: 16, backgroundColor: colors.dangerBg }}>
            <Text style={{ color: colors.danger, lineHeight: 20 }}>{errorMessage}</Text>
            <Button label={tr('activities.retry')} size="sm" onPress={refresh} style={{ alignSelf: 'flex-start', marginTop: 12 }} />
          </View>
        ) : items.length === 0 ? (
          <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingVertical: 32 }}>
            <Icon name="trophy" size={34} color={colors.mutedLight} />
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 12 }}>{tr('member.noAchievements')}</Text>
            <Text style={[t.subtitle, { textAlign: 'center', marginTop: 6 }]}>{tr('member.emptyHint')}</Text>
          </View>
        ) : (
          items.map((item) => (
            <Card key={item.id} padding={16} style={{ marginBottom: 12, ...shadows.card }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 11 }}>
                  <Icon name="code" size={21} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: '800' }}>{item.title}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11, marginTop: 3 }}>{new Date(item.created_at).toLocaleDateString(language)}</Text>
                </View>
              </View>
              {item.description ? <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 13 }}>{item.description}</Text> : null}
              {item.project_url ? (
                <Pressable onPress={() => openProject(item.project_url!)} accessibilityRole="link" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', backgroundColor: colors.tint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9, marginTop: 13 }}>
                  <Icon name="external-link" size={15} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginLeft: 7 }}>{tr('activities.viewProject')}</Text>
                </Pressable>
              ) : null}
            </Card>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
