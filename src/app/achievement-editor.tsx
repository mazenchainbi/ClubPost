import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useTheme } from '../../lib/theme-context';
import { useSupabase } from '../../lib/supabase';
import Screen from '../../components/ui/Screen';
import TextField from '../../components/ui/TextField';
import Button from '../../components/ui/Button';
import Icon from '../../components/ui/Icon';

type AchievementRow = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  project_url: string | null;
  owner_name: string | null;
  owner_avatar_url: string | null;
};

function normalizeProjectUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export default function AchievementEditorScreen() {
  const { colors, type: t } = useTheme();
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const params = useLocalSearchParams<{ id?: string }>();
  const achievementId = Array.isArray(params.id) ? params.id[0] : params.id;
  const isEditing = Boolean(achievementId);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectUrl, setProjectUrl] = useState('');
  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!achievementId || !user?.id) return;
    let active = true;
    supabase
      .from('user_achievements')
      .select('id, owner_id, title, description, project_url, owner_name, owner_avatar_url')
      .eq('id', achievementId)
      .eq('owner_id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setErrorMessage(error.message);
        else if (!data) setErrorMessage('This achievement was not found or you do not have permission to edit it.');
        else {
          const item = data as AchievementRow;
          setTitle(item.title);
          setDescription(item.description ?? '');
          setProjectUrl(item.project_url ?? '');
        }
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setErrorMessage(error instanceof Error ? error.message : 'Could not load this achievement.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [achievementId, supabase, user?.id]);

  const save = async () => {
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    if (!user?.id) {
      Alert.alert('Sign in required', 'Please sign in again before saving an achievement.');
      return;
    }
    if (cleanTitle.length < 2 || cleanTitle.length > 100) {
      setErrorMessage('Title must contain between 2 and 100 characters.');
      return;
    }
    if (cleanDescription.length > 1500) {
      setErrorMessage('Description must be 1,500 characters or fewer.');
      return;
    }
    const normalizedUrl = normalizeProjectUrl(projectUrl);
    if (projectUrl.trim() && !normalizedUrl) {
      setErrorMessage('Enter a valid HTTPS link, such as https://github.com/you/project.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    const values = {
      title: cleanTitle,
      description: cleanDescription,
      project_url: normalizedUrl,
      owner_name: user.fullName || user.username || 'ClubPost member',
      owner_avatar_url: user.imageUrl || null,
    };

    try {
      if (achievementId) {
        const { data, error } = await supabase
          .from('user_achievements')
          .update({ ...values, updated_at: new Date().toISOString() })
          .eq('id', achievementId)
          .eq('owner_id', user.id)
          .select('id')
          .maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('The achievement could not be updated. Check the Supabase ownership policy.');
      } else {
        const { error } = await supabase.from('user_achievements').insert({
          owner_id: user.id,
          ...values,
        });
        if (error) throw error;
      }
      router.back();
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not save your achievement.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen padded>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
          <Button label="Back" icon="arrow-left" variant="light" size="sm" onPress={() => router.back()} />
          <Text style={[t.heading, { flex: 1, textAlign: 'center', marginRight: 50 }]}>
            {isEditing ? 'Edit achievement' : 'Add achievement'}
          </Text>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 36 }}>
          <View style={{ backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border, borderRadius: 18, padding: 15, marginBottom: 20, flexDirection: 'row', alignItems: 'center' }}>
            <Icon name="code" size={24} color={colors.primary} />
            <Text style={{ flex: 1, color: colors.text, fontSize: 13, lineHeight: 19, marginLeft: 11 }}>
              Share something you’re proud of: an app, repository, design, research project, award, or personal milestone.
            </Text>
          </View>

          {loading ? (
            <View style={{ paddingVertical: 50, alignItems: 'center' }}>
              <Text style={t.subtitle}>Loading achievement…</Text>
            </View>
          ) : (
            <>
              <TextField
                label="Title *"
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Built a campus events app"
                maxLength={100}
                counter
                returnKeyType="next"
              />
              <TextField
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="What did you create? What was your role? What are you proud of?"
                multiline
                height={142}
                maxLength={1500}
                counter
                hint="Avoid sharing private information or credentials."
              />
              <TextField
                label="Repository or project link"
                value={projectUrl}
                onChangeText={setProjectUrl}
                placeholder="https://github.com/username/project"
                keyboardType="url"
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={2048}
                hint="Optional. Use a public GitHub repository, portfolio, demo, or other HTTPS link."
              />

              {errorMessage ? (
                <View style={{ backgroundColor: colors.dangerBg, borderRadius: 12, padding: 12, marginBottom: 14 }}>
                  <Text style={{ color: colors.danger, fontSize: 13, lineHeight: 19 }}>{errorMessage}</Text>
                </View>
              ) : null}

              <Button
                label={isEditing ? 'Save changes' : 'Publish achievement'}
                icon="check"
                fullWidth
                loading={saving}
                disabled={saving || !title.trim()}
                onPress={save}
              />
              <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: 12 }}>
                Achievements are visible to signed-in ClubPost members. You can edit or delete them later.
              </Text>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
