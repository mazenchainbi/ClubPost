import { useTheme } from '../../lib/theme-context';
import { Pressable, TextInput, View } from 'react-native';
import Icon from './Icon';
import { radii } from '../../lib/theme';

export default function SearchInput({
  value,
  onChangeText,
  placeholder = 'Search…',
  autoFocus,
  flat = false,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  flat?: boolean; // no shadow (used inside modals)
}) {
  const { colors, shadows } = useTheme();
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: flat ? colors.bg : colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radii.lg,
          paddingHorizontal: 14,
        },
        flat ? null : shadows.card,
      ]}
    >
      <Icon name="search" size={19} color={colors.mutedLight} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedLight}
        autoFocus={autoFocus}
        autoCorrect={false}
        style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, fontSize: 15, color: colors.text }}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel="Clear search">
          <Icon name="x" size={17} color={colors.mutedLight} />
        </Pressable>
      )}
    </View>
  );
}
