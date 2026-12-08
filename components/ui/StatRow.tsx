import { useTheme } from '../../lib/theme-context';
import { Text, View } from 'react-native';
import Card from './Card';


export type Stat = { value: string | number; label: string };

// Card with 1–4 statistics separated by hairlines.
export default function StatRow({ stats }: { stats: Stat[] }) {
  const { colors } = useTheme();
  return (
    <Card padding={0}>
      <View style={{ flexDirection: 'row' }}>
        {stats.map((s, i) => (
          <View
            key={s.label}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 14,
              borderLeftWidth: i === 0 ? 0 : 1,
              borderLeftColor: colors.border,
            }}
          >
            <Text style={{ fontSize: 19, fontWeight: '800', color: colors.navy }}>{s.value}</Text>
            <Text style={{ fontSize: 12, color: colors.muted, marginTop: 2 }}>{s.label}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
