import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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

type EventCategory = 'project' | 'workshop' | 'meetup' | 'football' | 'other';

const CATEGORIES: { key: EventCategory; icon: 'code' | 'book-open' | 'users' | 'activity' | 'calendar' }[] = [
  { key: 'project', icon: 'code' },
  { key: 'workshop', icon: 'book-open' },
  { key: 'meetup', icon: 'users' },
  { key: 'football', icon: 'activity' },
  { key: 'other', icon: 'calendar' },
];

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  colors,
  multiline = false,
  maxLength,
  keyboardType,
  hint,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  colors: ReturnType<typeof useTheme>['colors'];
  multiline?: boolean;
  maxLength: number;
  keyboardType?: 'default' | 'number-pad';
  hint?: string;
}) {
  return (
    <View style={{ marginBottom: 18 }}>
      <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginBottom: 8 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedLight}
        maxLength={maxLength}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={{
          minHeight: multiline ? 124 : 50,
          maxHeight: multiline ? 220 : undefined,
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 14,
          paddingHorizontal: 14,
          paddingVertical: multiline ? 13 : 0,
          color: colors.text,
          fontSize: 15,
          textAlign: I18nManager.isRTL ? 'right' : 'left',
        }}
      />
      {hint ? <Text style={{ color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 6 }}>{hint}</Text> : null}
    </View>
  );
}

export default function CreateEventScreen() {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();

  const [category, setCategory] = useState<EventCategory>('project');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [capacity, setCapacity] = useState('10');
  const [schedule, setSchedule] = useState('');
  const [location, setLocation] = useState('');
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
    const participantLimit = Number(capacity);

    if (!user?.id) {
      setErrorMessage(tr('activities.eventSignIn'));
      return;
    }
    if (cleanTitle.length < 4 || cleanTitle.length > 100) {
      setErrorMessage(tr('activities.eventTitleInvalid'));
      return;
    }
    if (cleanDescription.length < 10 || cleanDescription.length > 2000) {
      setErrorMessage(tr('activities.eventDescriptionInvalid'));
      return;
    }
    if (!Number.isInteger(participantLimit) || participantLimit < 2 || participantLimit > 500) {
      setErrorMessage(tr('activities.eventCapacityInvalid'));
      return;
    }
    if (schedule.trim().length > 120 || location.trim().length > 160) {
      setErrorMessage(tr('activities.eventDetailsHint'));
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    try {
      const { error } = await supabase.rpc('create_event', {
        p_title: cleanTitle,
        p_description: cleanDescription,
        p_category: category,
        p_max_participants: participantLimit,
        p_schedule: schedule.trim() || null,
        p_location: location.trim() || null,
        p_creator_name: user.fullName || user.username || user.firstName || tr('common.student'),
        p_creator_avatar_url: user.imageUrl || null,
      });
      if (error) throw error;
      Alert.alert(tr('activities.eventCreated'), undefined, [
        { text: tr('common.close'), onPress: close },
      ]);
    } catch (error: unknown) {
      setErrorMessage(error instanceof Error ? error.message : tr('activities.eventCreateFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior="padding"
    >
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('common.back')} style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
          <Icon name="arrow-left" size={21} color={colors.primary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontSize: 20, fontWeight: '900' }}>{tr('activities.createEvent')}</Text>
          <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{tr('activities.eventDetailsHint')}</Text>
        </View>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 20) + 24 }}
      >
        <Text style={{ color: colors.text, fontSize: 13, fontWeight: '800', marginBottom: 9 }}>{tr('activities.eventCategory')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
          {CATEGORIES.map((item) => {
            const selected = category === item.key;
            const label = item.key === 'project' ? tr('activities.eventProject')
              : item.key === 'workshop' ? tr('activities.eventWorkshop')
              : item.key === 'meetup' ? tr('activities.eventMeetup')
              : item.key === 'football' ? tr('activities.eventFootball')
              : tr('activities.eventOther');
            return (
              <Pressable
                key={item.key}
                onPress={() => setCategory(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 42, borderRadius: 13, backgroundColor: selected ? colors.primary : colors.surface, borderWidth: 1, borderColor: selected ? colors.primary : colors.border }}
              >
                <Icon name={item.icon} size={15} color={selected ? colors.onPrimary : colors.muted} />
                <Text style={{ marginLeft: 7, fontSize: 12, fontWeight: '700', color: selected ? colors.onPrimary : colors.text }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Field label={tr('activities.eventTitle')} value={title} onChangeText={setTitle} placeholder={tr('activities.eventTitlePlaceholder')} colors={colors} maxLength={100} />
        <Field label={tr('activities.eventDescription')} value={description} onChangeText={setDescription} placeholder={tr('activities.eventDescriptionPlaceholder')} colors={colors} multiline maxLength={2000} />
        <Field label={tr('activities.eventCapacity')} value={capacity} onChangeText={(value) => setCapacity(value.replace(/[^0-9]/g, '').slice(0, 3))} placeholder="10" colors={colors} keyboardType="number-pad" maxLength={3} hint={tr('activities.eventCapacityHint')} />
        <Field label={tr('activities.eventSchedule')} value={schedule} onChangeText={setSchedule} placeholder={tr('activities.eventSchedulePlaceholder')} colors={colors} maxLength={120} />
        <Field label={tr('activities.eventLocation')} value={location} onChangeText={setLocation} placeholder={tr('activities.eventLocationPlaceholder')} colors={colors} maxLength={160} />

        {errorMessage ? (
          <View style={{ padding: 12, borderRadius: 12, backgroundColor: colors.dangerBg, borderWidth: 1, borderColor: colors.dangerBorder, marginBottom: 14 }}>
            <Text style={{ color: colors.danger, fontSize: 13, lineHeight: 19 }}>{errorMessage}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={submit}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={tr('activities.createEvent')}
          style={{ minHeight: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', backgroundColor: colors.primary, opacity: saving ? 0.75 : 1 }}
        >
          {saving ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Icon name="plus" size={19} color={colors.onPrimary} />}
          <Text style={{ color: colors.onPrimary, fontSize: 15, fontWeight: '800', marginLeft: 8 }}>{tr('activities.createEvent')}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
