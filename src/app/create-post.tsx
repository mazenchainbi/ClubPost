import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSupabase } from '../../lib/supabase';
import { useApp } from '../../lib/app-context';
import { useKeyboard } from '../../lib/use-keyboard';
import { colors, radii, type as t } from '../../lib/theme';
import Avatar from '../../components/Avatar';
import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import FadeIn from '../../components/ui/FadeIn';
import IconButton from '../../components/ui/IconButton';
import Icon from '../../components/ui/Icon';
import PressableScale from '../../components/ui/PressableScale';
import TextField from '../../components/ui/TextField';

const BUCKET_NAME = 'post-images';

export default function CreatePostScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const supabase = useSupabase();
  const { user } = useUser();
  const { myClub } = useApp();
  const keyboard = useKeyboard();

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [pickingImage, setPickingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canPost = myClub?.status === 'approved';
  const busy = saving || pickingImage;
  const canSubmit = canPost && Boolean(user?.id) && (Boolean(imageUri) || content.trim().length > 0) && !busy;

  const pickImage = async () => {
    if (busy) return;
    setError(null);
    setPickingImage(true);

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError('Please allow photo library access to attach an image.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        setImageUri(result.assets[0].uri);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not open photo library.';
      setError(message);
    } finally {
      setPickingImage(false);
    }
  };

  const uploadPostImage = async (uri: string, clubId: number): Promise<string> => {
    const cleanUri = uri.split('?')[0];
    const rawExt = cleanUri.split('.').pop()?.toLowerCase() ?? 'jpg';
    const ext = rawExt === 'jpeg' ? 'jpg' : ['jpg', 'png', 'webp'].includes(rawExt) ? rawExt : 'jpg';
    const contentType = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const filePath = `club-${clubId}/${Date.now()}.${ext}`;

    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Could not read the selected image file.');
    }
    const blob = await response.blob();

    const { error: uploadError } = await supabase.storage.from(BUCKET_NAME).upload(filePath, blob, {
      contentType,
      upsert: false,
    });

    if (uploadError) {
      throw new Error(`Storage upload: ${uploadError.message}`);
    }

    const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
    if (!data?.publicUrl) {
      throw new Error('Could not get public image URL.');
    }

    return data.publicUrl;
  };

  const publish = async () => {
    if (!myClub || !user?.id || !canSubmit) return;

    setSaving(true);
    setError(null);

    try {
      const imageUrl = imageUri ? await uploadPostImage(imageUri, myClub.id) : null;

      const { error: insertError } = await supabase.from('posts').insert({
        club_id: myClub.id,
        author_id: user.id,
        image_url: imageUrl,
        content: content.trim(),
      });

      if (insertError) {
        throw new Error(`Posts insert: ${insertError.message}`);
      }

      router.back();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to publish post.';
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  // iOS draws modals below the status bar; Android draws them under it.
  const topPad = Platform.OS === 'android' ? insets.top + 12 : 20;

  const blockedMessage =
    myClub?.status === 'pending'
      ? 'Your club is still under review. You can post as soon as it is approved.'
      : myClub?.status === 'rejected'
        ? 'Your club request was rejected, so posting is unavailable.'
        : 'Only verified clubs can post.';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg, paddingTop: topPad }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 18 }}>
        <Text
          onPress={busy ? undefined : () => router.back()}
          suppressHighlighting
          accessibilityRole="button"
          style={{ color: colors.muted, fontSize: 16, paddingVertical: 8, minWidth: 68 }}
        >
          Cancel
        </Text>

        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.navy }}>New post</Text>

        <Button label="Post" size="sm" loading={saving} disabled={!canSubmit} onPress={publish} style={{ minWidth: 68 }} />
      </View>

      {!canPost ? (
        <View style={{ paddingHorizontal: 20 }}>
          <Banner kind="notice">{blockedMessage}</Banner>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 40 + (Platform.OS === 'android' ? keyboard.height : 0),
          }}
        >
          <FadeIn style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
            <Avatar url={myClub.avatar_url} name={myClub.name} size={36} shape="rounded" />
            <View style={{ marginLeft: 10, flex: 1 }}>
              <Text style={[t.caption]}>Posting as</Text>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.navy }} numberOfLines={1}>
                {myClub.name}
              </Text>
            </View>
          </FadeIn>

          {/* 1. Image first */}
          {imageUri ? (
            <FadeIn style={{ marginBottom: 18 }}>
              <View>
                <Image
                  source={{ uri: imageUri }}
                  style={{ width: '100%', height: 320, borderRadius: radii.lg, backgroundColor: colors.tint }}
                  resizeMode="cover"
                />
                <IconButton
                  icon="x"
                  label="Remove photo"
                  size={34}
                  disabled={busy}
                  onPress={() => setImageUri(null)}
                  style={{ position: 'absolute', top: 10, right: 10 }}
                />
              </View>
              <Text
                onPress={busy ? undefined : pickImage}
                suppressHighlighting
                accessibilityRole="button"
                style={{ alignSelf: 'center', color: colors.primary, fontWeight: '600', fontSize: 14, paddingVertical: 10 }}
              >
                Change photo
              </Text>
            </FadeIn>
          ) : (
            <PressableScale
              onPress={pickImage}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel="Add a photo"
              scaleTo={0.985}
              style={{
                marginBottom: 18,
                backgroundColor: colors.surface,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: '#B7CCF5',
                borderRadius: radii.lg,
              }}
              contentStyle={({ pressed }) => ({
                height: 190,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radii.lg - 2,
                backgroundColor: pressed ? colors.tint : 'transparent',
              })}
            >
              {pickingImage ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <>
                  <View
                    style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}
                  >
                    <Icon name="image" size={26} color={colors.primary} />
                  </View>
                  <Text style={{ color: colors.navy, fontWeight: '700', fontSize: 16 }}>Add a photo</Text>
                  <Text style={{ color: colors.muted, fontSize: 13, marginTop: 3 }}>Tap to choose from your gallery</Text>
                </>
              )}
            </PressableScale>
          )}

          {/* 2. Description below image */}
          <TextField
            value={content}
            onChangeText={setContent}
            editable={!busy}
            placeholder="Write a description…"
            multiline
            height={150}
            maxLength={2000}
            counter
          />

          {error && <Banner>{error}</Banner>}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
