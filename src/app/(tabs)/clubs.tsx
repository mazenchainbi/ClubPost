import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import { useStartChat } from '../../../lib/use-start-chat';
import { useFollowerCounts } from '../../../lib/use-follower-counts';
import { colors, radii, shadows } from '../../../lib/theme';
import Avatar from '../../../components/Avatar';
import ClubListItem from '../../../components/ClubListItem';
import UniversityPicker, { type University } from '../../../components/UniversityPicker';
import Screen from '../../../components/ui/Screen';
import ScreenHeader from '../../../components/ui/ScreenHeader';
import SearchInput from '../../../components/ui/SearchInput';
import Banner from '../../../components/ui/Banner';
import EmptyState from '../../../components/ui/EmptyState';
import FadeIn from '../../../components/ui/FadeIn';
import Icon from '../../../components/ui/Icon';
import PressableScale from '../../../components/ui/PressableScale';
import { ClubRowSkeleton } from '../../../components/ui/Skeleton';

type Club = { id: number; name: string; description: string | null; avatar_url: string | null };

export default function ClubsScreen() {
  const supabase = useSupabase();
  const router = useRouter();
  const startChat = useStartChat();
  const { followedIds, toggleFollow, myClub } = useApp();

  const [universities, setUniversities] = useState<University[]>([]);
  const [clubs, setClubs] = useState<Club[]>([]);
  const [selectedUni, setSelectedUni] = useState<University | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [clubSearch, setClubSearch] = useState('');
  const [loadingUnis, setLoadingUnis] = useState(true);
  const [loadingClubs, setLoadingClubs] = useState(false);
  const [unisError, setUnisError] = useState<string | null>(null);
  const [clubsError, setClubsError] = useState<string | null>(null);

  // 1. Universities (retry-able, so a failed load never leaves the selector dead)
  const loadUniversities = useCallback(async () => {
    setLoadingUnis(true);
    setUnisError(null);
    const { data, error } = await supabase.from('universities').select('id, name, avatar_url').order('name');
    if (error) setUnisError(error.message);
    else setUniversities((data ?? []) as University[]);
    setLoadingUnis(false);
  }, [supabase]);

  useEffect(() => {
    loadUniversities();
  }, [loadUniversities]);

  // 2. Clubs of the selected university
  useEffect(() => {
    if (!selectedUni) {
      setClubs([]);
      return;
    }
    let active = true;
    (async () => {
      setLoadingClubs(true);
      setClubsError(null);
      const { data, error } = await supabase
        .from('clubs')
        .select('id, name, description, avatar_url')
        .eq('university_id', selectedUni.id)
        .eq('status', 'approved')
        .order('name');
      if (!active) return;
      if (error) {
        setClubsError(error.message);
        setClubs([]);
      } else {
        setClubs((data ?? []) as Club[]);
      }
      setLoadingClubs(false);
    })();
    return () => {
      active = false;
    };
  }, [selectedUni, supabase]);

  const followerCounts = useFollowerCounts(clubs.map((c) => c.id));

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return q
      ? clubs.filter((c) => c.name.toLowerCase().includes(q) || (c.description ?? '').toLowerCase().includes(q))
      : clubs;
  }, [clubs, clubSearch]);

  const openPicker = () => {
    if (unisError) {
      loadUniversities();
      return;
    }
    setPickerOpen(true);
  };

  const handlePick = (uni: University) => {
    setPickerOpen(false);
    if (uni.id !== selectedUni?.id) {
      setSelectedUni(uni);
      setClubSearch('');
    }
  };

  const selectorLabel = unisError
    ? 'Could not load universities – tap to retry'
    : selectedUni
      ? selectedUni.name
      : 'Select a university';

  return (
    <Screen>
      <ScreenHeader title="Discover Clubs" subtitle="Pick a university to see its clubs" />

      {/* ---------- University selector ---------- */}
      <PressableScale
        onPress={openPicker}
        disabled={loadingUnis}
        accessibilityRole="button"
        accessibilityLabel="Select a university"
        scaleTo={0.985}
        style={[
          {
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radii.lg,
            marginBottom: 16,
          },
          shadows.card,
        ]}
        contentStyle={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: 14,
          paddingVertical: 12,
          minHeight: 68,
          borderRadius: radii.lg - 1,
          backgroundColor: pressed ? colors.tint : 'transparent',
        })}
      >
        {loadingUnis ? (
          <>
            <ActivityIndicator color={colors.primary} style={{ marginRight: 12 }} />
            <Text style={{ flex: 1, fontSize: 16, color: colors.muted }}>Loading universities…</Text>
          </>
        ) : (
          <>
            {/* Logo tile */}
            {selectedUni ? (
              <Avatar url={selectedUni.avatar_url} name={selectedUni.name} size={44} shape="rounded" kind="university" />
            ) : (
              <View
                style={{ width: 44, height: 44, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="university" size={22} color={colors.primary} />
              </View>
            )}

            {/* Label + value, vertically centered against the logo tile */}
            <View style={{ flex: 1, marginLeft: 12, height: 44, justifyContent: 'center' }}>
              <Text
                style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.8, color: colors.mutedLight, includeFontPadding: false }}
              >
                UNIVERSITY
              </Text>
              <Text
                style={{
                  marginTop: 2,
                  fontSize: 16,
                  lineHeight: 21,
                  fontWeight: selectedUni ? '700' : '500',
                  color: unisError ? colors.danger : selectedUni ? colors.navy : colors.muted,
                  includeFontPadding: false,
                }}
                numberOfLines={1}
              >
                {selectorLabel}
              </Text>
            </View>

            {/* Chevron in a soft circle */}
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="chevron-down" size={18} color={colors.primary} />
            </View>
          </>
        )}
      </PressableScale>

      <UniversityPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        universities={universities}
        selectedId={selectedUni?.id}
        onSelect={handlePick}
      />

      {unisError && <Banner>{unisError}</Banner>}
      {clubsError && <Banner>{clubsError}</Banner>}

      {/* ---------- Clubs ---------- */}
      {!selectedUni ? (
        <FadeIn style={{ flex: 1, justifyContent: 'center', marginBottom: 60 }}>
          <EmptyState
            icon="university"
            title="Pick a university"
            message="Select a university to discover its clubs."
            actionLabel="Choose university"
            onAction={openPicker}
          />
        </FadeIn>
      ) : (
        <View style={{ flex: 1 }}>
          <FadeIn style={{ marginBottom: 14 }}>
            <SearchInput value={clubSearch} onChangeText={setClubSearch} placeholder="Search clubs…" />
          </FadeIn>

          <FlatList
            data={loadingClubs ? [] : filteredClubs}
            keyExtractor={(item) => item.id.toString()}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingTop: 2, paddingBottom: 28 }}
            renderItem={({ item, index }) => (
              <FadeIn delay={index < 8 ? index * 45 : 0} offset={index < 8 ? 10 : 0}>
                <ClubListItem
                  club={item}
                  isFollowing={followedIds.includes(item.id)}
                  isOwn={myClub?.id === item.id}
                  followers={followerCounts ? followerCounts[item.id] ?? 0 : null}
                  onPress={() => router.push({ pathname: '/club/[id]', params: { id: String(item.id) } })}
                  onToggleFollow={() => toggleFollow(item.id)}
                  onMessage={myClub?.id === item.id ? undefined : () => startChat(item.id, item.name)}
                />
              </FadeIn>
            )}
            ListEmptyComponent={
              loadingClubs ? (
                <View>
                  <ClubRowSkeleton />
                  <ClubRowSkeleton />
                  <ClubRowSkeleton />
                </View>
              ) : !clubsError ? (
                <EmptyState
                  icon="search"
                  message={clubSearch ? 'No club matches your search.' : 'No clubs found for this university yet.'}
                />
              ) : undefined
            }
          />
        </View>
      )}
    </Screen>
  );
}