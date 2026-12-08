import { useTheme } from '../../lib/theme-context';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Icon, { type IconName } from './Icon';


// Round icon button. variant: 'white' (on images/headers), 'primary' (filled blue), 'soft' (tinted)
export default function IconButton({
  icon,
  onPress,
  label,
  size = 40,
  variant = 'white',
  disabled = false,
  style,
}: {
  icon: IconName;
  onPress?: () => void;
  label: string;
  size?: number;
  variant?: 'white' | 'primary' | 'soft';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, shadows } = useTheme();
  const bg = variant === 'primary' ? colors.primary : variant === 'soft' ? colors.tint : colors.surface;
  const fg = variant === 'primary' ? colors.onPrimary : variant === 'soft' ? colors.primary : colors.navy;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.8 : disabled ? 0.5 : 1,
        },
        variant !== 'soft' ? shadows.card : null,
        style,
      ]}
    >
      <Icon name={icon} size={size * 0.48} color={fg} />
    </Pressable>
  );
}
