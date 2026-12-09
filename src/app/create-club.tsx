import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../lib/supabase';
import { useApp } from '../../lib/app-context';
import { useKeyboard } from '../../lib/use-keyboard';
import { radii } from '../../lib/theme';
import Avatar from '../../components/Avatar';
import UniversityPicker, { type University } from '../../components/UniversityPicker';
import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import FadeIn from '../../components/ui/FadeIn';
import Icon from '../../components/ui/Icon';
import PressableScale from '../../components/ui/PressableScale';
import TextField from '../../components/ui/TextField';

type Result = { status: 'approved' | 'pending' | 'rejected' | 'duplicate' | 'invalid'; message: string };

export default function CreateClubScreen() {
  const { colors, shadows, type: t } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { getToken } = useAuth();
  const { refresh, chooseRole, myClub } = useApp();
  const keyboard = useKeyboard();

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const [universities, setUniversities] = useState<University[]>([]);
  const [loadingUnis, setLoadingUnis] = useState(true);
  const [selectedUni, setSelectedUni] = useState<University | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [facebook, setFacebook] = useState('');
  const [instagram, setInstagram] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('universities')
      .select('id, name, avatar_url')
      .order('name')
      .then(({ data }) => {
        setUniversities((data ?? []) as University[]);
        setLoadingUnis(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const canSubmit = name.trim().length >= 3 && description.trim().length >= 10 && !!selectedUni && !submitting;

  // Tell the user exactly why the button is disabled
  const missing = [
    name.trim().length < 3 && tr('createClub.missingClubName'),
    !selectedUni && tr('createClub.missingUniversity'),
    description.trim().length < 10 && tr('createClub.missingDescription'),
  ].filter(Boolean) as string[];

  // Social fields sit at the bottom: keep them above the keyboard
  const scrollToBottomSoon = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 200);
  };

  const submit = async () => {
    if (!selectedUni) return;
    setSubmitting(true);
    setError(null);
    setResult(null);
    Keyboard.dismiss();

    // Send the Clerk token explicitly so the function always knows who we are
    const token = await getToken();
    const { data, error: fnError } = await supabase.functions.invoke('verify-club', {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: {
        name: name.trim(),
        description: description.trim(),
        university_id: selectedUni.id,
        // Optional fields: send undefined (not '') when empty
        facebook_url: facebook.trim() || undefined,
        instagram_url: instagram.trim() || undefined,
      },
    });

    setSubmitting(false);

    if (fnError || !data || data.error) {
      // read the real error message sent by the function
      let detail: string = data?.error ?? fnError?.message ?? tr('createClub.unknownError');
      try {
        const raw = await (fnError as any)?.context?.text?.();
        if (raw) {
          try {
            const body = JSON.parse(raw);
            detail = body.error ?? body.message ?? raw;
          } catch {
            detail = raw; // e.g. the gateway's "Invalid JWT" or "Function not found"
          }
          detail += ` (HTTP ${(fnError as any)?.context?.status ?? '?'})`;
        }
      } catch {}
      console.warn('verify-club error:', detail);
      setError(tr('createClub.verificationFailed', { details: detail }));
      return;
    }
    if (data.debug) console.warn('verify-club AI debug:', data.debug);

    const res = data as Result;
    if (res.status === 'approved' || res.status === 'pending') {
      await refresh(); // myClub is now set -> the tabs layout lets us in
      router.replace('/(tabs)');
      return;
    }
    setResult(res); // rejected / duplicate / invalid: stay here and show why
  };

  const backToStudent = async () => {
    const err = await chooseRole('user');
    if (err) setError(err);
    else router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        // On Android the KeyboardAvoidingView does nothing, so we add the
        // keyboard height as extra scrollable space ourselves.
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: insets.top + 28,
          paddingBottom: insets.bottom + 40 + (Platform.OS === 'android' ? keyboard.height : 0),
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <FadeIn>
          <Text style={t.title}>{tr('createClub.title')}</Text>
          <Text style={[t.subtitle, { fontSize: 15, marginTop: 4, marginBottom: 24, lineHeight: 21 }]}>
            {tr('createClub.subtitle')}
          </Text>
        </FadeIn>

        {myClub?.status === 'rejected' && (
          <Banner>{tr('createClub.previousRejected', { reason: myClub.ai_reasoning ?? '' })}</Banner>
        )}

        <FadeIn delay={60}>
          <TextField
            label={tr('createClub.nameLabel')}
            value={name}
            onChangeText={setName}
            placeholder={tr('createClub.namePlaceholder')}
            maxLength={80}
            returnKeyType="next"
          />

          <View style={{ marginBottom: 18 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.navy, marginBottom: 8 }}>{tr('createClub.universityLabel')}</Text>
            <PressableScale
              onPress={() => {
                Keyboard.dismiss();
                setPickerOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={tr('common.selectUniversity')}
              scaleTo={0.985}
              style={[
                { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.lg - 4 },
                shadows.card,
              ]}
              contentStyle={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 16,
                paddingVertical: selectedUni ? 9 : 14,
                minHeight: 52,
                borderRadius: radii.lg - 5,
                backgroundColor: pressed ? colors.tint : 'transparent',
              })}
            >
              {selectedUni ? (
                <View style={{ marginRight: 12 }}>
                  <Avatar url={selectedUni.avatar_url} name={selectedUni.name} size={32} shape="rounded" kind="university" />
                </View>
              ) : (
                <View style={{ marginRight: 12 }}>
                  <Icon name="university" size={22} color={colors.mutedLight} />
                </View>
              )}
              <Text
                style={{ flex: 1, fontSize: 16, fontWeight: selectedUni ? '600' : '400', color: selectedUni ? colors.navy : colors.mutedLight }}
                numberOfLines={1}
              >
                {selectedUni ? selectedUni.name : tr('createClub.chooseUniversity')}
              </Text>
              <Icon name="chevron-down" size={20} color={colors.navy} />
            </PressableScale>
          </View>

          <TextField
            label={tr('createClub.descriptionLabel')}
            value={description}
            onChangeText={setDescription}
            placeholder={tr('createClub.descriptionPlaceholder')}
            multiline
            height={120}
            maxLength={500}
            counter
          />

          <TextField
            label={tr('createClub.facebookLabel')}
            value={facebook}
            onChangeText={setFacebook}
            placeholder={tr('createClub.facebookPlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onFocus={scrollToBottomSoon}
          />

          <TextField
            label={tr('createClub.instagramLabel')}
            value={instagram}
            onChangeText={setInstagram}
            placeholder={tr('createClub.instagramPlaceholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            onFocus={scrollToBottomSoon}
          />
        </FadeIn>

        {result && <Banner>{result.message}</Banner>}
        {error && <Banner>{error}</Banner>}

        {!canSubmit && !submitting && missing.length > 0 && (
          <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 14 }}>
            {tr('createClub.stillNeeded')}: {missing.join(', ')}
          </Text>
        )}

        <Button
          label={submitting ? tr('createClub.verifying') : tr('createClub.submit')}
          size="lg"
          fullWidth
          loading={submitting}
          disabled={!canSubmit}
          onPress={submit}
        />
        {submitting && (
          <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 12 }}>
            {tr('createClub.searching')}
          </Text>
        )}

        <Text
          onPress={submitting ? undefined : backToStudent}
          suppressHighlighting
          accessibilityRole="button"
          style={{ textAlign: 'center', color: colors.muted, fontSize: 14, textDecorationLine: 'underline', marginTop: 24, paddingVertical: 8 }}
        >
          {tr('createClub.continueAsStudent')}
        </Text>
      </ScrollView>

      <UniversityPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        universities={universities}
        loading={loadingUnis}
        selectedId={selectedUni?.id}
        onSelect={(uni) => {
          setSelectedUni(uni);
          setPickerOpen(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}
