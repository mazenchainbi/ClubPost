import { useTheme } from '../../lib/theme-context';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../lib/supabase';

import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import TextField from '../../components/ui/TextField';

const TOPICS = ['General', 'Studies', 'Technology', 'Campus', 'Events'];

type EditableDiscussion = {
  id: number;
  title: string;
  content: string;
  topic: string;
  author_id: string;
};

export default function CreateDiscussionScreen() {
  const { colors } = useTheme();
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
          setError('This discussion was not found or you are not allowed to edit it.');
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
  }, [editDiscussionId, isEditing, supabase, user?.id]);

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
        if (!data) throw new Error('This discussion could not be updated. Check the discussion ownership policy in Supabase.');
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
      const message = err instanceof Error ? err.message : isEditing ? 'Could not update your discussion.' : 'Could not publish your discussion.';
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  const topPad = Platform.OS === 'android' ? insets.top + 12 : insets.top + 8;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: topPad }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 18 }}>
        <Text
          onPress={saving ? undefined : () => router.back()}
          suppressHighlighting
          accessibilityRole="button"
          style={{ color: colors.muted, fontSize: 16, paddingVertical: 8, minWidth: 68 }}
        >
          Cancel
        </Text>
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.navy }}>{isEditing ? 'Edit discussion' : 'New discussion'}</Text>
        <Button
          label={isEditing ? 'Save' : 'Publish'}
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
          {error ? <Banner>{error}</Banner> : <Banner kind="notice">Could not load this discussion.</Banner>}
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 36 }}
        >
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.navy, marginBottom: 9 }}>Choose a topic</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 20 }}>
            {TOPICS.map((item) => {
              const active = topic === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => setTopic(item)}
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
                  <Text style={{ color: active ? colors.onPrimary : colors.muted, fontSize: 13, fontWeight: '700' }}>{item}</Text>
                </Pressable>
              );
            })}
          </View>

          <TextField
            label="Title"
            value={title}
            onChangeText={setTitle}
            placeholder="What do you want to discuss?"
            maxLength={120}
            counter
          />
          <TextField
            label="Description"
            value={content}
            onChangeText={setContent}
            placeholder="Add context and details to get the conversation started..."
            multiline
            height={190}
            maxLength={4000}
            counter
            hint="Be respectful and keep the discussion constructive."
          />

          {error ? <Banner>{error}</Banner> : null}
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 2 }}>
            Your discussion will be visible to everyone in the ClubPost community.
          </Text>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
