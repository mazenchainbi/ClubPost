import { useTheme } from '../lib/theme-context';
import { useLanguage } from '../lib/language-context';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import Avatar from './Avatar';
import BottomSheet from './ui/BottomSheet';
import Icon from './ui/Icon';
import SearchInput from './ui/SearchInput';


export type University = { id: number; name: string; avatar_url: string | null };

// One row of the list: logo tile, name, and a check (selected) or chevron.
// Plain style objects + our own pressed state (no style callback), so layout can never be lost.
function UniversityRow({ item, selected, onPress }: { item: University; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel={item.name}
      accessibilityState={{ selected }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: pressed ? colors.tintStrong : selected ? colors.tint : colors.surface,
      }}
    >
      <Avatar url={item.avatar_url} name={item.name} size={46} shape="rounded" kind="university" />
      <Text
        style={{
          flex: 1,
          marginLeft: 14,
          fontSize: 16,
          lineHeight: 21,
          fontWeight: selected ? '700' : '600',
          color: selected ? colors.primary : colors.navy,
          includeFontPadding: false,
        }}
        numberOfLines={2}
      >
        {item.name}
      </Text>
      {selected ? (
        <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={14} color={colors.onPrimary} />
        </View>
      ) : (
        <Icon name="chevron-right" size={18} color={colors.mutedLight} />
      )}
    </Pressable>
  );
}

// Searchable university chooser shown as a bottom sheet. Shared by Discover and Register-club.
export default function UniversityPicker({
  visible,
  onClose,
  universities,
  selectedId,
  onSelect,
  loading = false,
}: {
  visible: boolean;
  onClose: () => void;
  universities: University[];
  selectedId?: number | null;
  onSelect: (uni: University) => void;
  loading?: boolean;
}) {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? universities.filter((u) => u.name.toLowerCase().includes(q)) : universities;
  }, [universities, query]);

  return (
    <BottomSheet visible={visible} onClose={onClose} title={tr('university.choose')}>
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <SearchInput value={query} onChangeText={setQuery} placeholder={tr('university.search')} flat />
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={filtered}
          style={{ flex: 1 }}
          keyExtractor={(item) => item.id.toString()}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12 }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListHeaderComponent={
            filtered.length > 0 ? (
              <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 0.6, color: colors.mutedLight, marginBottom: 10, marginLeft: 4 }}>
                {filtered.length} {tr('clubs.universityLabel')}
              </Text>
            ) : undefined
          }
          renderItem={({ item }) => (
            <UniversityRow item={item} selected={selectedId === item.id} onPress={() => onSelect(item)} />
          )}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: colors.muted, paddingVertical: 28 }}>
              {universities.length === 0 ? tr('university.noneAvailable') : tr('university.noResults')}
            </Text>
          }
        />
      )}
    </BottomSheet>
  );
}