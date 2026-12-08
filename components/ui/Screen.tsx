import { useTheme } from '../../lib/theme-context';
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SCREEN_PADDING } from '../../lib/theme';

// Standard screen container: background + status-bar safe area + horizontal padding.
export default function Screen({
  children,
  padded = true,
  safeTop = true,
  style,
}: {
  children: ReactNode;
  padded?: boolean;
  safeTop?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        {
          flex: 1,
          backgroundColor: colors.bg,
          paddingTop: safeTop ? insets.top + 12 : 0,
          paddingHorizontal: padded ? SCREEN_PADDING : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
