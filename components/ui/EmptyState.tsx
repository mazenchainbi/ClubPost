import { useTheme } from '../../lib/theme-context';
import { Text, View } from 'react-native';
import Icon, { type IconName } from './Icon';
import Button from './Button';


export default function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors, type: t } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 12 }}>
      <View
        style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}
      >
        <Icon name={icon} size={30} color={colors.primary} />
      </View>
      {title ? <Text style={[t.heading, { marginBottom: 6, textAlign: 'center' }]}>{title}</Text> : null}
      <Text style={[t.subtitle, { textAlign: 'center', lineHeight: 21 }]}>{message}</Text>
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} style={{ marginTop: 18 }} /> : null}
    </View>
  );
}
