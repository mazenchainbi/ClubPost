import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useSupabase } from '../../lib/supabase';
import { useApp } from '../../lib/app-context';
import { useUser } from '@clerk/expo';

const BUCKET_NAME = 'post-images';

export default function CreatePostScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { myClub } = useApp();

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [pickingImage, setPickingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  

  const canPost = myClub?.status === 'approved';
  const busy = saving || pickingImage;
  const { user } = useUser();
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

    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, blob, {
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

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-[#FAF7F2] px-5 pt-8"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View className="flex-row items-center justify-between mb-6">
        <Pressable onPress={() => router.back()} disabled={busy} hitSlop={10}>
          <Text className="text-[#8A8A8A] text-base">Cancel</Text>
        </Pressable>

        <Text className="text-lg font-bold text-[#3D3D3D]">New post</Text>

        <Pressable
          onPress={publish}
          disabled={!canSubmit}
          className={`px-5 py-2 rounded-full min-w-[68px] items-center ${
            canSubmit ? 'bg-[#C56A53]' : 'bg-[#E3C4BB]'
          }`}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text className="text-white font-bold">Post</Text>
          )}
        </Pressable>
      </View>

      {!canPost ? (
        <View className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <Text className="text-amber-800 text-sm">
            Only verified clubs can post. Your club is still under review.
          </Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 48 }}
        >
          <Text className="text-[#8A8A8A] mb-3">Posting as {myClub.name}</Text>

          {/* 1. Image first */}
          {imageUri ? (
            <View className="mb-4">
              <Image
                source={{ uri: imageUri }}
                className="w-full h-80 rounded-2xl bg-[#EFEAE3]"
                resizeMode="cover"
              />
              <View className="flex-row justify-end gap-5 mt-2">
                <Pressable onPress={pickImage} disabled={busy} hitSlop={8}>
                  <Text className="text-[#C56A53] font-semibold text-sm">Change photo</Text>
                </Pressable>
                <Pressable
                  onPress={() => setImageUri(null)}
                  disabled={busy}
                  hitSlop={8}
                >
                  <Text className="text-[#8A8A8A] font-semibold text-sm">Remove</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={pickImage}
              disabled={busy}
              className="w-full h-52 bg-white border border-dashed border-[#D8CFC4] rounded-2xl items-center justify-center mb-4 active:bg-[#F3EEE8]"
            >
              {pickingImage ? (
                <ActivityIndicator color="#C56A53" />
              ) : (
                <>
                  <Text className="text-3xl mb-2">📷</Text>
                  <Text className="text-[#3D3D3D] font-semibold text-base">Add a photo</Text>
                  <Text className="text-[#8A8A8A] text-xs mt-1">
                    Tap to choose from your gallery
                  </Text>
                </>
              )}
            </Pressable>
          )}

          {/* 2. Description below image */}
          <TextInput
            value={content}
            onChangeText={setContent}
            editable={!busy}
            placeholder="Write a description..."
            placeholderTextColor="#8A8A8A"
            multiline
            maxLength={2000}
            textAlignVertical="top"
            className="bg-white border border-[#E8E1D9] rounded-2xl p-4 text-base text-[#3D3D3D] h-36"
          />
          <Text className="text-right text-[#8A8A8A] text-xs mt-1">
            {content.length}/2000
          </Text>

          {error && (
            <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mt-4">
              <Text className="text-red-600 text-sm">{error}</Text>
            </View>
          )}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
