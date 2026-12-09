import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { LANGUAGE_NAMES } from '../../../lib/translations';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useAuth, useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../../lib/supabase';
import { stopBackgroundLocationSharing } from '../../../lib/live-location';
import { useApp } from '../../../lib/app-context';
import { SUPPORT_EMAIL } from '../../../lib/config';
import { radii } from '../../../lib/theme';
import type { ThemeMode } from '../../../lib/theme-context';
import Avatar from '../../../components/Avatar';
import Card from '../../../components/ui/Card';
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
  const { colors, shadows } = useTheme();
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
          borderColor: danger ? colors.dangerBg : colors.border,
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
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  const cfg =
    status === 'approved'
      ? { label: tr('common.verified'), fg: colors.success, bg: colors.successBg }
      : status === 'pending'
        ? { label: tr('common.underReview'), fg: colors.warningText, bg: colors.warningBg }
        : { label: tr('common.rejected'), fg: colors.danger, bg: colors.dangerBg };
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: cfg.bg, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 3, marginTop: 5 }}>
      <Text style={{ color: cfg.fg, fontSize: 12, fontWeight: '700' }}>{cfg.label}</Text>
    </View>
  );
}

const THEME_OPTIONS: { mode: ThemeMode; icon: IconName }[] = [
  { mode: 'system', icon: 'smartphone' },
  { mode: 'light', icon: 'sun' },
  { mode: 'dark', icon: 'moon' },
];

const LANGUAGE_OPTIONS = [
  { value: 'system', labelKey: 'profile.deviceLanguage', icon: 'smartphone' },
  { value: 'en', labelKey: 'profile.english', icon: 'globe' },
  { value: 'fr', labelKey: 'profile.french', icon: 'globe' },
  { value: 'ar', labelKey: 'profile.arabic', icon: 'globe' },
] as const;

