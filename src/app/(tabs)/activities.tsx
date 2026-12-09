import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import Screen from '../../../components/ui/Screen';
import UnderlineTabs from '../../../components/ui/UnderlineTabs';
import Icon from '../../../components/ui/Icon';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Avatar from '../../../components/Avatar';

type ActivityTab = 'achievements' | 'build' | 'events';

type UserAchievement = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  project_url: string | null;
  owner_name: string | null;
  owner_avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

type EventCategory = 'project' | 'workshop' | 'meetup' | 'football' | 'other';


type CollabProject = {
  id: string;
  owner_id: string;
  owner_name: string;
  owner_avatar_url: string | null;
  title: string;
  description: string;
  project_url: string | null;
  required_roles: string[];
  skills: string[];
  max_members: number;
  member_count: number;
  status: 'recruiting' | 'paused' | 'completed' | 'cancelled';
  is_member: boolean;
  application_status: 'pending' | 'accepted' | 'rejected' | 'withdrawn' | null;
  created_at: string;
};

type CampusEvent = {
  id: string;
  creator_id: string;
  creator_name: string;
  creator_avatar_url: string | null;
  title: string;
  description: string;
  category: EventCategory;
  schedule: string | null;
  location: string | null;
  max_participants: number;
  participant_count: number;
  joined_by_me: boolean;
  created_at: string;
};

function openProject(url: string, onError: () => void) {
  Linking.openURL(url).catch(onError);
}

function AchievementCard({
  item,
  onEdit,
  onDelete,
}: {
  item: UserAchievement;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors, shadows } = useTheme();
  const { t: tr, language } = useLanguage();

  return (
    <Card padding={16} style={{ marginBottom: 12, ...shadows.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: colors.tint,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 12,
          }}
        >
          <Icon name="code" size={22} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
          <Text style={{ color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: '800' }}>{item.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 11, marginTop: 4 }}>
            {tr('activities.added', { date: new Date(item.created_at).toLocaleDateString(language) })}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
          <Pressable
            onPress={onEdit}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('activities.editTitle', { title: item.title })}
            style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 5 }}
          >
            <Icon name="edit" size={16} color={colors.primary} />
          </Pressable>
          <Pressable
            onPress={onDelete}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('activities.deleteLabel', { title: item.title })}
            style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="trash" size={16} color={colors.danger} />
          </Pressable>
        </View>
      </View>

      {item.description ? (
        <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 13 }}>{item.description}</Text>
      ) : null}

      {item.project_url ? (
        <Pressable
          onPress={() => openProject(item.project_url!, () => Alert.alert(tr('common.openLinkFailed'), tr('common.openLinkHint')))}
          accessibilityRole="link"
          accessibilityLabel={tr('activities.viewProject')}
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 14,
            paddingHorizontal: 12,
            paddingVertical: 9,
            borderRadius: 999,
            backgroundColor: colors.tint,
          }}
        >
          <Icon name="external-link" size={15} color={colors.primary} />
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginLeft: 7 }}>{tr('activities.viewProject')}</Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

