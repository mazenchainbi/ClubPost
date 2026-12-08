import { useTheme } from '../lib/theme-context';
import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { images } from '../lib/images';
import { colorForName } from '../lib/theme';
import Icon from './ui/Icon';

// Avatar: remote image → bundled default (assets/images/avatars) → colored letter.
// Never depends on any image existing.
export default function Avatar({
  url,
  name,
  size = 44,
  kind = 'club',
  shape = 'circle',
  ring,
}: {
  url?: string | null;
  name: string;
  size?: number;
  kind?: 'club' | 'user' | 'university';
  shape?: 'circle' | 'rounded';
  ring?: string; // optional ring color
}) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const radius = shape === 'circle' ? size / 2 : Math.round(size * 0.3);
  const ringStyle = ring ? { borderWidth: 2, borderColor: ring } : null;
  const isUni = kind === 'university';
  const uniFrame = isUni ? { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border } : null;
  const bundled = kind === 'user' ? images.avatars.user : kind === 'club' ? images.avatars.club : null;

  if (url && !failed) {
    return (
      <Image
        source={{ uri: url }}
        onError={() => setFailed(true)}
        resizeMode={isUni ? 'contain' : 'cover'}
        style={[{ width: size, height: size, borderRadius: radius, backgroundColor: colors.tintStrong }, uniFrame, ringStyle]}
      />
    );
  }

  if (bundled) {
    return (
      <Image
        source={bundled}
        style={[{ width: size, height: size, borderRadius: radius, backgroundColor: colors.tintStrong }, ringStyle]}
      />
    );
  }

  if (kind === 'university') {
    return (
      <View
        style={[
          { width: size, height: size, borderRadius: radius, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
          ringStyle,
        ]}
      >
        <Icon name="university" size={size * 0.56} color={colors.primary} />
      </View>
    );
  }

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          // users get the brand blue so the tab-bar and profile avatars always match
          backgroundColor: kind === 'user' ? colors.primary : colorForName(name || '?'),
          alignItems: 'center',
          justifyContent: 'center',
        },
        ringStyle,
      ]}
    >
      <Text style={{ color: kind === 'user' ? colors.onPrimary : '#fff', fontWeight: '700', fontSize: size * 0.42 }}>
        {name?.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}