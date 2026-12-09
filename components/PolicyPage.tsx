import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '../lib/theme-context';
import { useLanguage } from '../lib/language-context';
import Screen from './ui/Screen';
import Icon from './ui/Icon';
import type { IconName } from './ui/Icon';

type PolicySection = { heading: string; paragraphs: string[] };

export default function PolicyPage({
  title,
  subtitle,
  icon,
  sections,
  footer,
}: {
  title: string;
  subtitle: string;
  icon: IconName;
  sections: PolicySection[];
  footer?: ReactNode;
}) {
  const { colors, type: t } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();

  return (
    <Screen padded>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.back')} style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Icon name="arrow-left" size={20} color={colors.navy} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={t.heading}>{title}</Text>
          <Text style={t.subtitle}>{subtitle}</Text>
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 18, marginBottom: 18, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginRight: 13 }}>
            <Icon name={icon} size={24} color={colors.primary} />
          </View>
          <Text style={{ flex: 1, color: colors.text, fontSize: 13, lineHeight: 19 }}>{subtitle}</Text>
        </View>

        {sections.map((section) => (
          <View key={section.heading} style={{ marginBottom: 20 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: 8 }}>{section.heading}</Text>
            {section.paragraphs.map((paragraph, index) => (
              <Text key={`${section.heading}-${index}`} style={{ color: colors.muted, fontSize: 13, lineHeight: 21, marginBottom: 7 }}>{paragraph}</Text>
            ))}
          </View>
        ))}
        {footer}
      </ScrollView>
    </Screen>
  );
}
