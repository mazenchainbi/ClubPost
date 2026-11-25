import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';

// Round avatar: shows the image, or the first letter if missing / failed to load
export default function Avatar({
  url,
  name,
  size = 44,
}: {
  url?: string | null;
  name: string;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  if (url && !failed) {
    return (
      <Image
        source={{ uri: url }}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: '#E8E1D9' }}
      />
    );
  }

  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="bg-[#F6E7E2] items-center justify-center"
    >
      <Text className="text-[#C56A53] font-bold" style={{ fontSize: size * 0.42 }}>
        {name?.trim().charAt(0).toUpperCase() || '?'}
      </Text>
    </View>
  );
}