function EventCard({
  event,
  currentUserId,
  busy,
  onJoin,
  onLeave,
  onCancel,
  onOpenChat,
  openingChat,
}: {
  event: CampusEvent;
  currentUserId: string;
  busy: boolean;
  openingChat: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onCancel: () => void;
  onOpenChat: () => void;
}) {
  const { colors, shadows } = useTheme();
  const { t: tr } = useLanguage();
  const isHost = event.creator_id === currentUserId;
  const isFull = event.participant_count >= event.max_participants;
  const categoryLabels: Record<EventCategory, string> = {
    project: tr('activities.eventProject'),
    workshop: tr('activities.eventWorkshop'),
    meetup: tr('activities.eventMeetup'),
    football: tr('activities.eventFootball'),
    other: tr('activities.eventOther'),
  };
  const categoryIcons: Record<EventCategory, 'code' | 'book-open' | 'users' | 'activity' | 'calendar'> = {
    project: 'code',
    workshop: 'book-open',
    meetup: 'users',
    football: 'activity',
    other: 'calendar',
  };

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        marginBottom: 12,
        ...shadows.card,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
          <Icon name={categoryIcons[event.category]} size={19} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>{categoryLabels[event.category].toUpperCase()}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
            <Avatar url={event.creator_avatar_url} name={event.creator_name || tr('common.student')} size={18} kind="user" />
            <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 6, flex: 1 }} numberOfLines={1}>
              {tr('activities.eventBy', { name: event.creator_name || tr('common.student') })}
            </Text>
          </View>
        </View>
        {isHost ? (
          <Pressable
            onPress={onCancel}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('activities.eventCancel')}
            style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="trash" size={17} color={colors.danger} />
          </Pressable>
        ) : null}
      </View>

      <Text style={{ color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '800', marginTop: 13 }}>{event.title}</Text>
      <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21, marginTop: 7 }}>{event.description}</Text>

      {event.schedule || event.location ? (
        <View style={{ marginTop: 12, gap: 7 }}>
          {event.schedule ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon name="calendar" size={15} color={colors.muted} />
              <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 7, flex: 1 }}>{event.schedule}</Text>
            </View>
          ) : null}
          {event.location ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon name="map-pin" size={15} color={colors.muted} />
              <Text style={{ color: colors.muted, fontSize: 12, marginLeft: 7, flex: 1 }}>{event.location}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 14 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
          <Icon name="users" size={17} color={colors.muted} />
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700', marginLeft: 7, flexShrink: 1 }}>
            {tr('activities.eventParticipants', { count: event.participant_count, capacity: event.max_participants })}
          </Text>
        </View>
        {isHost ? (
          <View style={{ minHeight: 40, paddingHorizontal: 13, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>{tr('activities.eventHost')}</Text>
          </View>
        ) : event.joined_by_me ? (
          <Pressable onPress={onLeave} disabled={busy} style={{ minHeight: 40, minWidth: 110, paddingHorizontal: 14, borderRadius: 13, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center' }}>
            {busy ? <ActivityIndicator size="small" color={colors.danger} /> : <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '800' }}>{tr('activities.eventLeave')}</Text>}
          </Pressable>
        ) : (
          <Pressable
            onPress={onJoin}
            disabled={busy || isFull}
            style={{ minHeight: 40, minWidth: 110, paddingHorizontal: 14, borderRadius: 13, backgroundColor: isFull ? colors.surfaceAlt : colors.primary, borderWidth: isFull ? 1 : 0, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}
          >
            {busy ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Text style={{ color: isFull ? colors.muted : colors.onPrimary, fontSize: 13, fontWeight: '800' }}>{isFull ? tr('activities.eventFull') : tr('activities.eventJoin')}</Text>}
          </Pressable>
        )}
      </View>

      {event.joined_by_me ? (
        <Pressable
          onPress={onOpenChat}
          disabled={openingChat}
          style={{ minHeight: 43, marginTop: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.tint, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', opacity: openingChat ? 0.65 : 1 }}
        >
          {openingChat ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name="message" size={16} color={colors.primary} />}
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800', marginLeft: 8 }}>{tr('groupChat.open')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}


function ProjectCard({ project, onPress }: { project: CollabProject; onPress: () => void }) {
  const { colors, shadows } = useTheme();
  const { t: tr } = useLanguage();
  const full = project.member_count >= project.max_members;
  const recruiting = project.status === 'recruiting' && !full;
  const statusLabel = project.status === 'completed'
    ? tr('projects.completed')
    : project.status === 'paused'
      ? tr('projects.paused')
      : full
        ? tr('projects.full')
        : tr('projects.recruiting');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tr('projects.openProject', { title: project.title })}
      style={{
        backgroundColor: colors.surface,
        borderRadius: 19,
        borderWidth: 1,
        borderColor: colors.border,
        padding: 16,
        marginBottom: 12,
        ...shadows.card,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 10 }}>
          <Icon name="code" size={21} color={colors.primary} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: '900' }} numberOfLines={2}>{project.title}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
            <Avatar url={project.owner_avatar_url} name={project.owner_name} size={17} kind="user" />
            <Text style={{ color: colors.muted, fontSize: 11, marginLeft: 6, flex: 1 }} numberOfLines={1}>
              {tr('projects.createdBy', { name: project.owner_name || tr('common.student') })}
            </Text>
          </View>
        </View>
        <View style={{ marginLeft: 8, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999, backgroundColor: recruiting ? colors.tint : colors.surfaceAlt }}>
          <Text style={{ color: recruiting ? colors.primary : colors.muted, fontSize: 10, fontWeight: '800' }}>{statusLabel}</Text>
        </View>
      </View>

      <Text style={{ color: colors.text, fontSize: 13, lineHeight: 20, marginTop: 12 }} numberOfLines={3}>{project.description}</Text>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
        {project.required_roles.slice(0, 3).map((role) => (
          <View key={role} style={{ backgroundColor: colors.tint, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999 }}>
            <Text style={{ color: colors.primary, fontSize: 10, fontWeight: '800' }}>{role}</Text>
          </View>
        ))}
        {project.required_roles.length > 3 ? (
          <View style={{ backgroundColor: colors.surfaceAlt, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 999 }}>
            <Text style={{ color: colors.muted, fontSize: 10, fontWeight: '800' }}>+{project.required_roles.length - 3}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 13 }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Icon name="users" size={16} color={colors.muted} />
          <Text style={{ color: colors.text, fontSize: 12, fontWeight: '800', marginLeft: 7 }}>
            {tr('projects.teamSize', { count: project.member_count, capacity: project.max_members })}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800', marginRight: 4 }}>{tr('projects.viewProject')}</Text>
          <Icon name="chevron-right" size={16} color={colors.primary} />
        </View>
      </View>
    </Pressable>
  );
}

function CreateProjectAction({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 13, backgroundColor: colors.primary }}
    >
      <Icon name="plus" size={15} color={colors.onPrimary} />
      <Text style={{ color: colors.onPrimary, fontSize: 12, fontWeight: '800', marginLeft: 5 }}>{label}</Text>
    </Pressable>
  );
}

function CreateEventAction({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13, borderRadius: 13, backgroundColor: colors.primary }}
    >
      <Icon name="plus" size={15} color={colors.onPrimary} />
      <Text style={{ color: colors.onPrimary, fontSize: 12, fontWeight: '800', marginLeft: 5 }}>{label}</Text>
    </Pressable>
  );
}

export default function ActivitiesScreen() {
  const { colors, type: t } = useTheme();
  const { t: tr } = useLanguage();
  const supabase = useSupabase();
  const { user } = useUser();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActivityTab>('achievements');
  const [items, setItems] = useState<UserAchievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [projects, setProjects] = useState<CollabProject[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsRefreshing, setProjectsRefreshing] = useState(false);
  const [projectsError, setProjectsError] = useState<string | null>(null);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsRefreshing, setEventsRefreshing] = useState(false);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [openingGroupEventId, setOpeningGroupEventId] = useState<string | null>(null);

  const loadAchievements = useCallback(async () => {
    if (!user?.id) {
      setItems([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('user_achievements')
      .select('id, owner_id, title, description, project_url, owner_name, owner_avatar_url, created_at, updated_at')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (error) throw error;
    setItems((data ?? []) as UserAchievement[]);
    setErrorMessage(null);
    setLoading(false);
  }, [supabase, user?.id]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadAchievements().catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : tr('activities.loadFailed'));
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }, [loadAchievements])
  );

  const fetchEvents = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_events');
    if (error) throw error;
    return (data ?? []) as CampusEvent[];
  }, [supabase]);

  const fetchProjects = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_collab_projects');
    if (error) throw error;
    return (data ?? []) as CollabProject[];
  }, [supabase]);

  useFocusEffect(
    useCallback(() => {
      if (activeTab !== 'build') return undefined;
      let mounted = true;
      setProjectsLoading(true);
      fetchProjects()
        .then((rows) => {
          if (!mounted) return;
          setProjects(rows);
          setProjectsError(null);
        })
        .catch((error: unknown) => {
          if (!mounted) return;
          setProjectsError(error instanceof Error ? error.message : tr('projects.loadFailed'));
        })
        .finally(() => {
          if (mounted) setProjectsLoading(false);
        });
      return () => { mounted = false; };
    }, [activeTab, fetchProjects, tr])
  );

  const refreshProjects = useCallback(async () => {
    setProjectsRefreshing(true);
    try {
      setProjects(await fetchProjects());
      setProjectsError(null);
    } catch (error: unknown) {
      setProjectsError(error instanceof Error ? error.message : tr('projects.loadFailed'));
    } finally {
      setProjectsRefreshing(false);
    }
  }, [fetchProjects, tr]);

  useFocusEffect(
    useCallback(() => {
      if (activeTab !== 'events') return undefined;
      let mounted = true;
      setEventsLoading(true);
      fetchEvents()
        .then((rows) => {
          if (!mounted) return;
          setEvents(rows);
          setEventsError(null);
        })
        .catch((error: unknown) => {
          if (!mounted) return;
          setEventsError(error instanceof Error ? error.message : tr('activities.eventsLoadFailed'));
        })
        .finally(() => {
          if (mounted) setEventsLoading(false);
        });
      return () => { mounted = false; };
    }, [activeTab, fetchEvents, tr])
  );

  const refreshEvents = useCallback(async () => {
    setEventsRefreshing(true);
    try {
      setEvents(await fetchEvents());
      setEventsError(null);
    } catch (error: unknown) {
      setEventsError(error instanceof Error ? error.message : tr('activities.eventsLoadFailed'));
    } finally {
      setEventsRefreshing(false);
    }
  }, [fetchEvents, tr]);

  const joinEvent = useCallback(async (event: CampusEvent) => {
    if (!user?.id || busyEventId) return;
    setBusyEventId(event.id);
    try {
      const { data, error } = await supabase.rpc('join_event', { p_event_id: event.id });
      if (error) throw error;
      const result = data as { status?: string; participant_count?: number } | null;
      if (result?.status === 'full') {
        Alert.alert(tr('activities.eventFull'), tr('activities.eventFullMessage'));
        await refreshEvents();
        return;
      }
      setEvents((current) => current.map((item) => item.id === event.id ? {
        ...item,
        joined_by_me: true,
        participant_count: result?.participant_count ?? item.participant_count,
      } : item));
    } catch (error: unknown) {
      Alert.alert(tr('common.error'), error instanceof Error ? error.message : tr('activities.eventJoinFailed'));
    } finally {
      setBusyEventId(null);
    }
  }, [busyEventId, refreshEvents, supabase, tr, user?.id]);

  const leaveEvent = useCallback(async (event: CampusEvent) => {
    if (!user?.id || busyEventId) return;
    setBusyEventId(event.id);
    try {
      const { data, error } = await supabase.rpc('leave_event', { p_event_id: event.id });
      if (error) throw error;
      const result = data as { status?: string; participant_count?: number } | null;
      setEvents((current) => current.map((item) => item.id === event.id ? {
        ...item,
        joined_by_me: false,
        participant_count: result?.participant_count ?? Math.max(0, item.participant_count - 1),
      } : item));
    } catch (error: unknown) {
      Alert.alert(tr('common.error'), error instanceof Error ? error.message : tr('activities.eventLeaveFailed'));
    } finally {
      setBusyEventId(null);
    }
  }, [busyEventId, supabase, tr, user?.id]);

  const openEventGroupChat = useCallback(async (event: CampusEvent) => {
    if (!event.joined_by_me || openingGroupEventId) return;
    setOpeningGroupEventId(event.id);
    try {
      const { data, error } = await supabase.rpc('get_activity_group_chat_id', {
        p_group_type: 'event',
        p_source_id: event.id,
      });
      if (error) throw error;
      const groupId = typeof data === 'string' ? data : null;
      if (!groupId) throw new Error(tr('groupChat.openFailed'));
      router.push({ pathname: '/group-chat/[groupId]', params: { groupId } });
    } catch (error: unknown) {
      Alert.alert(tr('common.error'), error instanceof Error ? error.message : tr('groupChat.openFailed'));
    } finally {
      setOpeningGroupEventId(null);
    }
  }, [openingGroupEventId, router, supabase, tr]);

  const cancelEvent = (event: CampusEvent) => {
    Alert.alert(tr('activities.eventCancel'), tr('activities.eventCancelConfirm'), [
      { text: tr('common.cancel'), style: 'cancel' },
      {
        text: tr('activities.eventCancel'),
        style: 'destructive',
        onPress: async () => {
          if (!user?.id || busyEventId) return;
          setBusyEventId(event.id);
          try {
            const { data, error } = await supabase
              .from('events')
              .delete()
              .eq('id', event.id)
              .eq('creator_id', user.id)
              .select('id')
              .maybeSingle();

            if (error) throw error;
            if (!data) throw new Error(tr('activities.eventCancelFailed'));
            setEvents((current) => current.filter((item) => item.id !== event.id));
          } catch (error: unknown) {
            Alert.alert(
              tr('common.error'),
              error instanceof Error ? error.message : tr('activities.eventCancelFailed'),
            );
          } finally {
            setBusyEventId(null);
          }
        },
      },
    ]);
  };

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadAchievements();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('activities.refreshFailed'));
    } finally {
      setRefreshing(false);
    }
  }, [loadAchievements]);

  const deleteAchievement = (item: UserAchievement) => {
    Alert.alert(tr('activities.deleteTitle'), tr('activities.deleteConfirm', { title: item.title }), [
      { text: tr('common.cancel'), style: 'cancel' },
      {
        text: tr('common.delete'),
        style: 'destructive',
        onPress: async () => {
          const { data, error } = await supabase
            .from('user_achievements')
            .delete()
            .eq('id', item.id)
            .eq('owner_id', user?.id ?? '')
            .select('id')
            .maybeSingle();
          if (error || !data) {
            Alert.alert(tr('common.error'), error?.message ?? tr('activities.loadFailed'));
            return;
          }
          setItems((current) => current.filter((entry) => entry.id !== item.id));
        },
      },
    ]);
  };

  const displayName = user?.fullName || user?.username || tr('common.student');

  return (
    <Screen padded style={{ backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
        <View style={{ flex: 1, minWidth: 0, marginRight: 10 }}>
          <Text style={{ color: colors.text, fontSize: 27, lineHeight: 33, fontWeight: '900' }} numberOfLines={1}>{tr('nav.activities')}</Text>
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>{tr('activities.subtitle')}</Text>
        </View>
        {activeTab === 'achievements' ? (
          <Button label={tr('common.add')} icon="plus" size="sm" onPress={() => router.push('/achievement-editor')} />
        ) : activeTab === 'build' ? (
          <CreateProjectAction label={tr('projects.create')} onPress={() => router.push('/create-project')} />
        ) : (
          <CreateEventAction label={tr('activities.createEvent')} onPress={() => router.push('/create-event')} />
        )}
      </View>

      <UnderlineTabs
        tabs={[
          { key: 'achievements', label: tr('activities.achievements') },
          { key: 'build', label: tr('activities.buildTogether') },
          { key: 'events', label: tr('activities.events') },
        ]}
        value={activeTab}
        onChange={setActiveTab}
      />

      {activeTab === 'achievements' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 18, paddingBottom: 112, flexGrow: 1 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} colors={[colors.primary]} />
          }
        >
          <View
            style={{
              padding: 17,
              borderRadius: 20,
              backgroundColor: colors.tint,
              borderWidth: 1,
              borderColor: colors.border,
              marginBottom: 18,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Avatar url={user?.imageUrl} name={displayName} size={46} kind="user" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={{ color: colors.text, fontSize: 16, fontWeight: '800' }}>{tr('activities.yourAchievements')}</Text>
                <Text style={{ color: colors.muted, fontSize: 12, marginTop: 3 }}>
                  {tr('activities.sharedCount', { count: items.length })}
                </Text>
              </View>
            </View>
          </View>

          {loading ? (
            <View style={{ paddingVertical: 42, alignItems: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={[t.subtitle, { marginTop: 10 }]}>{tr('activities.loadingAchievements')}</Text>
            </View>
          ) : errorMessage ? (
            <View style={{ alignItems: 'center', paddingVertical: 24 }}>
              <Icon name="refresh-cw" size={26} color={colors.danger} />
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: 10 }}>{tr('activities.loadFailed')}</Text>
              <Text style={[t.subtitle, { textAlign: 'center', marginTop: 5 }]}>{errorMessage}</Text>
              <Button label={tr('common.tryAgain')} onPress={refresh} size="sm" style={{ marginTop: 14 }} />
            </View>
          ) : items.length === 0 ? (
            <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingVertical: 34 }}>
              <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 17 }}>
                <Icon name="trophy" size={34} color={colors.primary} />
              </View>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>{tr('activities.showcaseTitle')}</Text>
              <Text style={[t.subtitle, { textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 290 }]}>
                {tr('activities.showcaseHint')}
              </Text>
              <Button label={tr('activities.addFirst')} icon="plus" onPress={() => router.push('/achievement-editor')} style={{ marginTop: 18 }} />
            </View>
          ) : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={t.heading}>{tr('activities.yourWork')}</Text>
                <Pressable
                  onPress={() => router.push({ pathname: '/member/[id]', params: { id: user?.id ?? '', name: displayName, avatarUrl: user?.imageUrl ?? '' } })}
                  accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5 }}
                >
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '700', marginRight: 4 }}>{tr('activities.previewProfile')}</Text>
                  <Icon name="chevron-right" size={16} color={colors.primary} />
                </Pressable>
              </View>
              {items.map((item) => (
                <AchievementCard
                  key={item.id}
                  item={item}
                  onEdit={() => router.push({ pathname: '/achievement-editor', params: { id: item.id } })}
                  onDelete={() => deleteAchievement(item)}
                />
              ))}
            </>
          )}
        </ScrollView>
      ) : activeTab === 'build' ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: 14, paddingBottom: 112 }}
          refreshControl={
            <RefreshControl refreshing={projectsRefreshing} onRefresh={refreshProjects} tintColor={colors.primary} colors={[colors.primary]} />
          }
        >
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 }}>{tr('projects.intro')}</Text>
          {projectsLoading ? (
            <View style={{ flex: 1, paddingVertical: 48, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={{ color: colors.muted, marginTop: 10 }}>{tr('projects.loading')}</Text>
            </View>
          ) : projectsError ? (
            <View style={{ alignItems: 'center', paddingVertical: 28 }}>
              <Icon name="refresh-cw" size={26} color={colors.danger} />
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: 10 }}>{tr('projects.loadFailed')}</Text>
              <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 5, lineHeight: 20 }}>{projectsError}</Text>
              <Button label={tr('common.tryAgain')} onPress={refreshProjects} size="sm" style={{ marginTop: 14 }} />
            </View>
          ) : projects.length === 0 ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 44 }}>
              <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 17 }}>
                <Icon name="code" size={34} color={colors.primary} />
              </View>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>{tr('projects.emptyTitle')}</Text>
              <Text style={{ color: colors.muted, textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 300 }}>{tr('projects.emptyHint')}</Text>
              <View style={{ marginTop: 18 }}><CreateProjectAction label={tr('projects.create')} onPress={() => router.push('/create-project')} /></View>
            </View>
          ) : (
            <View>
              {projects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  onPress={() => router.push({ pathname: '/project/[id]', params: { id: project.id } })}
                />
              ))}
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingTop: 14, paddingBottom: 112 }}
          refreshControl={
            <RefreshControl refreshing={eventsRefreshing} onRefresh={refreshEvents} tintColor={colors.primary} colors={[colors.primary]} />
          }
        >
          <Text style={{ color: colors.muted, fontSize: 13, lineHeight: 20, marginBottom: 16 }}>{tr('activities.eventsIntro')}</Text>
          {eventsLoading ? (
            <View style={{ flex: 1, paddingVertical: 48, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={{ color: colors.muted, marginTop: 10 }}>{tr('activities.loadingEvents')}</Text>
            </View>
          ) : eventsError ? (
            <View style={{ alignItems: 'center', paddingVertical: 28 }}>
              <Icon name="refresh-cw" size={26} color={colors.danger} />
              <Text style={{ color: colors.text, fontWeight: '700', marginTop: 10 }}>{tr('activities.eventsLoadFailed')}</Text>
              <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 5, lineHeight: 20 }}>{eventsError}</Text>
              <Button label={tr('common.tryAgain')} onPress={refreshEvents} size="sm" style={{ marginTop: 14 }} />
            </View>
          ) : events.length === 0 ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 44 }}>
              <View style={{ width: 76, height: 76, borderRadius: 25, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 17 }}>
                <Icon name="calendar" size={34} color={colors.primary} />
              </View>
              <Text style={{ color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' }}>{tr('activities.noEventsTitle')}</Text>
              <Text style={{ color: colors.muted, textAlign: 'center', lineHeight: 21, marginTop: 8, maxWidth: 290 }}>{tr('activities.noEventsHint')}</Text>
              <View style={{ marginTop: 18 }}><CreateEventAction label={tr('activities.createEvent')} onPress={() => router.push('/create-event')} /></View>
            </View>
          ) : (
            <View>
              {events.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  currentUserId={user?.id ?? ''}
                  busy={busyEventId === event.id}
                  onJoin={() => joinEvent(event)}
                  onLeave={() => leaveEvent(event)}
                  onCancel={() => cancelEvent(event)}
                  onOpenChat={() => void openEventGroupChat(event)}
                  openingChat={openingGroupEventId === event.id}
                />
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
