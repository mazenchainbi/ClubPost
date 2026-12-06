import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import Avatar from './Avatar';
import BottomSheet from './ui/BottomSheet';
import Icon from './ui/Icon';
import SearchInput from './ui/SearchInput';
import { colors } from '../lib/theme';

export type University = { id: number; name: string; avatar_url: string | null };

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
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!visible) setQuery('');
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? universities.filter((u) => u.name.toLowerCase().includes(q)) : universities;
  }, [universities, query]);

  return (
    <BottomSheet visible={visible} onClose={onClose} title="Choose your university">
      <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
        <SearchInput value={query} onChangeText={setQuery} placeholder="Search university…" flat />
      </View>

      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={filtered}
          style={{ flex: 1 }}
          keyExtractor={(item) => item.id.toString()}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 8 }}
          ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 76, marginRight: 16 }} />}
          renderItem={({ item }) => {
            const selected = selectedId === item.id;
            return (
              <Pressable
                onPress={() => onSelect(item)}
                accessibilityRole="button"
                accessibilityLabel={item.name}
                accessibilityState={{ selected }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  paddingHorizontal: 20,
                  paddingVertical: 12,
                  backgroundColor: pressed ? colors.tintStrong : selected ? colors.tint : 'transparent',
                })}
              >
                <View style={{ marginRight: 14 }}>
                  <Avatar url={item.avatar_url} name={item.name} size={40} shape="rounded" kind="university" />
                </View>
                <Text
                  style={{ flex: 1, fontSize: 16, color: selected ? colors.primary : colors.navy, fontWeight: selected ? '700' : '500' }}
                  numberOfLines={2}
                >
                  {item.name}
                </Text>
                {selected && <Icon name="check" size={20} color={colors.primary} />}
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: colors.muted, paddingVertical: 28 }}>
              {universities.length === 0 ? 'No universities available yet.' : 'No university matches your search.'}
            </Text>
          }
        />
      )}
    </BottomSheet>
  );
}
