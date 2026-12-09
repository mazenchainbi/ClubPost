import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GradientBox from '../../../components/ui/GradientBox';
import AppImage from '../../../components/ui/AppImage';
import ClubPostLogo from '../../../components/ui/ClubPostLogo';
import Button from '../../../components/ui/Button';
import { images } from '../../../lib/images';
import { APP_NAME } from '../../../lib/config';


export default function WelcomeScreen() {
  const { resolvedMode, colors } = useTheme();
  const { t: tr } = useLanguage();
  const isDark = resolvedMode === 'dark';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const goToAuth = () => router.push('/(auth)/sign-in');

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? colors.bg : '#142B59' }}>
      {/* Base gradient: light blue → navy. Looks complete without any photo. */}
      <GradientBox
        stops={[
          { offset: 0, color: isDark ? '#17263D' : '#F2F7FF' },
          { offset: 0.38, color: isDark ? '#101C30' : '#D3E2FF' },
          { offset: 0.72, color: isDark ? '#0D1728' : '#2C5DC0' },
          { offset: 1, color: isDark ? colors.bg : '#142B59' },
        ]}
      />

      {/* Optional campus photo (assets/images/backgrounds/university-campus.*).
          Rendered only when the file exists, so the gradient alone is a finished design. */}
      {images.backgrounds.campus ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: '30%', bottom: '18%' }} pointerEvents="none">
          <AppImage source={images.backgrounds.campus} height="100%" backgroundColor="transparent" style={StyleSheet.absoluteFill}>
            {/* fade the photo into the gradient at both ends */}
            <GradientBox
              stops={[
                { offset: 0, color: isDark ? '#17263D' : '#D3E2FF', opacity: 1 },
                { offset: 0.35, color: isDark ? '#17263D' : '#D3E2FF', opacity: 0 },
                { offset: 0.65, color: isDark ? colors.bg : colors.navy, opacity: 0 },
                { offset: 1, color: isDark ? colors.bg : colors.navy, opacity: 1 },
              ]}
            />
          </AppImage>
        </View>
      ) : null}

      {/* Branding */}
      <View style={{ alignItems: 'center', paddingTop: insets.top + 36, paddingHorizontal: 24 }}>
        <ClubPostLogo size={104} />
        <Text style={{ fontSize: 42, fontWeight: '800', color: colors.navy, letterSpacing: -0.8, marginTop: 6 }}>
          {APP_NAME}
        </Text>
        <Text style={{ fontSize: 15, color: colors.primary, fontWeight: '600', marginTop: 4 }}>
          {tr('welcome.tagline')}
        </Text>
      </View>

      {/* Actions */}
      <View style={{ flex: 1 }} />
      <View style={{ paddingHorizontal: 28, paddingBottom: Math.max(insets.bottom, 16) + 16 }}>
        <Text style={{ color: '#fff', fontSize: 21, fontWeight: '600', textAlign: 'center', lineHeight: 28, marginBottom: 22 }}>
          {tr('welcome.headline')}
        </Text>
        <Button label={tr('welcome.getStarted')} variant="light" size="lg" iconRight="arrow-right" fullWidth onPress={goToAuth} />
        <Text
          onPress={goToAuth}
          suppressHighlighting
          accessibilityRole="button"
          style={{ color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center', paddingVertical: 18 }}
        >
          {tr('welcome.signIn')}
        </Text>
      </View>
    </View>
  );
}
