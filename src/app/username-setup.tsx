import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import { useApp } from '../../lib/app-context';
import { radii } from '../../lib/theme';
import Screen from '../../components/ui/Screen';
import TextField from '../../components/ui/TextField';
import Button from '../../components/ui/Button';
import Banner from '../../components/ui/Banner';
import Icon from '../../components/ui/Icon';

const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,22}[a-z0-9]$/;

export default function UsernameSetupScreen() {
  const { colors, type: t, shadows } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const { role, username, saveUsername } = useApp();
  const [draft, setDraft] = useState(username ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const required = role === 'user' && !username;
  const candidate = useMemo(() => draft.trim().replace(/^@+/, '').toLowerCase(), [draft]);
  const valid = USERNAME_PATTERN.test(candidate);

  useEffect(() => {
    setDraft(username ?? '');
    setError(null);
  }, [username]);

  if (role !== 'user') {
    return <Redirect href={role === null ? '/onboarding' : '/(tabs)'} />;
  }

  const handleSave = async () => {
    if (saving) return;
    if (!valid) {
      setError(tr('messages.usernameInvalid'));
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const result = await saveUsername(candidate);
      if (result.error) {
        if (result.error.includes('USERNAME_TAKEN')) {
          setError(tr('messages.usernameTaken'));
        } else if (result.error.includes('INVALID_USERNAME')) {
          setError(tr('messages.usernameInvalid'));
        } else if (result.error.includes('RESERVED_USERNAME')) {
          setError(tr('messages.usernameReserved'));
        } else {
          setError(tr('messages.usernameSaveFailed'));
        }
        return;
      }

      if (required) {
        router.replace('/(tabs)');
      } else if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/(tabs)');
      }
    } catch (saveError: unknown) {
      setError(saveError instanceof Error ? saveError.message : tr('messages.usernameSaveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen safeTop padded style={{ flex: 1 }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 28 }}
        >
          <View style={{ alignItems: 'center', marginBottom: 28 }}>
            <View
              style={{
                width: 76,
                height: 76,
                borderRadius: 24,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.tint,
                marginBottom: 20,
              }}
            >
              <Icon name="user" size={36} color={colors.primary} />
            </View>
            <Text style={[t.title, { textAlign: 'center' }]}>
              {required ? tr('usernameSetup.requiredTitle') : tr('usernameSetup.editTitle')}
            </Text>
            <Text style={[t.subtitle, { textAlign: 'center', marginTop: 10, maxWidth: 340, lineHeight: 22 }]}>
              {required ? tr('usernameSetup.requiredHint') : tr('usernameSetup.subtitle')}
            </Text>
          </View>

          <View
            style={{
              padding: 18,
              borderRadius: radii.xl,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              ...shadows.card,
            }}
          >
            <TextField
              label={tr('messages.usernameLabel')}
              value={draft}
              onChangeText={(value) => {
                setDraft(value.replace(/^@+/, '').toLowerCase());
                setError(null);
              }}
              placeholder={tr('messages.usernamePlaceholder')}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              textContentType="username"
              maxLength={24}
              returnKeyType="done"
              onSubmitEditing={() => void handleSave()}
              hint={tr('messages.usernameRules')}
            />

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                padding: 12,
                borderRadius: radii.md,
                backgroundColor: colors.bg,
                marginBottom: 16,
              }}
            >
              <Icon name="search" size={17} color={colors.muted} />
              <Text style={{ color: colors.muted, fontSize: 13, marginLeft: 9, flex: 1 }}>
                {candidate ? `@${candidate}` : tr('messages.usernamePlaceholder')}
              </Text>
            </View>

            {error ? <Banner>{error}</Banner> : null}

            <Button
              label={required ? tr('usernameSetup.continue') : tr('messages.saveUsername')}
              onPress={() => void handleSave()}
              loading={saving}
              disabled={saving || !valid || candidate === username}
              fullWidth
            />
          </View>

          {required ? (
            <Text style={{ color: colors.muted, textAlign: 'center', fontSize: 12, lineHeight: 18, marginTop: 18 }}>
              {tr('usernameSetup.requiredFooter')}
            </Text>
          ) : (
            <View style={{ marginTop: 14 }}>
              <Button
                label={tr('common.cancel')}
                variant="secondary"
                onPress={() => router.back()}
                disabled={saving}
                fullWidth
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
