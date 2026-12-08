import { useTheme } from '../../lib/theme-context';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';


// Tabs with an underline that slides to the selected tab.
export default function UnderlineTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, tabs.findIndex((t) => t.key === value));
  const position = useRef(new Animated.Value(index)).current;

  useEffect(() => {
    Animated.timing(position, {
      toValue: index,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [index, position]);

  const tabWidth = width / tabs.length;
  const translateX = position.interpolate({ inputRange: [0, 1], outputRange: [0, tabWidth] });

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border }}
    >
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 13 }}
          >
            <Text style={{ fontSize: 15, fontWeight: active ? '700' : '500', color: active ? colors.primary : colors.muted }}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}

      {width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            bottom: -1,
            left: 0,
            width: tabWidth,
            alignItems: 'center',
            transform: [{ translateX }],
          }}
        >
          <View style={{ height: 3, width: '60%', borderRadius: 2, backgroundColor: colors.primary }} />
        </Animated.View>
      )}
    </View>
  );
}
