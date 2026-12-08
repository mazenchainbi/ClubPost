import { useTheme } from '../../lib/theme-context';
import { useEffect, useRef } from 'react';
import { Animated, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Card from './Card';


// Pulsing placeholder block shown while content loads (nicer than a lone spinner).
export function Skeleton({
  width = '100%',
  height = 14,
  radius = 8,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.55)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return <Animated.View style={[{ width, height, borderRadius: radius, backgroundColor: colors.tintStrong, opacity }, style]} />;
}

export function ClubRowSkeleton() {
  return (
    <Card padding={14} style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Skeleton width={56} height={56} radius={17} />
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Skeleton width="60%" height={16} />
          <Skeleton width="90%" height={12} style={{ marginTop: 8 }} />
          <Skeleton width="30%" height={10} style={{ marginTop: 8 }} />
        </View>
        <Skeleton width={84} height={32} radius={16} />
      </View>
    </Card>
  );
}

export function ConversationRowSkeleton() {
  return (
    <Card padding={16} style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Skeleton width={52} height={52} radius={26} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Skeleton width="45%" height={16} />
          <Skeleton width="80%" height={12} style={{ marginTop: 9 }} />
        </View>
      </View>
    </Card>
  );
}

export function PostSkeleton() {
  return (
    <Card padding={16} style={{ marginBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
        <Skeleton width={40} height={40} radius={12} />
        <View style={{ marginLeft: 10, flex: 1 }}>
          <Skeleton width="40%" height={14} />
          <Skeleton width="20%" height={10} style={{ marginTop: 6 }} />
        </View>
      </View>
      <Skeleton height={180} radius={16} />
      <Skeleton width="85%" height={12} style={{ marginTop: 14 }} />
      <Skeleton width="60%" height={12} style={{ marginTop: 8 }} />
    </Card>
  );
}
