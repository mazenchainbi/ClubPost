import { useTheme } from '../../lib/theme-context';
import { useState } from 'react';
import { Text, TextInput, View, type TextInputProps } from 'react-native';
import { radii } from '../../lib/theme';

// Labelled text input with a focus ring, optional hint and character counter.
export default function TextField({
  label,
  hint,
  counter,
  multiline,
  height,
  style,
  onFocus,
  onBlur,
  ...rest
}: TextInputProps & {
  label?: string;
  hint?: string;
  /** Show "n/maxLength" under the field (needs maxLength). */
  counter?: boolean;
  /** Fixed height for multiline fields. */
  height?: number;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ marginBottom: 18 }}>
      {label ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.navy, marginBottom: 8 }}>{label}</Text> : null}
      <TextInput
        {...rest}
        multiline={multiline}
        placeholderTextColor={colors.mutedLight}
        textAlignVertical={multiline ? 'top' : 'center'}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          {
            backgroundColor: colors.surface,
            borderWidth: focused ? 1.5 : 1,
            borderColor: focused ? colors.primary : colors.border,
            borderRadius: radii.lg - 4,
            paddingHorizontal: 16,
            paddingVertical: multiline ? 14 : 13,
            fontSize: 16,
            color: colors.navy,
            height: multiline ? height ?? 120 : undefined,
          },
          style,
        ]}
      />
      {hint || (counter && rest.maxLength) ? (
        <View style={{ flexDirection: 'row', marginTop: 6 }}>
          <Text style={{ flex: 1, fontSize: 12, color: colors.muted, lineHeight: 17 }}>{hint ?? ''}</Text>
          {counter && rest.maxLength ? (
            <Text style={{ fontSize: 12, color: colors.muted }}>
              {(rest.value ?? '').length}/{rest.maxLength}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
