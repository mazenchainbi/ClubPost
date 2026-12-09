import { useTheme } from '../../lib/theme-context';
import { useLanguage } from '../../lib/language-context';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../lib/supabase';

import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import TextField from '../../components/ui/TextField';

const TOPICS = [
  { value: 'General', label: 'discussion.topicGeneral' },
  { value: 'Studies', label: 'discussion.topicStudies' },
  { value: 'Technology', label: 'discussion.topicTechnology' },
  { value: 'Campus', label: 'discussion.topicCampus' },
  { value: 'Events', label: 'discussion.topicEvents' },
] as const;

type EditableDiscussion = {
  id: number;
  title: string;
  content: string;
  topic: string;
  author_id: string;
};

export default function CreateDiscussionScreen() {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const editDiscussionId = params.id ? Number(params.id) : null;
  const isEditing = Number.isFinite(editDiscussionId) && editDiscussionId !== null && editDiscussionId > 0;
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [topic, setTopic] = useState('General');
  const [discussion, setDiscussion] = useState<EditableDiscussion | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditing) {
      setLoadingExisting(false);
      return;
    }
    if (!user?.id || editDiscussionId === null) return;

    let active = true;
    setLoadingExisting(true);
    supabase
      .from('discussions')
      .select('id, title, content, topic, author_id')
      .eq('id', editDiscussionId)
      .eq('author_id', user.id)
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (!active) return;
        if (loadError) {
          setError(loadError.message);
        } else if (!data) {
          setError(tr('discussion.loadFailed'));
        } else {
          const loaded = data as EditableDiscussion;
          setDiscussion(loaded);
          setTitle(loaded.title);
          setContent(loaded.content);
          setTopic(loaded.topic || 'General');
          setError(null);
        }
        setLoadingExisting(false);
      });

    return () => {
      active = false;
    };
  }, [editDiscussionId, isEditing, supabase, user?.id, tr]);

  const canSubmit =
    Boolean(user?.id) &&
    title.trim().length >= 5 &&
    content.trim().length >= 10 &&
    !saving &&
    !loadingExisting &&
    (isEditing ? Boolean(discussion) : true);

  const publish = async () => {
    if (!user?.id || !canSubmit) return;

    setSaving(true);
    setError(null);
    const authorName = user.fullName || user.username || user.primaryEmailAddress?.emailAddress?.split('@')[0] || 'Student';

    try {
      if (isEditing && editDiscussionId !== null && discussion) {
        const { data, error: updateError } = await supabase
          .from('discussions')
          .update({ title: title.trim(), content: content.trim(), topic })
          .eq('id', editDiscussionId)
          .eq('author_id', user.id)
          .select('id')
          .maybeSingle();

        if (updateError) throw new Error(`Discussion update: ${updateError.message}`);
        if (!data) throw new Error(tr('discussion.updateOwnershipFailed'));
      } else {
        const { error: insertError } = await supabase.from('discussions').insert({
          title: title.trim(),
          content: content.trim(),
          topic,
          author_id: user.id,
          author_name: authorName,
          author_avatar_url: user.imageUrl || null,
        });
        if (insertError) throw insertError;
      }
      router.back();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : isEditing ? tr('discussion.failedUpdate') : tr('discussion.failedPublish');
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const topPad = Platform.OS === 'android' ? insets.top + 12 : insets.top + 8;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: topPad }}
      behavior="padding"
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 18 }}>
        <Text
          onPress={saving ? undefined : () => router.back()}
          suppressHighlighting
          accessibilityRole="button"
          style={{ color: colors.muted, fontSize: 16, paddingVertical: 8, minWidth: 68 }}
        >
          {tr('common.cancel')}
        </Text>
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.navy }}>{isEditing ? tr('discussion.editTitle') : tr('discussion.newTitle')}</Text>
        <Button
          label={isEditing ? tr('common.save') : tr('editor.publish')}
          size="sm"
          loading={saving}
          disabled={!canSubmit}
          onPress={publish}
          style={{ minWidth: 76 }}
        />
      </View>

      {loadingExisting ? (
        <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 44 }} />
      ) : isEditing && !discussion ? (
        <View style={{ paddingHorizontal: 20 }}>
          {error ? <Banner>{error}</Banner> : <Banner kind="notice">{tr('discussion.loadFailed')}</Banner>}
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 36 }}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.navy, marginBottom: 9 }}>{tr('discussion.chooseTopic')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 20 }}>
            {TOPICS.map((item) => {
              const active = topic === item.value;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setTopic(item.value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 9,
                    borderRadius: 999,
                    marginRight: 8,
                    marginBottom: 8,
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.primary : colors.border,
                  }}
                >
                  <Text style={{ color: active ? colors.onPrimary : colors.muted, fontSize: 13, fontWeight: '700' }}>{tr(item.label)}</Text>
                </Pressable>
              );
            })}
          </View>

          <TextField
            label={tr('editor.title')}
            value={title}
            onChangeText={setTitle}
            placeholder={tr('discussion.titlePlaceholder')}
            maxLength={120}
            counter
          />
          <TextField
            label={tr('editor.description')}
            value={content}
            onChangeText={setContent}
            placeholder={tr('discussion.descriptionPlaceholder')}
            multiline
            height={190}
            maxLength={4000}
            counter
            hint={tr('discussion.respectHint')}
          />

          {error ? <Banner>{error}</Banner> : null}
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 2 }}>
            {tr('discussion.communityVisible')}
          </Text>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
