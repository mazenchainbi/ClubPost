import { useTheme } from '../../lib/theme-context';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';


export default function ScreenHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  const { type: t } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
      <View style={{ flex: 1, marginRight: 12 }}>
        <Text style={t.title} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[t.subtitle, { marginTop: 2 }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors, type: t } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Text style={t.heading}>{title}</Text>
      {actionLabel && onAction ? (
        <Text onPress={onAction} style={{ color: colors.primary, fontWeight: '600', fontSize: 14 }} suppressHighlighting>
          {actionLabel} →
        </Text>
      ) : null}
    </View>
  );
}