export default function ProfileScreen() {
  const { mode, setMode, colors, shadows, type: t } = useTheme();
  const { preference: languagePreference, language, setPreference: setLanguagePreference, t: tr } = useLanguage();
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

  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || tr('common.student');
  const subtitle = role === 'club' ? tr('common.clubRepresentative') : tr('common.student');

  // Both stats are always shown (a dash while loading) so the card never changes size when the number arrives
  const stats: Stat[] = [
    { value: followedIds.length, label: tr('profile.following') },
    { value: likesGiven ?? '–', label: tr('profile.likes') },
  ];

  const confirmLogout = () => {
    Alert.alert(tr('profile.logout'), tr('profile.logoutConfirm'), [
      { text: tr('common.cancel'), style: 'cancel' },
      {
        text: tr('profile.logout'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              // A signed-out device must not keep a background location task running.
              await stopBackgroundLocationSharing();
            } catch (cleanupError) {
              console.warn('[live-location] Could not stop background sharing on sign-out:', cleanupError);
            }
            try {
              await signOut();
            } catch (signOutError: unknown) {
              Alert.alert(
                tr('common.error'),
                signOutError instanceof Error ? signOutError.message : tr('profile.logoutFailed'),
              );
            }
          })();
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
              { offset: 0, color: colors.tintStrong },
              { offset: 1, color: colors.bg },
            ]}
          />
          <View style={{ alignItems: 'center', alignSelf: 'stretch' }}>
            <View style={[{ borderRadius: 60, backgroundColor: colors.surface, padding: 4 }, shadows.card]}>
              <Avatar url={user?.imageUrl} name={name} size={104} kind="user" />
            </View>
            <Text style={[t.heading, { fontSize: 22, marginTop: 14, textAlign: 'center' }]} numberOfLines={1}>
              {name}
            </Text>
            <Text style={[t.subtitle, { marginTop: 2 }]}>{subtitle}</Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <StatRow stats={stats} />

          <View
            style={{
              marginTop: 16,
              marginBottom: 4,
              padding: 16,
              borderRadius: radii.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              ...shadows.card,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  backgroundColor: colors.tint,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                }}
              >
                <Icon name="sun" size={21} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[t.heading, { fontSize: 16 }]}>{tr('profile.appearance')}</Text>
                <Text style={[t.subtitle, { marginTop: 2 }]}>{tr('profile.appearanceHint')}</Text>
              </View>
            </View>

            <View
              style={{
                flexDirection: 'row',
                padding: 4,
                borderRadius: 15,
                backgroundColor: colors.bg,
                borderWidth: 1,
                borderColor: colors.border,
              }}
            >
              {THEME_OPTIONS.map((option) => {
                const selected = mode === option.mode;
                return (
                  <PressableScale
                    key={option.mode}
                    onPress={() => {
                      setMode(option.mode).catch(() =>
                        Alert.alert(tr('common.error'), tr('profile.themeSaveFailed')),
                      );
                    }}
                    style={{ flex: 1 }}
                    contentStyle={({ pressed }) => ({
                      minHeight: 68,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 11,
                      paddingVertical: 8,
                      backgroundColor: selected ? colors.primary : pressed ? colors.tint : 'transparent',
                    })}
                  >
                    <Icon name={option.icon} size={19} color={selected ? colors.onPrimary : colors.muted} />
                    <Text
                      style={{
                        marginTop: 5,
                        fontSize: 12,
                        fontWeight: selected ? '700' : '600',
                        color: selected ? colors.onPrimary : colors.muted,
                      }}
                    >
                      {option.mode === 'system' ? tr('profile.systemMode') : option.mode === 'light' ? tr('profile.lightLabel') : tr('profile.darkLabel')}
                    </Text>
                  </PressableScale>
                );
              })}
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 10, lineHeight: 17 }}>
              {mode === 'system' ? tr('profile.systemAppearance') : mode === 'light' ? tr('profile.lightMode') : tr('profile.darkMode')}
            </Text>
          </View>

          <View
            style={{
              marginTop: 16,
              marginBottom: 4,
              padding: 16,
              borderRadius: radii.lg,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              ...shadows.card,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 14,
                  backgroundColor: colors.tint,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: 12,
                }}
              >
                <Icon name="globe" size={21} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[t.heading, { fontSize: 16 }]}>{tr('profile.language')}</Text>
                <Text style={[t.subtitle, { marginTop: 2 }]}>{tr('profile.languageHint')}</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              {LANGUAGE_OPTIONS.map((option) => {
                const selected = languagePreference === option.value;
                return (
                  <PressableScale
                    key={option.value}
                    onPress={() => {
                      setLanguagePreference(option.value).catch(() =>
                        Alert.alert(tr('common.error'), tr('profile.languageSaveFailed')),
                      );
                    }}
                    style={{ width: '48%', marginBottom: 9 }}
                    contentStyle={({ pressed }) => ({
                      minHeight: 48,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 12,
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: selected ? colors.primary : pressed ? colors.tint : colors.bg,
                      borderWidth: 1,
                      borderColor: selected ? colors.primary : colors.border,
                    })}
                  >
                    <Icon name={option.icon} size={17} color={selected ? colors.onPrimary : colors.muted} />
                    <Text
                      numberOfLines={1}
                      style={{
                        flex: 1,
                        marginLeft: 8,
                        fontSize: 12,
                        fontWeight: selected ? '700' : '600',
                        color: selected ? colors.onPrimary : colors.text,
                      }}
                    >
                      {tr(option.labelKey)}
                    </Text>
                    {selected ? <Icon name="check" size={15} color={colors.onPrimary} /> : null}
                  </PressableScale>
                );
              })}
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2, lineHeight: 17 }}>
              {tr('profile.detectedLanguage', { language: LANGUAGE_NAMES[language] })}
            </Text>
          </View>

          {myClub && (
            <View>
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
                    <Text style={{ color: colors.muted, fontSize: 13, marginTop: 2 }}>{tr('profile.yourClub')}</Text>
                    <StatusPill status={myClub.status} />
                  </View>
                  <Icon name="chevron-right" size={20} color={colors.mutedLight} />
                </View>
              </Card>
            </View>
          )}

          <View style={{ marginTop: 22 }}>
            <MenuRow icon="users" label={tr('profile.myClubs')} onPress={() => router.push('/my-clubs')} />
            <MenuRow
              icon="user"
              label={tr('profile.viewPublicProfile')}
              onPress={() => {
                if (user?.id) {
                  router.push({ pathname: '/member/[id]', params: { id: user.id, name, avatarUrl: user.imageUrl ?? '' } });
                }
              }}
            />
            <MenuRow icon="settings" label={tr('profile.settings')} onPress={() => router.push('/account')} />
            {!!SUPPORT_EMAIL && (
              <MenuRow
                icon="help"
                label={tr('profile.helpSupport')}
                onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => Alert.alert(tr('common.error'), tr('profile.openMailFailed')))}
              />
            )}
            <MenuRow icon="shield" label={tr('profile.privacy')} onPress={() => router.push('/privacy')} />
            <MenuRow icon="book-open" label={tr('profile.rules')} onPress={() => router.push('/community-rules')} />
            <View style={{ height: 6 }} />
            <MenuRow icon="log-out" label={tr('profile.logout')} danger onPress={confirmLogout} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
