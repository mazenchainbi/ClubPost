import { useTheme } from '../../lib/theme-context';
import { Text, View } from 'react-native';
import { radii } from '../../lib/theme';

// Inline message: error (red) or notice (amber).
export default function Banner({ kind = 'error', children }: { kind?: 'error' | 'notice'; children: string }) {
  const { colors } = useTheme();
  const isError = kind === 'error';
  return (
    <View
      style={{
        backgroundColor: isError ? colors.dangerBg : colors.warningBg,
        borderColor: isError ? colors.dangerBorder : colors.warningBorder,
        borderWidth: 1,
        borderRadius: radii.md,
        padding: 14,
        marginBottom: 12,
      }}
    >
      <Text style={{ color: isError ? colors.danger : colors.warningText, fontSize: 13, lineHeight: 19 }}>{children}</Text>
    </View>
  );
}
