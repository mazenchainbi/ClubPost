import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useTheme } from '../../../lib/theme-context';
import { useLanguage } from '../../../lib/language-context';
import Avatar from '../../../components/Avatar';
import Icon from '../../../components/ui/Icon';

type ProjectStatus = 'recruiting' | 'paused' | 'completed' | 'cancelled';
type ApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | null;

type ProjectDetail = {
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
  status: ProjectStatus;
  is_member: boolean;
  is_owner: boolean;
  application_status: ApplicationStatus;
  created_at: string;
};

type ProjectMember = {
  user_id: string;
  member_name: string;
  member_avatar_url: string | null;
  role_name: string;
  joined_at: string;
};

type ProjectApplication = {
  id: string;
  applicant_id: string;
  applicant_name: string;
  applicant_avatar_url: string | null;
  preferred_role: string;
  message: string;
  status: 'pending' | 'accepted' | 'rejected' | 'withdrawn';
  created_at: string;
};

export default function ProjectDetailScreen() {
  const { colors, shadows } = useTheme();
  const { t: tr, language } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();
  const params = useLocalSearchParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [team, setTeam] = useState<ProjectMember[]>([]);
  const [applications, setApplications] = useState<ProjectApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openingGroupChat, setOpeningGroupChat] = useState(false);
  const [selectedRole, setSelectedRole] = useState('');
  const [applicationMessage, setApplicationMessage] = useState('');

  const loadProject = useCallback(async () => {
    if (!projectId) throw new Error(tr('projects.notFound'));
    const { data, error } = await supabase.rpc('get_collab_project_detail', {
      p_project_id: projectId,
    });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) throw new Error(tr('projects.notFound'));
    const nextProject = row as ProjectDetail;
    setProject(nextProject);
    setSelectedRole((current) => nextProject.required_roles?.includes(current) ? current : nextProject.required_roles?.[0] || '');

    const [{ data: teamData, error: teamError }, applicationResult] = await Promise.all([
      supabase.rpc('get_collab_project_team', { p_project_id: projectId }),
      nextProject.is_owner
        ? supabase.rpc('get_collab_project_applications', { p_project_id: projectId })
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (teamError) throw teamError;
    if (applicationResult.error) throw applicationResult.error;
    setTeam((teamData ?? []) as ProjectMember[]);
    setApplications((applicationResult.data ?? []) as ProjectApplication[]);
    setErrorMessage(null);
  }, [projectId, supabase, tr]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      loadProject()
        .catch((error: unknown) => {
          if (active) setErrorMessage(error instanceof Error ? error.message : tr('projects.loadFailed'));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => { active = false; };
    }, [loadProject, tr]),
  );

  const apply = async () => {
    if (!project || !user?.id || busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.rpc('apply_to_collab_project', {
        p_project_id: project.id,
        p_preferred_role: selectedRole,
        p_message: applicationMessage.trim(),
        p_applicant_name: user.fullName || user.username || user.firstName || tr('common.student'),
        p_applicant_avatar_url: user.imageUrl || null,
      });
      if (error) throw error;
      const result = data as { status?: string } | null;
      if (result?.status === 'full') {
        setErrorMessage(tr('projects.full'));
      } else if (result?.status === 'closed') {
        setErrorMessage(tr('projects.notRecruiting'));
      } else if (result?.status === 'member') {
        await loadProject();
      } else {
        setApplicationMessage('');
        await loadProject();
      }
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('projects.applyFailed'));
    } finally {
      setBusy(false);
    }
  };

  const reviewApplication = async (application: ProjectApplication, decision: 'accepted' | 'rejected') => {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.rpc('review_collab_project_application', {
        p_application_id: application.id,
        p_decision: decision,
      });
      if (error) throw error;
      const result = data as { status?: string } | null;
      await loadProject();
      if (result?.status === 'full') setErrorMessage(tr('projects.full'));
      else if (result?.status === 'closed') setErrorMessage(tr('projects.notRecruiting'));
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('projects.reviewFailed'));
    } finally {
      setBusy(false);
    }
  };

  const updateStatus = async () => {
    if (!project || busy) return;
    const nextStatus: ProjectStatus = project.status === 'recruiting' ? 'paused' : 'recruiting';
    setBusy(true);
    setErrorMessage(null);
    try {
      const { error } = await supabase.rpc('set_collab_project_status', {
        p_project_id: project.id,
        p_status: nextStatus,
      });
      if (error) throw error;
      await loadProject();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('projects.statusFailed'));
    } finally {
      setBusy(false);
    }
  };

  const openProjectGroupChat = async () => {
    if (!project?.is_member || openingGroupChat) return;
    setOpeningGroupChat(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.rpc('get_activity_group_chat_id', {
        p_group_type: 'project',
        p_source_id: project.id,
      });
      if (error) throw error;
      const groupId = typeof data === 'string' ? data : null;
      if (!groupId) throw new Error(tr('groupChat.openFailed'));
      router.push({ pathname: '/group-chat/[groupId]', params: { groupId } });
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('groupChat.openFailed'));
    } finally {
      setOpeningGroupChat(false);
    }
  };

  const leaveProject = () => {
    if (!project || busy) return;
    Alert.alert(tr('projects.leave'), tr('projects.leaveConfirm'), [
      { text: tr('common.cancel'), style: 'cancel' },
      {
        text: tr('projects.leave'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            const { error } = await supabase.rpc('leave_collab_project', { p_project_id: project.id });
            if (error) throw error;
            await loadProject();
          } catch (error: unknown) {
            setErrorMessage(error instanceof Error ? error.message : tr('projects.leaveFailed'));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/activities');
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!project) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="help" size={34} color={colors.danger} />
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 17, marginTop: 12 }}>{tr('projects.loadFailed')}</Text>
        <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 7 }}>{errorMessage || tr('projects.notFound')}</Text>
        <Pressable onPress={close} style={{ marginTop: 18, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12, backgroundColor: colors.primary }}>
          <Text style={{ color: colors.onPrimary, fontWeight: '800' }}>{tr('common.back')}</Text>
        </Pressable>
      </View>
    );
  }

  const isFull = project.member_count >= project.max_members;
  const applicationStatusLabels = {
    pending: tr('projects.applicationPending'),
    accepted: tr('projects.applicationAccepted'),
    rejected: tr('projects.applicationRejected'),
    withdrawn: tr('projects.applicationWithdrawn'),
  };
  const canApply = !project.is_owner && !project.is_member && project.application_status !== 'pending'
    && project.status === 'recruiting' && !isFull;
  const statusLabel = project.status === 'completed'
    ? tr('projects.completed')
    : project.status === 'paused'
      ? tr('projects.paused')
      : isFull
        ? tr('projects.full')
        : tr('projects.recruiting');
  const pendingApplications = applications.filter((application) => application.status === 'pending');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 18, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.back')} style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Icon name="arrow-left" size={21} color={colors.primary} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '900' }} numberOfLines={1}>{project.title}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{tr('projects.detailSubtitle')}</Text>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 18, paddingBottom: Math.max(insets.bottom, 18) + 30 }}
      >
        <View style={{ backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 17, ...shadows.card }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Avatar url={project.owner_avatar_url} name={project.owner_name} size={42} kind="user" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ color: colors.text, fontWeight: '800', fontSize: 13 }}>{project.owner_name}</Text>
              <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{tr('projects.owner')}</Text>
            </View>
            <View style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: project.status === 'recruiting' && !isFull ? colors.tint : colors.surfaceAlt }}>
              <Text style={{ color: project.status === 'recruiting' && !isFull ? colors.primary : colors.muted, fontSize: 11, fontWeight: '800' }}>{statusLabel}</Text>
            </View>
          </View>

          <Text style={{ color: colors.text, fontSize: 22, lineHeight: 28, fontWeight: '900', marginTop: 18 }}>{project.title}</Text>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 22, marginTop: 9 }}>{project.description}</Text>

          {project.project_url ? (
            <Pressable onPress={() => Linking.openURL(project.project_url!).catch(() => setErrorMessage(tr('common.openLinkFailed')))} style={{ alignSelf: 'flex-start', marginTop: 14, borderRadius: 999, backgroundColor: colors.tint, paddingHorizontal: 12, paddingVertical: 9, flexDirection: 'row', alignItems: 'center' }}>
              <Icon name="external-link" size={15} color={colors.primary} />
              <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, marginLeft: 6 }}>{tr('projects.openLink')}</Text>
            </Pressable>
          ) : null}

          <View style={{ height: 1, backgroundColor: colors.border, marginVertical: 16 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon name="users" size={17} color={colors.muted} />
              <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginLeft: 7 }}>{tr('projects.teamSize', { count: project.member_count, capacity: project.max_members })}</Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 11 }}>{new Date(project.created_at).toLocaleDateString(language)}</Text>
          </View>
        </View>

        <View style={{ marginTop: 20 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900', marginBottom: 10 }}>{tr('projects.roles')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {project.required_roles.map((role) => (
              <View key={role} style={{ backgroundColor: colors.tint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 }}>
                <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800' }}>{role}</Text>
              </View>
            ))}
          </View>
        </View>

        {project.skills.length ? (
          <View style={{ marginTop: 18 }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900', marginBottom: 10 }}>{tr('projects.skills')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {project.skills.map((skill) => (
                <View key={skill} style={{ backgroundColor: colors.surfaceAlt, borderRadius: 999, paddingHorizontal: 11, paddingVertical: 7 }}>
                  <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700' }}>{skill}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={{ marginTop: 22 }}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900', marginBottom: 11 }}>{tr('projects.team')}</Text>
          <View style={{ backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14 }}>
            {team.map((member, index) => (
              <View key={member.user_id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: index === team.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
                <Avatar url={member.member_avatar_url} name={member.member_name} size={36} kind="user" />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{member.member_name}</Text>
                  <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{member.user_id === project.owner_id ? tr('projects.owner') : member.role_name}</Text>
                </View>
                {member.user_id === project.owner_id ? <Icon name="shield" size={17} color={colors.primary} /> : null}
              </View>
            ))}
            {team.length === 0 ? <Text style={{ color: colors.muted, paddingVertical: 16 }}>{tr('projects.noTeam')}</Text> : null}
          </View>
        </View>

        {errorMessage ? (
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerBorder, marginTop: 18 }}>
            <Text style={{ color: colors.danger, fontSize: 13, lineHeight: 19 }}>{errorMessage}</Text>
          </View>
        ) : null}

        {project.is_owner ? (
          <View style={{ marginTop: 22 }}>
            <Pressable
              onPress={() => void openProjectGroupChat()}
              disabled={openingGroupChat}
              style={{ minHeight: 48, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 18, opacity: openingGroupChat ? 0.65 : 1 }}
            >
              {openingGroupChat ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="message" size={17} color={colors.onPrimary} />}
              <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '800', marginLeft: 8 }}>{tr('groupChat.open')}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 }}>
              <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>{tr('projects.applicants')}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{tr('projects.pendingCount', { count: pendingApplications.length })}</Text>
            </View>
            {applications.length === 0 ? (
              <Text style={{ color: colors.muted, lineHeight: 20 }}>{tr('projects.noApplicants')}</Text>
            ) : applications.map((application) => (
              <View key={application.id} style={{ padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar url={application.applicant_avatar_url} name={application.applicant_name} size={36} kind="user" />
                  <View style={{ flex: 1, marginLeft: 9 }}>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800' }}>{application.applicant_name}</Text>
                    <Text style={{ color: colors.primary, fontSize: 11, marginTop: 2 }}>{application.preferred_role}</Text>
                  </View>
                  <Text style={{ color: application.status === 'accepted' ? colors.success : colors.muted, fontSize: 11, fontWeight: '800' }}>{applicationStatusLabels[application.status]}</Text>
                </View>
                {application.message ? <Text style={{ color: colors.text, fontSize: 13, lineHeight: 19, marginTop: 10 }}>{application.message}</Text> : null}
                {application.status === 'pending' ? (
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <Pressable onPress={() => reviewApplication(application, 'accepted')} disabled={busy || project.status !== 'recruiting' || isFull} style={{ flex: 1, minHeight: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: colors.onPrimary, fontSize: 12, fontWeight: '800' }}>{tr('projects.accept')}</Text>
                    </Pressable>
                    <Pressable onPress={() => reviewApplication(application, 'rejected')} disabled={busy} style={{ flex: 1, minHeight: 40, borderRadius: 12, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '800' }}>{tr('projects.decline')}</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
            {project.status === 'recruiting' || project.status === 'paused' ? (
              <Pressable onPress={updateStatus} disabled={busy} style={{ minHeight: 44, borderRadius: 13, marginTop: 8, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.65 : 1 }}>
                <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '800' }}>{project.status === 'recruiting' ? tr('projects.pauseRecruitment') : tr('projects.resumeRecruitment')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : project.is_member ? (
          <View style={{ marginTop: 22, gap: 10 }}>
            <View style={{ borderRadius: 14, backgroundColor: colors.tint, padding: 13, flexDirection: 'row', alignItems: 'center' }}>
              <Icon name="check" size={18} color={colors.primary} />
              <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '800', marginLeft: 8 }}>{tr('projects.youAreMember')}</Text>
            </View>
            <Pressable
              onPress={() => void openProjectGroupChat()}
              disabled={openingGroupChat}
              style={{ minHeight: 48, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', opacity: openingGroupChat ? 0.65 : 1 }}
            >
              {openingGroupChat ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="message" size={17} color={colors.onPrimary} />}
              <Text style={{ color: colors.onPrimary, fontSize: 13, fontWeight: '800', marginLeft: 8 }}>{tr('groupChat.open')}</Text>
            </Pressable>
            <Pressable onPress={leaveProject} disabled={busy || openingGroupChat} style={{ minHeight: 44, borderRadius: 13, backgroundColor: colors.dangerBg, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: colors.danger, fontSize: 13, fontWeight: '800' }}>{tr('projects.leave')}</Text>
            </Pressable>
          </View>
        ) : project.application_status === 'pending' ? (
          <View style={{ marginTop: 22, borderRadius: 14, backgroundColor: colors.tint, padding: 14, flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="refresh-cw" size={18} color={colors.primary} />
            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '800', marginLeft: 8 }}>{tr('projects.applicationPending')}</Text>
          </View>
        ) : canApply ? (
          <View style={{ marginTop: 22, padding: 15, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900', marginBottom: 10 }}>{tr('projects.applyTitle')}</Text>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>{tr('projects.preferredRole')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
              {project.required_roles.map((role) => {
                const selected = selectedRole === role;
                return (
                  <Pressable key={role} onPress={() => setSelectedRole(role)} style={{ borderRadius: 999, borderWidth: 1, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.tint : colors.surfaceAlt, paddingHorizontal: 12, paddingVertical: 9 }}>
                    <Text style={{ color: selected ? colors.primary : colors.text, fontSize: 12, fontWeight: '800' }}>{role}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, fontWeight: '700', marginBottom: 8 }}>{tr('projects.applicationMessage')}</Text>
            <TextInput
              value={applicationMessage}
              onChangeText={setApplicationMessage}
              placeholder={tr('projects.applicationMessagePlaceholder')}
              placeholderTextColor={colors.mutedLight}
              multiline
              maxLength={600}
              textAlignVertical="top"
              style={{ minHeight: 88, maxHeight: 140, borderWidth: 1, borderColor: colors.border, borderRadius: 13, padding: 12, color: colors.text, backgroundColor: colors.bg, fontSize: 14, marginBottom: 13 }}
            />
            <Pressable onPress={apply} disabled={busy || !selectedRole} style={{ minHeight: 48, borderRadius: 14, backgroundColor: colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.7 : 1 }}>
              {busy ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="send" size={17} color={colors.onPrimary} />}
              <Text style={{ color: colors.onPrimary, fontWeight: '800', fontSize: 14, marginLeft: 8 }}>{tr('projects.apply')}</Text>
            </Pressable>
          </View>
        ) : (
          <View style={{ marginTop: 22, padding: 14, borderRadius: 14, backgroundColor: colors.surfaceAlt }}>
            <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '700', textAlign: 'center' }}>{project.application_status === 'rejected' ? tr('projects.applicationRejected') : tr('projects.notRecruiting')}</Text>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
