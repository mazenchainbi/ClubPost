import { Pressable, Text, View } from 'react-native';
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

// Custom bottom navigation matching the ClubPost design (replaces the native tab bar).
export default function BottomBar({ state, navigation }: BarProps) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useUser();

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
        const cfg = TABS[route.name];
        if (!cfg) return null;
        const focused = state.index === index;
        const color = focused ? colors.primary : colors.mutedLight;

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

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={cfg.label}
            accessibilityState={{ selected: focused }}
            style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}
          >
            <View style={{ height: 28, justifyContent: 'center' }}>
              {route.name === 'profile' ? (
                <Avatar
                  url={user?.imageUrl}
                  name={user?.firstName ?? user?.fullName ?? '?'}
                  size={26}
                  kind="user"
                  ring={focused ? colors.primary : 'transparent'}
                />
              ) : (
                <Icon name={cfg.icon} size={24} color={color} strokeWidth={focused ? 2.3 : 1.9} />
              )}
            </View>
            <Text style={{ fontSize: 11.5, marginTop: 3, color, fontWeight: focused ? '700' : '500' }}>{cfg.label}</Text>
            <View
              style={{
                marginTop: 4,
                height: 3,
                width: 26,
                borderRadius: 2,
                backgroundColor: focused ? colors.primary : 'transparent',
              }}
            />
          </Pressable>
        );
      })}
    </View>
  );
}