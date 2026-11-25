import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@clerk/expo';
import { useSupabase } from '../../lib/supabase';
import { useApp } from '../../lib/app-context';
import Avatar from '../../components/Avatar';

type University = { id: number; name: string; avatar_url: string | null };
type Result = { status: 'approved' | 'pending' | 'rejected' | 'duplicate' | 'invalid'; message: string };

const inputClass =
  'bg-white border border-[#E8E1D9] rounded-2xl px-4 py-3 text-base text-[#3D3D3D] mb-4';

export default function CreateClubScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { getToken } = useAuth();
  const { refresh, chooseRole, myClub } = useApp();

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  const [universities, setUniversities] = useState<University[]>([]);
  const [selectedUni, setSelectedUni] = useState<University | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uniSearch, setUniSearch] = useState('');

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
      .then(({ data }) => setUniversities(data ?? []));
  }, []);

  // Track the keyboard height so the form can always scroll above it
  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvt, (e) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvt, () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const filteredUnis = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    return q ? universities.filter((u) => u.name.toLowerCase().includes(q)) : universities;
  }, [universities, uniSearch]);

  const canSubmit = name.trim().length >= 3 && description.trim().length >= 10 && !!selectedUni && !submitting;

  // Tell the user exactly why the button is disabled
  const missing = [
    name.trim().length < 3 && 'a club name (3+ characters)',
    !selectedUni && 'a university',
    description.trim().length < 10 && 'a description (10+ characters)',
  ].filter(Boolean) as string[];

  const scrollToBottomSoon = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 150);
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
      let detail: string = data?.error ?? fnError?.message ?? 'Unknown error';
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
      setError(`Verification failed: ${detail}`);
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
    <KeyboardAvoidingView
      className="flex-1 bg-[#FAF7F2]"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        ref={scrollRef}
        className="flex-1 px-5 pt-16"
        // On Android the KeyboardAvoidingView does nothing, so we add the
        // keyboard height as extra scrollable space ourselves.
        contentContainerStyle={{
          paddingBottom: 60 + (Platform.OS === 'android' ? keyboardHeight : 0),
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      >
        <Text className="text-3xl font-bold text-[#3D3D3D]">Register your club</Text>
        <Text className="text-[#8A8A8A] text-base mt-1 mb-6">
          We check that your club is real and not already registered.
        </Text>

        {myClub?.status === 'rejected' && (
          <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
            <Text className="text-red-600 text-sm">
              Your previous request was rejected. {myClub.ai_reasoning ?? ''} You can submit a corrected one.
            </Text>
          </View>
        )}

        <Text className="text-[#4A4A4A] font-semibold text-sm mb-2">Club name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="e.g. Robotics Club"
          placeholderTextColor="#8A8A8A"
          maxLength={80}
          className={inputClass}
        />

        <Text className="text-[#4A4A4A] font-semibold text-sm mb-2">University</Text>
        <Pressable
          onPress={() => setPickerOpen(true)}
          className="flex-row items-center bg-white border border-[#E8E1D9] rounded-2xl px-4 py-3 mb-4"
        >
          <Text
            className={`text-base flex-1 ${selectedUni ? 'text-[#3D3D3D] font-semibold' : 'text-[#8A8A8A]'}`}
            numberOfLines={1}
          >
            {selectedUni ? selectedUni.name : 'Select a university'}
          </Text>
          <Text className="text-[#C56A53] text-lg ml-3">▾</Text>
        </Pressable>

        <Text className="text-[#4A4A4A] font-semibold text-sm mb-2">Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="What does your club do?"
          placeholderTextColor="#8A8A8A"
          multiline
          maxLength={500}
          textAlignVertical="top"
          onFocus={scrollToBottomSoon}
          className={`${inputClass} h-28`}
        />

        <Text className="text-[#4A4A4A] font-semibold text-sm mb-2">
          Facebook page (optional, but helps approval)
        </Text>
        <TextInput
          value={facebook}
          onChangeText={setFacebook}
          placeholder="facebook.com/yourclub"
          placeholderTextColor="#8A8A8A"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onFocus={scrollToBottomSoon}
          className={inputClass}
        />

        <Text className="text-[#4A4A4A] font-semibold text-sm mb-2">
          Instagram account (optional, but helps approval)
        </Text>
        <TextInput
          value={instagram}
          onChangeText={setInstagram}
          placeholder="instagram.com/yourclub"
          placeholderTextColor="#8A8A8A"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onFocus={scrollToBottomSoon}
          className={inputClass}
        />

        {result && (
          <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
            <Text className="text-red-600 text-sm">{result.message}</Text>
          </View>
        )}
        {error && (
          <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
            <Text className="text-red-600 text-sm">{error}</Text>
          </View>
        )}

        {!canSubmit && !submitting && missing.length > 0 && (
          <Text className="text-center text-[#8A8A8A] text-sm mb-3">
            Still needed: {missing.join(', ')}
          </Text>
        )}

        <Pressable
          onPress={submit}
          disabled={!canSubmit}
          className={`items-center py-4 rounded-full ${canSubmit ? 'bg-[#C56A53]' : 'bg-[#E3C4BB]'}`}
        >
          {submitting ? (
            <View className="flex-row items-center">
              <ActivityIndicator color="#fff" />
              <Text className="text-white font-bold text-base ml-3">Verifying your club…</Text>
            </View>
          ) : (
            <Text className="text-white font-bold text-base">Submit for verification</Text>
          )}
        </Pressable>
        {submitting && (
          <Text className="text-center text-[#8A8A8A] text-sm mt-3">
            Our AI is searching the web for your club. This can take up to a minute.
          </Text>
        )}

        <Pressable onPress={backToStudent} disabled={submitting} className="items-center mt-6 py-2">
          <Text className="text-[#8A8A8A] text-sm underline">I'm not a club — continue as a student</Text>
        </Pressable>
      </ScrollView>

      {/* University picker */}
      <Modal visible={pickerOpen} transparent animationType="fade" onRequestClose={() => setPickerOpen(false)}>
        <Pressable className="flex-1 bg-black/40 justify-start pt-24 px-6" onPress={() => setPickerOpen(false)}>
          <Pressable className="bg-white rounded-3xl pt-4 pb-2 max-h-[65%]" onPress={() => {}}>
            <View className="flex-row items-center bg-[#FAF7F2] border border-[#E8E1D9] rounded-2xl px-4 mx-4 mb-2">
              <Text className="text-[#8A8A8A] mr-2">🔍</Text>
              <TextInput
                value={uniSearch}
                onChangeText={setUniSearch}
                placeholder="Search university..."
                placeholderTextColor="#8A8A8A"
                autoCorrect={false}
                className="flex-1 py-3 text-base text-[#3D3D3D]"
              />
            </View>
            <FlatList
              data={filteredUnis}
              keyExtractor={(item) => item.id.toString()}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    setSelectedUni(item);
                    setPickerOpen(false);
                    setUniSearch('');
                  }}
                  className="flex-row items-center px-5 py-3 active:bg-[#F3EEE8]"
                >
                  <View className="mr-3">
                    <Avatar url={item.avatar_url} name={item.name} size={40} />
                  </View>
                  <Text className="text-base flex-1 text-[#3D3D3D]">{item.name}</Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <Text className="text-center text-[#8A8A8A] py-6">No university matches your search.</Text>
              }
            />
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}