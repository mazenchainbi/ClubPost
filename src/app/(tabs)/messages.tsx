import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import Avatar from '../../../components/Avatar';
import Icon from '../../../components/ui/Icon';
import Card from '../../../components/ui/Card';
import Screen from '../../../components/ui/Screen';
import ScreenHeader from '../../../components/ui/ScreenHeader';
import Banner from '../../../components/ui/Banner';
import EmptyState from '../../../components/ui/EmptyState';
import Button from '../../../components/ui/Button';
import TextField from '../../../components/ui/TextField';
import SearchInput from '../../../components/ui/SearchInput';
import UnderlineTabs from '../../../components/ui/UnderlineTabs';
import { timeAgo } from '../../../lib/time';

type ClubConversationRow = {
  id: number;
  club_id: number;
  student_id: string;
  student_name: string;
  last_message_text: string | null;
  last_message_at: string;
  club: { id: number; name: string; avatar_url: string | null; owner_id: string | null } | null;
};

type DirectConversationRow = {
  id: string;
  peer_id: string;
  peer_name: string;
  peer_username: string | null;
  peer_avatar_url: string | null;
  status: 'pending' | 'accepted';
  created_by: string;
  last_message_text: string | null;
  last_message_at: string;
  created_at: string;
};

type StudentSearchResult = {
  id: string;
  display_name: string;
  username: string | null;
  avatar_url: string | null;
};

type ActivityGroupChatRow = {
  id: string;
  group_type: 'project' | 'event';
  project_id: string | null;
  event_id: string | null;
  title: string;
  last_message_text: string | null;
  last_message_at: string;
  member_count: number;
};

type InboxItem =
  | { kind: 'club'; id: string; sortAt: string; conversation: ClubConversationRow }
  | { kind: 'direct'; id: string; sortAt: string; conversation: DirectConversationRow }
  | { kind: 'group'; id: string; sortAt: string; groupChat: ActivityGroupChatRow };

type InboxTab = 'chats' | 'people';

const ConversationSeparator = () => <View style={{ height: 14 }} />;

