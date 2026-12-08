import { useTheme } from '../../lib/theme-context';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Icon, { type IconName } from './Icon';
import { radii } from '../../lib/theme';

type Variant = 'primary' | 'secondary' | 'soft' | 'light' | 'danger';
type Size = 'sm' | 'md' | 'lg';

const SIZES: Record<Size, { padV: number; padH: number; font: number; icon: number }> = {
  sm: { padV: 8, padH: 16, font: 13, icon: 15 },
  md: { padV: 12, padH: 20, font: 15, icon: 18 },
  lg: { padV: 16, padH: 24, font: 16, icon: 20 },
};

export default function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  loading = false,
  disabled = false,
  fullWidth = false,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  iconRight?: IconName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, shadows } = useTheme();
  const s = SIZES[size];
  const [pressed, setPressed] = useState(false);
  const isDisabled = disabled || loading;

  const palette = {
    primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: colors.onPrimary, border: colors.primary },
    secondary: { bg: colors.surface, pressed: colors.tint, fg: colors.primary, border: colors.primary },
    soft: { bg: colors.tint, pressed: colors.tintStrong, fg: colors.primary, border: colors.tint },
    light: { bg: colors.surface, pressed: colors.tint, fg: colors.navy, border: colors.border },
    danger: { bg: colors.dangerBg, pressed: colors.tint, fg: colors.danger, border: colors.dangerBg },
  }[variant];

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        {
          backgroundColor: variant === 'primary' && isDisabled ? colors.disabled : pressed ? palette.pressed : palette.bg,
          borderColor: variant === 'primary' && isDisabled ? colors.disabled : palette.border,
          borderWidth: 1.5,
          borderRadius: radii.pill,
          paddingVertical: s.padV,
          paddingHorizontal: s.padH,
          alignItems: 'center',
          justifyContent: 'center',
          alignSelf: fullWidth ? 'stretch' : 'auto',
          opacity: isDisabled && variant !== 'primary' ? 0.6 : 1,
          transform: [{ scale: pressed ? 0.985 : 1 }],
        },
        variant === 'primary' && !isDisabled ? shadows.card : null,
        style,
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
        {loading ? (
          <ActivityIndicator size="small" color={palette.fg} style={{ marginRight: 8 }} />
        ) : icon ? (
          <View style={{ marginRight: 8 }}>
            <Icon name={icon} size={s.icon} color={palette.fg} />
          </View>
        ) : null}
        <Text style={{ color: palette.fg, fontWeight: '700', fontSize: s.font }} numberOfLines={1}>
          {label}
        </Text>
        {iconRight && !loading ? (
          <View style={{ marginLeft: 8 }}>
            <Icon name={iconRight} size={s.icon} color={palette.fg} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}