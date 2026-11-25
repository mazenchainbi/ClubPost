import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp, Role } from '../../lib/app-context';

export default function OnboardingScreen() {
  const router = useRouter();
  const { chooseRole } = useApp();
  const [saving, setSaving] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (role: Role) => {
    setSaving(role);
    setError(null);
    const err = await chooseRole(role);
    setSaving(null);
    if (err) {
      setError(err);
      return;
    }
    router.replace(role === 'club' ? '/create-club' : '/(tabs)');
  };

  const Option = ({
    role,
    emoji,
    title,
    subtitle,
  }: {
    role: Role;
    emoji: string;
    title: string;
    subtitle: string;
  }) => (
    <Pressable
      onPress={() => pick(role)}
      disabled={saving !== null}
      className="bg-white border border-[#E8E1D9] rounded-3xl p-6 mb-4 active:bg-[#F3EEE8]"
    >
      <View className="flex-row items-center">
        <Text className="text-4xl mr-4">{emoji}</Text>
        <View className="flex-1">
          <Text className="text-xl font-bold text-[#3D3D3D]">{title}</Text>
          <Text className="text-[#8A8A8A] mt-1 leading-5">{subtitle}</Text>
        </View>
        {saving === role && <ActivityIndicator color="#C56A53" />}
      </View>
    </Pressable>
  );

  return (
    <View className="flex-1 bg-[#FAF7F2] pt-24 px-5">
      <Text className="text-3xl font-bold text-[#3D3D3D]">Welcome 👋</Text>
      <Text className="text-[#8A8A8A] text-base mt-1 mb-8">How will you use the app?</Text>

      <Option
        role="user"
        emoji="🎓"
        title="I'm a student"
        subtitle="Discover clubs, follow them and see their posts."
      />
      <Option
        role="club"
        emoji="🏛️"
        title="I represent a club"
        subtitle="Register your club (we verify it) and post to your followers."
      />

      {error && (
        <View className="bg-red-50 border border-red-200 rounded-2xl p-4">
          <Text className="text-red-600 text-sm">{error}</Text>
        </View>
      )}
    </View>
  );
}