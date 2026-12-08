import { useTheme } from '../../lib/theme-context';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import PressableScale from './PressableScale';
import { radii } from '../../lib/theme';

// White rounded card with subtle border + soft shadow. Pressable (with a smooth press) when onPress is given.
export default function Card({
  children,
  onPress,
  padding = 16,
  style,
}: {
  children: ReactNode;
  onPress?: () => void;
  padding?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, shadows } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  };

  if (onPress) {
    return (
      <PressableScale
        onPress={onPress}
        scaleTo={0.985}
        style={[base, style]}
        contentStyle={({ pressed }) => ({
          padding,
          borderRadius: radii.lg - 1,
          backgroundColor: pressed ? colors.tint : 'transparent',
        })}
      >
        {children}
      </PressableScale>
    );
  }
  return <View style={[base, { padding }, style]}>{children}</View>;
}
