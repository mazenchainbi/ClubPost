import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { SUPPORT_EMAIL } from '../../../lib/config';
import { colors, radii, shadows, type as t } from '../../../lib/theme';
import Avatar from '../../../components/Avatar';
import Card from '../../../components/ui/Card';
import FadeIn from '../../../components/ui/FadeIn';
import GradientBox from '../../../components/ui/GradientBox';
import Icon, { type IconName } from '../../../components/ui/Icon';
import PressableScale from '../../../components/ui/PressableScale';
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
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.985}
      style={[
        {
          backgroundColor: colors.surface,
          borderRadius: 18,
          borderWidth: 1,
          borderColor: danger ? '#F7D4D6' : colors.border,
          marginBottom: 12,
        },
        shadows.card,
      ]}
      contentStyle={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 15,
        borderRadius: 17,
        backgroundColor: pressed ? (danger ? colors.dangerBg : colors.tint) : 'transparent',
      })}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 14,
          backgroundColor: danger ? colors.dangerBg : colors.tint,
        }}
      >
        <Icon name={icon} size={20} color={fg} />
      </View>
      <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: danger ? colors.danger : colors.navy }}>{label}</Text>
      {right}
      {!danger && <Icon name="chevron-right" size={20} color={colors.mutedLight} />}
    </PressableScale>
  );
}

function StatusPill({ status }: { status: 'pending' | 'approved' | 'rejected' }) {
  const cfg =
    status === 'approved'
      ? { label: 'Verified', fg: colors.success, bg: colors.successBg }
      : status === 'pending'
        ? { label: 'Under review', fg: colors.warningText, bg: colors.warningBg }
        : { label: 'Rejected', fg: colors.danger, bg: colors.dangerBg };
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: cfg.bg, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 3, marginTop: 5 }}>
      <Text style={{ color: cfg.fg, fontSize: 12, fontWeight: '700' }}>{cfg.label}</Text>
    </View>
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

  // Both stats are always shown (a dash while loading) so the card never changes size when the number arrives
  const stats: Stat[] = [
    { value: followedIds.length, label: 'Following' },
    { value: likesGiven ?? '–', label: 'Likes' },
  ];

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
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Soft header wash */}
        <View style={{ alignItems: 'center', paddingTop: insets.top + 28, paddingBottom: 26, paddingHorizontal: 20 }}>
          <GradientBox
            stops={[
              { offset: 0, color: '#DCE8FF' },
              { offset: 1, color: colors.bg },
            ]}
          />
          <FadeIn style={{ alignItems: 'center', alignSelf: 'stretch' }}>
            <View style={[{ borderRadius: 60, backgroundColor: colors.surface, padding: 4 }, shadows.card]}>
              <Avatar url={user?.imageUrl} name={name} size={104} kind="user" />
            </View>
            <Text style={[t.heading, { fontSize: 22, marginTop: 14, textAlign: 'center' }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={[t.subtitle, { marginTop: 2 }]}>{subtitle}</Text>
          </FadeIn>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <FadeIn delay={80}>
            <StatRow stats={stats} />
          </FadeIn>

          {myClub && (
            <FadeIn delay={140}>
              <Card
                onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(myClub.id) } })}
                style={{ marginTop: 16 }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar url={myClub.avatar_url} name={myClub.name} size={48} shape="rounded" />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={{ fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>
                      {myClub.name}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>Your club</Text>
                    <StatusPill status={myClub.status} />
                  </View>
                  <Icon name="chevron-right" size={20} color={colors.mutedLight} />
                </View>
              </Card>
            </FadeIn>
          )}

          <FadeIn delay={200} style={{ marginTop: 22 }}>
            <MenuRow icon="users" label="My Clubs" onPress={() => router.push('/my-clubs')} />
            <MenuRow icon="settings" label="Settings" onPress={() => router.push('/account')} />
            {!!SUPPORT_EMAIL && (
              <MenuRow
                icon="help"
                label="Help & Support"
                onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => Alert.alert('Error', 'Could not open your mail app.'))}
              />
            )}
            <View style={{ height: 6 }} />
            <MenuRow icon="log-out" label="Log Out" danger onPress={confirmLogout} />
          </FadeIn>
        </View>
      </ScrollView>
    </View>
  );
}
