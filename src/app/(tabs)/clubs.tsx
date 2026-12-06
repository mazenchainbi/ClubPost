import { useState, useEffect, useMemo } from 'react';
import { View, Text, FlatList, Pressable, Modal, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { useStartChat } from '../../../lib/use-start-chat';
import { useFollowerCounts } from '../../../lib/use-follower-counts';
import { colors, radii, shadows } from '../../../lib/theme';
import Avatar from '../../../components/Avatar';
import ClubListItem from '../../../components/ClubListItem';
import Screen from '../../../components/ui/Screen';
import ScreenHeader from '../../../components/ui/ScreenHeader';
import SearchInput from '../../../components/ui/SearchInput';
import Banner from '../../../components/ui/Banner';
import EmptyState from '../../../components/ui/EmptyState';
import Icon from '../../../components/ui/Icon';

type University = { id: number; name: string; avatar_url: string | null };
type Club = { id: number; name: string; description: string | null; avatar_url: string | null };

export default function ClubsScreen() {
  const supabase = useSupabase();
  const router = useRouter();
  const startChat = useStartChat();
  const { followedIds, toggleFollow, myClub } = useApp();

  const [universities, setUniversities] = useState<University[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedUni, setSelectedUni] = useState<University | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [uniSearch, setUniSearch] = useState('');
  const [clubSearch, setClubSearch] = useState('');
  const [loadingUnis, setLoadingUnis] = useState(true);
  const [loadingClubs, setLoadingClubs] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Fetch universities
  useEffect(() => {
    const fetchUnis = async () => {
      setLoadingUnis(true);
      const { data, error } = await supabase
        .from('universities')
        .select('id, name, avatar_url')
        .order('name');
      if (error) setErrorMsg(error.message);
      else setUniversities(data ?? []);
      setLoadingUnis(false);
    };
    fetchUnis();
  }, []);

  // 2. Fetch clubs of the selected university
  useEffect(() => {
    if (!selectedUni) {
      setClubs([]);
      return;
    }
    const fetchClubs = async () => {
      setLoadingClubs(true);
      setErrorMsg(null);
      const { data, error } = await supabase
        .from('clubs')
        .select('id, name, description, avatar_url')
        .eq('university_id', selectedUni.id)
        .eq('status', 'approved');
      if (error) {
        setErrorMsg(error.message);
        setClubs([]);
      } else {
        setClubs(data ?? []);
      }
      setLoadingClubs(false);
    };
    fetchClubs();
  }, [selectedUni]);

  const followerCounts = useFollowerCounts(clubs.map((c) => c.id));

  // Search filters (case-insensitive)
  const filteredUnis = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    return q ? universities.filter((u) => u.name.toLowerCase().includes(q)) : universities;
  }, [universities, uniSearch]);

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return q
      ? clubs.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            (c.description ?? '').toLowerCase().includes(q)
        )
      : clubs;
  }, [clubs, clubSearch]);

  const closeDropdown = () => {
    setDropdownOpen(false);
    setUniSearch('');
  };

  const handlePickUniversity = (uni: University) => {
    setSelectedUni(uni);
    setClubSearch('');
    closeDropdown();
  };

  return (
    <Screen>
      <ScreenHeader title="Discover Clubs" subtitle="Pick a university to see its clubs" />

      {/* ---------- University selector ---------- */}
      <Pressable
        onPress={() => setDropdownOpen(true)}
        disabled={loadingUnis}
        accessibilityRole="button"
        accessibilityLabel="Select a university"
        style={({ pressed }) => [
          {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: pressed ? colors.tint : colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radii.lg,
            paddingHorizontal: 16,
            paddingVertical: 12,
            marginBottom: 14,
          },
          shadows.card,
        ]}
      >
        {loadingUnis ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <>
            <View style={{ marginRight: 12 }}>
              {selectedUni ? (
                <Avatar url={selectedUni.avatar_url} name={selectedUni.name} size={36} shape="rounded" kind="university" />
              ) : (
                <Icon name="university" size={28} color={colors.primary} />
              )}
            </View>
            <Text
              style={{ flex: 1, fontSize: 16, fontWeight: selectedUni ? '700' : '500', color: selectedUni ? colors.navy : colors.muted, paddingVertical: 4 }}
              numberOfLines={1}
            >
              {selectedUni ? selectedUni.name : 'Select a university'}
            </Text>
          </>
        )}
        <Icon name="chevron-down" size={20} color={colors.navy} />
      </Pressable>

      {/* ---------- University picker dialog with search ---------- */}
      <Modal visible={dropdownOpen} transparent animationType="fade" onRequestClose={closeDropdown}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(20,43,89,0.45)', justifyContent: 'flex-start', paddingTop: 96, paddingHorizontal: 24 }} onPress={closeDropdown}>
          <Pressable
            style={{ backgroundColor: colors.surface, borderRadius: radii.xl, paddingTop: 16, paddingBottom: 8, maxHeight: '65%' }}
            onPress={() => {}}
          >
            <View style={{ marginHorizontal: 16, marginBottom: 8 }}>
              <SearchInput value={uniSearch} onChangeText={setUniSearch} placeholder="Search university..." autoFocus flat />
            </View>

            <FlatList
              data={filteredUnis}
              keyExtractor={(item) => item.id.toString()}
              keyboardShouldPersistTaps="handled"
              ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.border, marginHorizontal: 16 }} />}
              renderItem={({ item }) => {
                const isSelected = selectedUni?.id === item.id;
                return (
                  <Pressable
                    onPress={() => handlePickUniversity(item)}
                    style={({ pressed }) => ({
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 20,
                      paddingVertical: 12,
                      backgroundColor: pressed ? colors.tint : 'transparent',
                    })}
                  >
                    <View style={{ marginRight: 12 }}>
                      <Avatar url={item.avatar_url} name={item.name} size={40} shape="rounded" kind="university" />
                    </View>
                    <Text style={{ flex: 1, fontSize: 16, color: isSelected ? colors.primary : colors.navy, fontWeight: isSelected ? '700' : '500' }}>
                      {item.name}
                    </Text>
                    {isSelected && <Icon name="check" size={20} color={colors.primary} />}
                  </Pressable>
                );
              }}
              ListEmptyComponent={
                <Text style={{ textAlign: 'center', color: colors.muted, paddingVertical: 24 }}>No university matches your search.</Text>
              }
            />
          </Pressable>
        </Pressable>
      </Modal>

      {errorMsg && <Banner>{errorMsg}</Banner>}

      {/* ---------- Clubs ---------- */}
      {loadingClubs ? (
        <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 40 }} />
      ) : selectedUni ? (
        <>
          <View style={{ marginBottom: 14 }}>
            <SearchInput value={clubSearch} onChangeText={setClubSearch} placeholder="Search clubs..." />
          </View>

          <FlatList
            data={filteredClubs}
            keyExtractor={(item) => item.id.toString()}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 24 }}
            renderItem={({ item }) => (
              <ClubListItem
                club={item}
                isFollowing={followedIds.includes(item.id)}
                isOwn={myClub?.id === item.id}
                followers={followerCounts ? followerCounts[item.id] ?? 0 : null}
                onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(item.id) } })}
                onToggleFollow={() => toggleFollow(item.id)}
                onMessage={myClub?.id === item.id ? undefined : () => startChat(item.id, item.name)}
              />
            )}
            ListEmptyComponent={
              !errorMsg ? (
                <EmptyState
                  icon="search"
                  message={clubSearch ? 'No club matches your search.' : 'No clubs found for this university yet.'}
                />
              ) : undefined
            }
          />
        </>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', marginBottom: 60 }}>
          <EmptyState icon="university" title="Pick a university" message="Select a university to discover its clubs." />
        </View>
      )}
    </Screen>
  );
}
