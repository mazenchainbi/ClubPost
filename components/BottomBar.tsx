import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import Icon, { type IconName } from './ui/Icon';
import Avatar from './Avatar';
import { colors, shadows } from '../lib/theme';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  clubs: { label: 'Clubs', icon: 'users' },
  messages: { label: 'Messages', icon: 'message' },
  profile: { label: 'Profile', icon: 'user' },
};

// Minimal shape of what the tab navigator passes to a custom tab bar.
// (Declared locally so we don't depend on @react-navigation packages directly.)
type BarProps = {
  state: { index: number; routes: { key: string; name: string; params?: object }[] };
  navigation?: any;
};

// Where each tab lives. Used when the router doesn't hand us a `navigation` object.
const HREFS: Record<string, string> = {
  index: '/(tabs)',
  clubs: '/(tabs)/clubs',
  messages: '/(tabs)/messages',
  profile: '/(tabs)/profile',
};

function TabButton({
  name,
  focused,
  onPress,
}: {
  name: string;
  focused: boolean;
  onPress: () => void;
}) {
  const cfg = TABS[name];
  const { user } = useUser();
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: focused ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [focused, progress]);

  const activeOpacity = progress;
  const inactiveOpacity = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const iconScale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });
  const indicatorScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] });

  const avatarName = user?.firstName ?? user?.fullName ?? '?';
  const stack = (active: boolean) =>
    name === 'profile' ? (
      <Avatar url={user?.imageUrl} name={avatarName} size={26} kind="user" ring={active ? colors.primary : 'transparent'} />
    ) : (
      <Icon name={cfg.icon} size={24} color={active ? colors.primary : colors.mutedLight} strokeWidth={active ? 2.3 : 1.9} />
    );

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={cfg.label}
      accessibilityState={{ selected: focused }}
      style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}
    >
      <Animated.View style={{ height: 28, width: 28, alignItems: 'center', justifyContent: 'center', transform: [{ scale: iconScale }] }}>
        <Animated.View style={{ opacity: inactiveOpacity }}>{stack(false)}</Animated.View>
        <Animated.View style={{ position: 'absolute', opacity: activeOpacity }}>{stack(true)}</Animated.View>
      </Animated.View>

      <View style={{ marginTop: 3, height: 16, alignSelf: 'stretch', justifyContent: 'center' }}>
        <Animated.Text style={{ opacity: inactiveOpacity, textAlign: 'center', fontSize: 11.5, fontWeight: '500', color: colors.mutedLight }}>
          {cfg.label}
        </Animated.Text>
        <Animated.Text
          style={{ position: 'absolute', left: 0, right: 0, opacity: activeOpacity, textAlign: 'center', fontSize: 11.5, fontWeight: '700', color: colors.primary }}
        >
          {cfg.label}
        </Animated.Text>
      </View>

      <Animated.View
        style={{
          marginTop: 4,
          height: 3,
          width: 26,
          borderRadius: 2,
          backgroundColor: colors.primary,
          opacity: activeOpacity,
          transform: [{ scaleX: indicatorScale }],
        }}
      />
    </Pressable>
  );
}

// Custom bottom navigation matching the ClubPost design (replaces the native tab bar).
export default function BottomBar({ state, navigation }: BarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <View
      style={[
        {
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 8),
          paddingHorizontal: 8,
        },
        shadows.bar,
      ]}
    >
      {state.routes.map((route, index) => {
        if (!TABS[route.name]) return null;
        const focused = state.index === index;

        const onPress = () => {
          if (focused) return;
          // Some Expo Router versions don't pass `navigation` to custom tab bars
          if (navigation?.emit && navigation?.navigate) {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!event.defaultPrevented) navigation.navigate(route.name, route.params);
          } else {
            router.navigate(HREFS[route.name] as any);
          }
        };

        return <TabButton key={route.key} name={route.name} focused={focused} onPress={onPress} />;
      })}
    </View>
  );
}
