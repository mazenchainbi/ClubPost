import { useTheme } from '../../../lib/theme-context';
import { useAuth } from '@clerk/expo';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { useApp } from '../../../lib/app-context';
import BottomBar from '../../../components/BottomBar';


export default function TabsLayout() {
  const { colors } = useTheme();
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false });
  const { loading, role, username, myClub } = useApp();

  if (!isLoaded || (isSignedIn && loading)) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!isSignedIn) return <Redirect href="/(auth)/welcome" />;

  // First time after sign-in: choose "user" or "club"
  if (!role) return <Redirect href="/onboarding" />;

  // Student accounts must choose a public ClubPost username before entering the app.
  if (role === 'user' && !username) return <Redirect href="/username-setup" />;

  // Club account without a club (or with a rejected one): show the registration form
  if (role === 'club' && (!myClub || myClub.status === 'rejected')) {
    return <Redirect href="/create-club" />;
  }

  return (
    <Tabs
      tabBar={(props) => <BottomBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        // Lightweight built-in cross-fade between tab scenes. No custom screen animation graph.
        animation: 'fade',
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="clubs" options={{ title: 'Clubs' }} />
      <Tabs.Screen name="activities" options={{ title: 'Activities' }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
    </Tabs>
  );
}
