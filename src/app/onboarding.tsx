import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp, Role } from '../../lib/app-context';
import { radii } from '../../lib/theme';
import Banner from '../../components/ui/Banner';
import FadeIn from '../../components/ui/FadeIn';
import Icon from '../../components/ui/Icon';
import PressableScale from '../../components/ui/PressableScale';
import Screen from '../../components/ui/Screen';

// Defined outside the screen so it is not re-created (and re-mounted) on every state change.
function RoleOption({
  emoji,
  title,
  subtitle,
  busy,
  disabled,
  onPress,
}: {
  emoji: string;
  title: string;
  subtitle: string;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors, shadows } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      scaleTo={0.98}
      style={[
        {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.xl - 4,
          marginBottom: 16,
          opacity: disabled && !busy ? 0.55 : 1,
        },
        shadows.card,
      ]}
      contentStyle={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        padding: 20,
        borderRadius: radii.xl - 5,
        backgroundColor: pressed ? colors.tint : 'transparent',
      })}
    >
      <View
        style={{
          width: 60,
          height: 60,
          borderRadius: 18,
          backgroundColor: colors.tint,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 16,
        }}
      >
        <Text style={{ fontSize: 30 }}>{emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.navy }}>{title}</Text>
        <Text style={{ color: colors.muted, marginTop: 4, lineHeight: 20, fontSize: 14 }}>{subtitle}</Text>
      </View>
      {busy ? <ActivityIndicator color={colors.primary} /> : <Icon name="chevron-right" size={20} color={colors.mutedLight} />}
    </PressableScale>
  );
}

export default function OnboardingScreen() {
  const { type: t } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const { chooseRole } = useApp();
  const [saving, setSaving] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (role: Role) => {
    setSaving(role);
    setError(null);
    const err = await chooseRole(role);
    setSaving(null);
    if (err) {
      setError(err);
      return;
    }
    router.replace(role === 'club' ? '/create-club' : '/username-setup');
  };

  return (
    <Screen>
      <View style={{ flex: 1, paddingTop: 48 }}>
        <FadeIn>
          <Text style={t.title}>{tr('onboarding.welcome')}</Text>
          <Text style={[t.subtitle, { fontSize: 16, marginTop: 4, marginBottom: 32 }]}>{tr('onboarding.question')}</Text>
        </FadeIn>

        <FadeIn delay={90}>
          <RoleOption
            emoji="🎓"
            title={tr('onboarding.studentTitle')}
            subtitle={tr('onboarding.studentHint')}
            busy={saving === 'user'}
            disabled={saving !== null}
            onPress={() => pick('user')}
          />
        </FadeIn>
        <FadeIn delay={170}>
          <RoleOption
            emoji="🏛️"
            title={tr('onboarding.clubTitle')}
            subtitle={tr('onboarding.clubHint')}
            busy={saving === 'club'}
            disabled={saving !== null}
            onPress={() => pick('club')}
          />
        </FadeIn>

        {error && <Banner>{error}</Banner>}
      </View>
    </Screen>
  );
}
