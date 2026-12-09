
import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useTheme } from '../lib/theme-context';
import { useLanguage } from '../lib/language-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import Icon, { type IconName } from './ui/Icon';
import Avatar from './Avatar';

const TABS = {
  index: { label: 'nav.home', icon: 'home' },
  clubs: { label: 'nav.clubs', icon: 'users' },
  activities: { label: 'nav.activities', icon: 'activity' },
  messages: { label: 'nav.messages', icon: 'message' },
  profile: { label: 'nav.profile', icon: 'user' },
} as const;

type TabName = keyof typeof TABS;

function isTabName(name: string): name is TabName {
  return Object.prototype.hasOwnProperty.call(TABS, name);
}

type BarProps = {
  state: {
    index: number;
    routes: {
      key: string;
      name: string;
      params?: object;
    }[];
  };
  navigation?: any;
};

const HREFS: Record<TabName, string> = {
  index: '/(tabs)',
  clubs: '/(tabs)/clubs',
  activities: '/(tabs)/activities',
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
  name: TabName;
  focused: boolean;
  onPress: () => void;
  avatarUrl?: string;
  avatarName: string;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();

  const cfg = TABS[name];

  const focusProgress = useRef(
    new Animated.Value(focused ? 1 : 0)
  ).current;

  useEffect(() => {
    const animation = Animated.timing(focusProgress, {
      toValue: focused ? 1 : 0,
      duration: 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });

    animation.start();

    return () => animation.stop();
  }, [focusProgress, focused]);

  const iconScale = focusProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.06],
  });

  const indicatorScale = focusProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.65, 1],
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t(cfg.label)}
      accessibilityState={{ selected: focused }}
      style={{
        flex: 1,
        alignItems: 'center',
        paddingVertical: 2,
      }}
    >
      <Animated.View
        style={{
          height: 28,
          width: 28,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: iconScale }],
        }}
      >
        {name === 'profile' ? (
          <Avatar
            url={avatarUrl}
            name={avatarName}
            size={26}
            kind="user"
            ring={focused ? colors.primary : undefined}
          />
        ) : (
          <Icon
            name={cfg.icon as IconName}
            size={24}
            color={
              focused
                ? colors.primary
                : colors.mutedLight
            }
            strokeWidth={focused ? 2.3 : 1.9}
          />
        )}
      </Animated.View>

      <Text
        style={{
          marginTop: 3,
          height: 16,
          textAlign: 'center',
          fontSize: 11.5,
          fontWeight: focused ? '700' : '500',
          color: focused
            ? colors.primary
            : colors.mutedLight,
        }}
      >
        {t(cfg.label)}
      </Text>

      <Animated.View
        style={{
          marginTop: 4,
          height: 3,
          width: 26,
          borderRadius: 2,
          backgroundColor: colors.primary,
          opacity: focusProgress,
          transform: [{ scaleX: indicatorScale }],
        }}
      />
    </Pressable>
  );
}

// Lightweight custom tab bar using native-driver animations.
export default function BottomBar({
  state,
  navigation,
}: BarProps) {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useUser();

  const avatarName =
    user?.firstName ??
    user?.fullName ??
    '?';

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
        // Narrow the route name before accessing TABS or HREFS.
        if (!isTabName(route.name)) {
          return null;
        }

        const tabName = route.name;
        const focused = state.index === index;

        const onPress = () => {
          if (focused) return;

          if (navigation?.emit && navigation?.navigate) {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!event.defaultPrevented) {
              navigation.navigate(
                tabName,
                route.params
              );
            }
          } else {
            router.navigate(HREFS[tabName] as any);
          }
        };

        return (
          <TabButton
            key={route.key}
            name={tabName}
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
