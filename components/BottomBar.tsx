import { useTheme } from '../lib/theme-context';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import Icon, { type IconName } from './ui/Icon';
import Avatar from './Avatar';


const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Home', icon: 'home' },
  clubs: { label: 'Clubs', icon: 'users' },
  messages: { label: 'Messages', icon: 'message' },
  profile: { label: 'Profile', icon: 'user' },
};

type BarProps = {
  state: { index: number; routes: { key: string; name: string; params?: object }[] };
  navigation?: any;
};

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
  avatarUrl,
  avatarName,
}: {
  name: string;
  focused: boolean;
  onPress: () => void;
  avatarUrl?: string;
  avatarName: string;
}) {
  const { colors } = useTheme();
  const cfg = TABS[name];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={cfg.label}
      accessibilityState={{ selected: focused }}
      style={{ flex: 1, alignItems: 'center', paddingVertical: 2 }}
    >
      <View style={{ height: 28, width: 28, alignItems: 'center', justifyContent: 'center' }}>
        {name === 'profile' ? (
          <Avatar url={avatarUrl} name={avatarName} size={26} kind="user" ring={focused ? colors.primary : undefined} />
        ) : (
          <Icon name={cfg.icon} size={24} color={focused ? colors.primary : colors.mutedLight} strokeWidth={focused ? 2.3 : 1.9} />
        )}
      </View>

      <Text
        style={{
          marginTop: 3,
          height: 16,
          textAlign: 'center',
          fontSize: 11.5,
          fontWeight: focused ? '700' : '500',
          color: focused ? colors.primary : colors.mutedLight,
        }}
      >
        {cfg.label}
      </Text>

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
}

// Lightweight custom tab bar: no per-tab animation loops or duplicate icon/avatar trees.
export default function BottomBar({ state, navigation }: BarProps) {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useUser();
  const avatarName = user?.firstName ?? user?.fullName ?? '?';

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
          if (navigation?.emit && navigation?.navigate) {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!event.defaultPrevented) navigation.navigate(route.name, route.params);
          } else {
            router.navigate(HREFS[route.name] as any);
          }
        };

        return (
          <TabButton
            key={route.key}
            name={route.name}
            focused={focused}
            onPress={onPress}
            avatarUrl={user?.imageUrl}
            avatarName={avatarName}
          />
        );
      })}
    </View>
  );
}