export default function MessagesScreen() {
  const { colors } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const { myClub, role } = useApp();

  const [conversations, setConversations] = useState<ClubConversationRow[]>([]);
  const [directConversations, setDirectConversations] = useState<DirectConversationRow[]>([]);
  const [activityGroupChats, setActivityGroupChats] = useState<ActivityGroupChatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<InboxTab>('chats');
  const [searchQuery, setSearchQuery] = useState('');
  const [students, setStudents] = useState<StudentSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);
  const [myUsername, setMyUsername] = useState<string | null>(null);
  const [usernameDraft, setUsernameDraft] = useState('');
  const [usernameLoading, setUsernameLoading] = useState(false);
  const [usernamePanelExpanded, setUsernamePanelExpanded] = useState(true);
  const [usernameSaving, setUsernameSaving] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSuccess, setUsernameSuccess] = useState<string | null>(null);

  const userId = user?.id;
  const ownedApprovedClubId = myClub?.status === 'approved' ? myClub.id : null;
  const isFocusedRef = useRef(false);
  const requestIdRef = useRef(0);
  const searchRequestIdRef = useRef(0);

  const loadConversations = useCallback(async () => {
    if (!isFocusedRef.current) return;

    const requestId = ++requestIdRef.current;
    if (!userId) {
      setConversations([]);
      setDirectConversations([]);
      setActivityGroupChats([]);
      setLoading(false);
      return;
    }

    try {
      const filter = ownedApprovedClubId
        ? `student_id.eq.${userId},club_id.eq.${ownedApprovedClubId}`
        : `student_id.eq.${userId}`;

      const [clubResult, directResult, groupResult] = await Promise.all([
        supabase
          .from('conversations')
          .select('id, club_id, student_id, student_name, last_message_text, last_message_at, clubs(id, name, avatar_url, owner_id)')
          .or(filter)
          .order('last_message_at', { ascending: false })
          .limit(50),
        supabase.rpc('get_my_direct_conversations'),
        supabase.rpc('get_my_activity_group_chats'),
      ]);

      // Ignore results from an older request or a screen that is no longer visible.
      if (!isFocusedRef.current || requestId !== requestIdRef.current) return;

      if (clubResult.error || directResult.error || groupResult.error) {
        setErrorMsg(clubResult.error?.message ?? directResult.error?.message ?? groupResult.error?.message ?? tr('common.error'));
      } else {
        setErrorMsg(null);
      }

      if (!clubResult.error) {
        setConversations(
          (clubResult.data ?? []).map((row: any) => ({
            ...row,
            club: Array.isArray(row.clubs) ? row.clubs[0] ?? null : row.clubs ?? null,
          })) as ClubConversationRow[],
        );
      }

      if (!directResult.error) {
        setDirectConversations((directResult.data ?? []) as DirectConversationRow[]);
      }
      if (!groupResult.error) {
        setActivityGroupChats((groupResult.data ?? []) as ActivityGroupChatRow[]);
      }
    } catch (error: unknown) {
      if (!isFocusedRef.current || requestId !== requestIdRef.current) return;
      setErrorMsg(error instanceof Error ? error.message : tr('common.error'));
    } finally {
      if (isFocusedRef.current && requestId === requestIdRef.current) setLoading(false);
    }
  }, [supabase, userId, user, role, ownedApprovedClubId, tr]);

  // Fetch the signed-in student's ClubPost username. This value is independent
  // from Clerk's optional username field.
  useEffect(() => {
    if (!userId || role !== 'user') {
      setMyUsername(null);
      setUsernameDraft('');
      setUsernameLoading(false);
      return;
    }

    let active = true;
    setUsernameLoading(true);
    setUsernameError(null);
    void supabase
      .from('profiles')
      .select('username')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setUsernameError(error.message);
          return;
        }
        const username = typeof data?.username === 'string' ? data.username : null;
        setMyUsername(username);
        setUsernameDraft(username ?? '');
        // Existing usernames start compact; students without one keep the expanded setup form.
        if (username) setUsernamePanelExpanded(false);
      })
      .finally(() => {
        if (active) setUsernameLoading(false);
      });

    return () => {
      active = false;
    };
  }, [supabase, userId, role]);

  const saveUsername = useCallback(async () => {
    if (!userId || usernameSaving) return;
    const candidate = usernameDraft.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{1,22}[a-z0-9]$/.test(candidate)) {
      setUsernameError(tr('messages.usernameInvalid'));
      setUsernameSuccess(null);
      return;
    }

    setUsernameSaving(true);
    setUsernameError(null);
    setUsernameSuccess(null);
    try {
      const { data, error } = await supabase.rpc('set_my_username', { p_username: candidate });
      if (error) {
        const message = error.message ?? '';
        if (message.includes('USERNAME_TAKEN')) throw new Error(tr('messages.usernameTaken'));
        if (message.includes('INVALID_USERNAME')) throw new Error(tr('messages.usernameInvalid'));
        if (message.includes('RESERVED_USERNAME')) throw new Error(tr('messages.usernameReserved'));
        throw new Error(tr('messages.usernameSaveFailed'));
      }
      const savedUsername = typeof data === 'string' ? data : candidate;
      setMyUsername(savedUsername);
      setUsernameDraft(savedUsername);
      setUsernameSuccess(tr('messages.usernameSaved'));
      setUsernamePanelExpanded(false);
    } catch (error: unknown) {
      setUsernameError(error instanceof Error ? error.message : tr('messages.usernameSaveFailed'));
    } finally {
      setUsernameSaving(false);
    }
  }, [supabase, userId, usernameDraft, usernameSaving, tr]);

  // Search the directory through a narrowly scoped database function. Search is
  // debounced and stale responses are ignored when the query changes quickly.
  useEffect(() => {
    const requestId = ++searchRequestIdRef.current;
    const query = searchQuery.trim();

    if (tab !== 'people' || role !== 'user' || query.length < 2) {
      setStudents([]);
      setSearching(false);
      setSearchError(null);
      return;
    }

    setSearching(true);
    setSearchError(null);
    const timeout = setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc('search_student_profiles', { p_query: query });
        if (requestId !== searchRequestIdRef.current) return;
        if (error) {
          setStudents([]);
          setSearchError(error.message);
        } else {
          setStudents((data ?? []) as StudentSearchResult[]);
        }
      } catch (error: unknown) {
        if (requestId !== searchRequestIdRef.current) return;
        setStudents([]);
        setSearchError(error instanceof Error ? error.message : tr('common.error'));
      } finally {
        if (requestId === searchRequestIdRef.current) setSearching(false);
      }
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchQuery, tab, role, supabase, tr]);

  // Fetch both chat types only while the Messages tab is visible.
  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      void loadConversations();

      let channel = supabase.channel(`inbox-${userId ?? 'signed-out'}-${ownedApprovedClubId ?? 'student'}`);
      const reloadInbox = () => void loadConversations();

      if (userId) {
        channel = channel.on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'conversations',
            filter: `student_id=eq.${userId}`,
          },
          reloadInbox,
        );

        if (ownedApprovedClubId) {
          channel = channel.on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'conversations',
              filter: `club_id=eq.${ownedApprovedClubId}`,
            },
            reloadInbox,
          );
        }

        channel = channel
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'activity_group_chats',
            },
            reloadInbox,
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'activity_group_chat_members',
              filter: `user_id=eq.${userId}`,
            },
            reloadInbox,
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'direct_conversations',
              filter: `participant_one_id=eq.${userId}`,
            },
            reloadInbox,
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'direct_conversations',
              filter: `participant_two_id=eq.${userId}`,
            },
            reloadInbox,
          );

        channel.subscribe();
      }

      return () => {
        isFocusedRef.current = false;
        requestIdRef.current += 1;
        void supabase.removeChannel(channel);
      };
    }, [supabase, userId, ownedApprovedClubId, loadConversations]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadConversations();
    } finally {
      setRefreshing(false);
    }
  }, [loadConversations]);

  const startDirectChat = useCallback(
    async (student: StudentSearchResult) => {
      if (!userId || startingUserId) return;
      setStartingUserId(student.id);
      setSearchError(null);
      try {
        const { data, error } = await supabase.rpc('start_direct_conversation', {
          p_target_user_id: student.id,
        });
        if (error) throw new Error(error.message);
        const conversationId = typeof data === 'string' ? data : null;
        if (!conversationId) throw new Error(tr('messages.startChatFailed'));

        router.push({
          pathname: '/chat/[conversationId]',
          params: {
            conversationId,
            conversationType: 'direct',
            title: student.display_name,
            peerAvatarUrl: student.avatar_url ?? '',
          },
        });
      } catch (error: unknown) {
        setSearchError(error instanceof Error ? error.message : tr('messages.startChatFailed'));
      } finally {
        setStartingUserId(null);
      }
    },
    [supabase, router, userId, startingUserId, tr],
  );

  const inboxItems: InboxItem[] = [
    ...conversations.map((conversation) => ({
      kind: 'club' as const,
      id: `club-${conversation.id}`,
      sortAt: conversation.last_message_at,
      conversation,
    })),
    ...directConversations.map((conversation) => ({
      kind: 'direct' as const,
      id: `direct-${conversation.id}`,
      sortAt: conversation.last_message_at,
      conversation,
    })),
    ...activityGroupChats.map((groupChat) => ({
      kind: 'group' as const,
      id: `group-${groupChat.id}`,
      sortAt: groupChat.last_message_at,
      groupChat,
    })),
  ].sort((a, b) => new Date(b.sortAt).getTime() - new Date(a.sortAt).getTime());

  const tabs = role === 'user'
    ? [
        { key: 'chats' as const, label: tr('messages.chatsTab') },
        { key: 'people' as const, label: tr('messages.peopleTab') },
      ]
    : [{ key: 'chats' as const, label: tr('messages.chatsTab') }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
    <Screen padded={false}>
      <View style={{ paddingHorizontal: 20 }}>
        <ScreenHeader
          title={tr('nav.messages')}
          subtitle={ownedApprovedClubId ? tr('messages.subtitleClub') : tr('messages.subtitleStudent')}
        />
        <UnderlineTabs tabs={tabs} value={tab} onChange={setTab} />
        {errorMsg && <View style={{ marginTop: 12 }}><Banner>{errorMsg}</Banner></View>}
      </View>

      {tab === 'chats' ? (
        <FlatList
          data={inboxItems}
          keyExtractor={(item) => item.id}
          refreshing={refreshing}
          onRefresh={onRefresh}
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 110, flexGrow: 1 }}
          ItemSeparatorComponent={ConversationSeparator}
          renderItem={({ item }) => {
            if (item.kind === 'group') {
              const groupChat = item.groupChat;
              const groupLabel = groupChat.group_type === 'event'
                ? tr('groupChat.eventLabel')
                : tr('groupChat.projectLabel');
              return (
                <Card
                  padding={16}
                  onPress={() => router.push({ pathname: '/group-chat/[groupId]', params: { groupId: groupChat.id } })}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <View style={{ width: 52, height: 52, borderRadius: 17, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={groupChat.group_type === 'event' ? 'calendar' : 'users'} size={23} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>{groupChat.title}</Text>
                        <Text style={{ color: colors.mutedLight, fontSize: 12, marginLeft: 8 }}>{timeAgo(groupChat.last_message_at, true, language)}</Text>
                      </View>
                      <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 3 }}>{groupLabel} · {tr('groupChat.members', { count: groupChat.member_count })}</Text>
                      <Text style={{ color: groupChat.last_message_text ? colors.muted : colors.mutedLight, fontSize: 13, marginTop: 3 }} numberOfLines={1}>
                        {groupChat.last_message_text ?? tr('groupChat.emptyHint')}
                      </Text>
                    </View>
                  </View>
                </Card>
              );
            }

            if (item.kind === 'direct') {
              const conversation = item.conversation;
              const isPendingRequest = conversation.status === 'pending';
              const pendingLabel = conversation.created_by === userId
                ? tr('messages.requestSent')
                : tr('messages.requestReceived');
              return (
                <Card
                  padding={16}
                  onPress={() => router.push({
                    pathname: '/chat/[conversationId]',
                    params: {
                      conversationId: conversation.id,
                      conversationType: 'direct',
                      title: conversation.peer_name,
                      peerId: conversation.peer_id,
                      peerAvatarUrl: conversation.peer_avatar_url ?? '',
                    },
                  })}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Avatar url={conversation.peer_avatar_url} name={conversation.peer_name} size={52} kind="user" />
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>
                          {conversation.peer_name}
                        </Text>
                        {isPendingRequest ? (
                          <View style={{ backgroundColor: colors.warningBg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4, marginLeft: 8 }}>
                            <Text style={{ color: colors.warningText, fontSize: 10, fontWeight: '700' }}>{pendingLabel}</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={{ color: conversation.last_message_text ? colors.muted : colors.mutedLight, fontSize: 14, marginTop: 4 }} numberOfLines={1}>
                        {conversation.last_message_text ?? tr('messages.startHint')}
                      </Text>
                      {conversation.peer_username ? (
                        <Text style={{ color: colors.mutedLight, fontSize: 11, marginTop: 3 }} numberOfLines={1}>
                          @{conversation.peer_username}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ color: colors.mutedLight, fontSize: 12, marginLeft: 8 }}>
                      {timeAgo(conversation.last_message_at, true, language)}
                    </Text>
                  </View>
                </Card>
              );
            }

            const conversation = item.conversation;
            const viewingAsClubOwner = !!userId && conversation.club?.owner_id === userId && conversation.student_id !== userId;
            const title = viewingAsClubOwner ? conversation.student_name : (conversation.club?.name ?? tr('messages.clubFallback'));
            const avatarUrl = viewingAsClubOwner ? null : (conversation.club?.avatar_url ?? null);
            const hasMessage = !!conversation.last_message_text;

            return (
              <Card
                padding={16}
                onPress={() => router.push({
                  pathname: '/chat/[conversationId]',
                  params: {
                    conversationId: String(conversation.id),
                    title,
                    clubId: String(conversation.club_id),
                    clubOwnerId: conversation.club?.owner_id ?? '',
                    studentId: conversation.student_id,
                  },
                })}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar url={avatarUrl} name={title} size={52} kind={viewingAsClubOwner ? 'user' : 'club'} />
                  <View style={{ flex: 1, marginLeft: 14 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={1}>
                        {title}
                      </Text>
                      <Text style={{ color: colors.mutedLight, fontSize: 12, marginLeft: 10 }}>
                        {timeAgo(conversation.last_message_at, true, language)}
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: hasMessage ? colors.muted : colors.mutedLight,
                        fontSize: 14,
                        marginTop: 4,
                        fontStyle: hasMessage ? 'normal' : 'italic',
                      }}
                      numberOfLines={1}
                    >
                      {conversation.last_message_text ?? tr('messages.startHint')}
                    </Text>
                  </View>
                </View>
              </Card>
            );
          }}
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator color={colors.primary} style={{ marginTop: 36 }} />
            ) : (
              <EmptyState
                icon="message"
                title={tr('messages.noMessages')}
                message={ownedApprovedClubId ? tr('messages.noMessagesClub') : tr('messages.noMessagesStudent')}
                actionLabel={ownedApprovedClubId ? undefined : tr('home.discoverClubs')}
                onAction={ownedApprovedClubId ? undefined : () => router.navigate('/clubs')}
              />
            )
          }
        />
      ) : (
        <View style={{ flex: 1, paddingHorizontal: 20, paddingTop: 16 }}>
          {role !== 'user' ? (
            <EmptyState icon="users" title={tr('messages.studentsOnlyTitle')} message={tr('messages.studentsOnlyHint')} />
          ) : (
            <>
              <Card padding={14} style={{ marginBottom: 14 }}>
                <Pressable
                  onPress={() => setUsernamePanelExpanded((expanded) => !expanded)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: usernamePanelExpanded }}
                  accessibilityLabel={tr('messages.usernameTitle')}
                  hitSlop={6}
                  style={{ flexDirection: 'row', alignItems: 'center', minHeight: 42 }}
                >
                  <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
                    <Text style={{ color: colors.navy, fontSize: 15, fontWeight: '700' }}>
                      {tr('messages.usernameTitle')}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 17, marginTop: 3 }} numberOfLines={2}>
                      {myUsername
                        ? tr('messages.usernameCurrent', { username: myUsername })
                        : tr('messages.usernameHint')}
                    </Text>
                  </View>
                  <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={usernamePanelExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
                  </View>
                </Pressable>

                {usernamePanelExpanded ? (
                  <View style={{ marginTop: 14 }}>
                    {usernameLoading ? (
                      <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
                    ) : (
                      <>
                        <TextField
                          label={tr('messages.usernameLabel')}
                          value={usernameDraft}
                          onChangeText={(value) => {
                            setUsernameDraft(value.replace(/^@/, '').toLowerCase());
                            setUsernameError(null);
                            setUsernameSuccess(null);
                          }}
                          placeholder={tr('messages.usernamePlaceholder')}
                          autoCapitalize="none"
                          autoCorrect={false}
                          maxLength={24}
                          hint={tr('messages.usernameRules')}
                        />
                        {usernameError ? <Banner>{usernameError}</Banner> : null}
                        {usernameSuccess ? (
                          <Text style={{ color: colors.success, fontSize: 13, marginBottom: 10 }}>{usernameSuccess}</Text>
                        ) : null}
                        <Button
                          label={tr('messages.saveUsername')}
                          onPress={() => void saveUsername()}
                          loading={usernameSaving}
                          disabled={usernameSaving || !usernameDraft.trim()}
                          fullWidth
                        />
                      </>
                    )}
                  </View>
                ) : null}
              </Card>
              <SearchInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={tr('messages.searchStudentsPlaceholder')}
              />
              {searchError ? <View style={{ marginTop: 12 }}><Banner>{searchError}</Banner></View> : null}
              <FlatList
                data={students}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingTop: 16, paddingBottom: 100, flexGrow: 1 }}
                ItemSeparatorComponent={ConversationSeparator}
                renderItem={({ item }) => (
                  <Card padding={14} onPress={() => void startDirectChat(item)}>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Avatar url={item.avatar_url} name={item.display_name} size={48} kind="user" />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={{ color: colors.navy, fontSize: 15, fontWeight: '700' }} numberOfLines={1}>
                          {item.display_name}
                        </Text>
                        {item.username ? (
                          <Text style={{ color: colors.muted, fontSize: 13, marginTop: 3 }}>@{item.username}</Text>
                        ) : null}
                      </View>
                      {startingUserId === item.id ? (
                        <ActivityIndicator color={colors.primary} />
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13, marginRight: 6 }}>{tr('messages.messageStudent')}</Text>
                          <Text style={{ color: colors.primary, fontSize: 20 }}>›</Text>
                        </View>
                      )}
                    </View>
                  </Card>
                )}
                ListEmptyComponent={
                  searching ? (
                    <ActivityIndicator color={colors.primary} style={{ marginTop: 36 }} />
                  ) : searchQuery.trim().length < 2 ? (
                    <EmptyState icon="search" title={tr('messages.searchStudentsTitle')} message={tr('messages.searchStudentsHint')} />
                  ) : (
                    <EmptyState icon="users" title={tr('messages.noStudentsFound')} message={tr('messages.noStudentsFoundHint')} />
                  )
                }
              />
            </>
          )}
        </View>
      )}

    </Screen>
    </KeyboardAvoidingView>
  );
}
