import { useState } from 'react';
import {
  ActivityIndicator,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../lib/supabase';
import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import Icon from '../../components/ui/Icon';

function parseList(value: string): string[] {
  return Array.from(new Set(
    value
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean),
  ));
}

export default function CreateProjectScreen() {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [rolesText, setRolesText] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [capacity, setCapacity] = useState('5');
  const [projectUrl, setProjectUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const close = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/activities');
  };

  const submit = async () => {
    if (saving) return;
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const roles = parseList(rolesText);
    const skills = parseList(skillsText);
    const maxMembers = Number(capacity);
    const cleanUrl = projectUrl.trim();

    if (!user?.id) {
      setErrorMessage(tr('projects.signIn'));
      return;
    }
    if (cleanTitle.length < 4 || cleanTitle.length > 100) {
      setErrorMessage(tr('projects.titleInvalid'));
      return;
    }
    if (cleanDescription.length < 20 || cleanDescription.length > 2500) {
      setErrorMessage(tr('projects.descriptionInvalid'));
      return;
    }
    if (roles.length < 1 || roles.length > 8 || roles.some((role) => role.length < 2 || role.length > 60)) {
      setErrorMessage(tr('projects.rolesInvalid'));
      return;
    }
    if (skills.length > 12 || skills.some((skill) => skill.length < 2 || skill.length > 32)) {
      setErrorMessage(tr('projects.skillsInvalid'));
      return;
    }
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 20) {
      setErrorMessage(tr('projects.capacityInvalid'));
      return;
    }
    if (cleanUrl && (!/^https:\/\//i.test(cleanUrl) || cleanUrl.length > 2048)) {
      setErrorMessage(tr('projects.urlInvalid'));
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      const { data, error } = await supabase.rpc('create_collab_project', {
        p_title: cleanTitle,
        p_description: cleanDescription,
        p_project_url: cleanUrl || null,
        p_required_roles: roles,
        p_skills: skills,
        p_max_members: maxMembers,
        p_owner_name: user.fullName || user.username || user.firstName || tr('common.student'),
        p_owner_avatar_url: user.imageUrl || null,
      });
      if (error) throw error;
      if (!data) throw new Error(tr('projects.createFailed'));
      router.replace({ pathname: '/project/[id]', params: { id: String(data) } });
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('projects.createFailed'));
    } finally {
      setSaving(false);
    }
  };

  const field = (
    label: string,
    value: string,
    onChangeText: (next: string) => void,
    placeholder: string,
    options?: { multiline?: boolean; maxLength?: number; keyboardType?: 'default' | 'number-pad'; hint?: string },
  ) => (
    <View style={{ marginBottom: 18 }}>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginBottom: 8 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedLight}
        maxLength={options?.maxLength ?? 2500}
        keyboardType={options?.keyboardType}
        multiline={options?.multiline}
        textAlignVertical={options?.multiline ? 'top' : 'center'}
        style={{
          minHeight: options?.multiline ? 116 : 50,
          maxHeight: options?.multiline ? 220 : undefined,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: options?.multiline ? 13 : 0,
          color: colors.text,
          fontSize: 15,
          textAlign: I18nManager.isRTL ? 'right' : 'left',
        }}
      />
      {options?.hint ? <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 6 }}>{options.hint}</Text> : null}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior="padding"
    >
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.back')} style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Icon name="arrow-left" size={21} color={colors.primary} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900' }}>{tr('projects.createTitle')}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{tr('projects.createSubtitle')}</Text>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 20) + 24 }}
      >
        {field(tr('projects.title'), title, setTitle, tr('projects.titlePlaceholder'), { maxLength: 100 })}
        {field(tr('projects.description'), description, setDescription, tr('projects.descriptionPlaceholder'), { multiline: true, maxLength: 2500 })}
        {field(tr('projects.roles'), rolesText, setRolesText, tr('projects.rolesPlaceholder'), { multiline: true, maxLength: 500, hint: tr('projects.rolesHint') })}
        {field(tr('projects.skills'), skillsText, setSkillsText, tr('projects.skillsPlaceholder'), { multiline: true, maxLength: 400, hint: tr('projects.skillsHint') })}
        {field(tr('projects.capacity'), capacity, (value) => setCapacity(value.replace(/[^0-9]/g, '').slice(0, 2)), '5', { maxLength: 2, keyboardType: 'number-pad', hint: tr('projects.capacityHint') })}
        {field(tr('projects.link'), projectUrl, setProjectUrl, tr('projects.linkPlaceholder'), { maxLength: 2048, hint: tr('projects.linkHint') })}

        {errorMessage ? (
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerBorder, marginBottom: 14 }}>
            <Text style={{ color: colors.danger, fontSize: 13, lineHeight: 19 }}>{errorMessage}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={submit}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={tr('projects.publish')}
          style={{ minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', backgroundColor: colors.primary, opacity: saving ? 0.75 : 1 }}
        >
          {saving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="plus" size={19} color={colors.onPrimary} />}
          <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '800', marginLeft: 8 }}>{tr('projects.publish')}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
