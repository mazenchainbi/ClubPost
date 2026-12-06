import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { SUPPORT_EMAIL } from '../../../lib/config';
import { colors, shadows, type as t } from '../../../lib/theme';
import Avatar from '../../../components/Avatar';
import Card from '../../../components/ui/Card';
import GradientBox from '../../../components/ui/GradientBox';
import Icon, { type IconName } from '../../../components/ui/Icon';
import StatRow, { type Stat } from '../../../components/ui/StatRow';

function MenuRow({
  icon,
  label,
  onPress,
  danger = false,
  right,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
  right?: ReactNode;
}) {
  const fg = danger ? colors.danger : colors.primary;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: pressed ? colors.tint : colors.surface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: 16,
          paddingVertical: 15,
          marginBottom: 10,
        },
        shadows.card,
      ]}
    >
      <View style={{ width: 28, alignItems: 'center', marginRight: 12 }}>
        <Icon name={icon} size={22} color={fg} />
      </View>
      <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: danger ? colors.danger : colors.navy }}>{label}</Text>
      {right}
      <Icon name="chevron-right" size={20} color={colors.mutedLight} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();
  const { signOut } = useAuth();
  const { role, myClub, followedIds } = useApp();

  const [likesGiven, setLikesGiven] = useState<number | null>(null);
  const userId = user?.id;

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      supabase
        .from('post_likes')
        .select('post_id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .then(({ count, error }) => setLikesGiven(error ? null : count ?? 0));
    }, [supabase, userId])
  );

  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || 'Student';
  const subtitle = role === 'club' ? 'Club representative' : 'Student';

  const stats: Stat[] = [{ value: followedIds.length, label: 'Following' }];
  if (likesGiven !== null) stats.push({ value: likesGiven, label: 'Likes' });

  const confirmLogout = () => {
    Alert.alert('Log out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: () => {
          signOut().catch((e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Could not log out.'));
        },
      },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 32 }}>
        {/* Soft header wash */}
        <View style={{ alignItems: 'center', paddingTop: insets.top + 28, paddingBottom: 22, paddingHorizontal: 20 }}>
          <GradientBox
            stops={[
              { offset: 0, color: '#DCE8FF' },
              { offset: 1, color: colors.bg },
            ]}
          />
          <View style={[{ borderRadius: 60, backgroundColor: colors.surface, padding: 4 }, shadows.card]}>
            <Avatar url={user?.imageUrl} name={name} size={104} kind="user" />
          </View>
          <Text style={[t.heading, { fontSize: 22, marginTop: 14 }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={[t.subtitle, { marginTop: 2 }]}>{subtitle}</Text>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <StatRow stats={stats} />

          {myClub && (
            <Card onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(myClub.id) } })} style={{ marginTop: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Avatar url={myClub.avatar_url} name={myClub.name} size={46} shape="rounded" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>
                    {myClub.name}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>
                    Your club · {myClub.status === 'approved' ? 'Verified' : myClub.status === 'pending' ? 'Under review' : 'Rejected'}
                  </Text>
                </View>
                <Icon name="chevron-right" size={20} color={colors.mutedLight} />
              </View>
            </Card>
          )}

          <View style={{ marginTop: 18 }}>
            <MenuRow icon="users" label="My Clubs" onPress={() => router.push('/my-clubs')} />
            <MenuRow icon="settings" label="Settings" onPress={() => router.push('/account')} />
            {!!SUPPORT_EMAIL && (
              <MenuRow
                icon="help"
                label="Help & Support"
                onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => Alert.alert('Error', 'Could not open your mail app.'))}
              />
            )}
            <MenuRow icon="log-out" label="Log Out" danger onPress={confirmLogout} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
