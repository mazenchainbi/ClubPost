import { View, Text } from 'react-native';

import { useLanguage } from '../../lib/language-context';
import { useTheme } from '../../lib/theme-context';
import Icon from '../ui/Icon';
import type { LiveLocationPoint } from '../../lib/live-location';

type Props = {
  sessionId: string;
  ownLocation: LiveLocationPoint;
  peerLocation: LiveLocationPoint | null;
};

/** Browser fallback. The MapLibre Native SDK is only available on Android/iOS. */
export default function LiveLocationMap(_props: Props) {
  const { colors, shadows } = useTheme();
  const { t: tr } = useLanguage();

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: colors.surfaceAlt,
      }}
    >
      <View
        style={{
          width: 88,
          height: 88,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 28,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          ...shadows.card,
        }}
      >
        <Icon name="map-pin" size={38} color={colors.primary} />
      </View>
      <Text
        style={{
          marginTop: 20,
          maxWidth: 360,
          color: colors.navy,
          fontSize: 17,
          lineHeight: 24,
          fontWeight: '800',
          textAlign: 'center',
        }}
      >
        {tr('liveLocation.mapMobileOnly')}
      </Text>
      <Text
        style={{
          marginTop: 8,
          maxWidth: 360,
          color: colors.muted,
          fontSize: 13,
          lineHeight: 20,
          textAlign: 'center',
        }}
      >
        {tr('liveLocation.mapMobileOnlyHint')}
      </Text>
    </View>
  );
}
