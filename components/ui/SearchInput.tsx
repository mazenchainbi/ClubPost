import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import { Pressable, TextInput, View } from 'react-native';
import Icon from './Icon';
import { radii } from '../../lib/theme';

export default function SearchInput({
  value,
  onChangeText,
  placeholder,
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
  const { t: tr } = useLanguage();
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
        placeholder={placeholder ?? tr('common.search')}
        placeholderTextColor={colors.mutedLight}
        autoFocus={autoFocus}
        autoCorrect={false}
        style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 10, fontSize: 15, color: colors.text }}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityLabel={tr('common.clearSearch')}>
          <Icon name="x" size={17} color={colors.mutedLight} />
        </Pressable>
      )}
    </View>
  );
}
