import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { Stack } from 'expo-router';
import { Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import '../../global.css';
import '../../lib/live-location'; // Register the Expo background location task at app startup.
import { AppProvider } from '../../lib/app-context';
import { ThemeProvider, useTheme } from '../../lib/theme-context';
import { LanguageProvider, useLanguage } from '../../lib/language-context';


const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error('Add your Clerk Publishable Key to the .env file');
}

function RootNavigator() {
  const { resolvedMode, colors } = useTheme();
  const { t: tr } = useLanguage();

  return (
    <>
      <StatusBar style={resolvedMode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
          // iOS keeps its native push + swipe-back; Android gets a matching slide instead of a fade-up.
          animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
          gestureEnabled: true,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="create-club" options={{ animation: 'fade' }} />
        <Stack.Screen name="create-post" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="create-discussion" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="create-event" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="create-project" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="project/[id]" options={{ animation: Platform.OS === 'android' ? 'slide_from_right' : 'default' }} />
        <Stack.Screen name="chat/[conversationId]" />
        <Stack.Screen name="live-location/[conversationId]" options={{ animation: Platform.OS === 'android' ? 'slide_from_right' : 'default' }} />
        <Stack.Screen name="club/[id]" />
        <Stack.Screen name="discussion/[id]" />
        <Stack.Screen name="achievement-editor" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="member/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="privacy" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="community-rules" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="my-clubs" />
        <Stack.Screen
          name="account"
          options={{
            headerShown: true,
            title: tr('common.account'),
            headerBackTitle: '',
            headerTintColor: colors.primary,
            headerShadowVisible: false,
            headerStyle: { backgroundColor: colors.bg },
          }}
        />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <LanguageProvider>
        <ThemeProvider>
          <AppProvider>
            <RootNavigator />
          </AppProvider>
        </ThemeProvider>
      </LanguageProvider>
    </ClerkProvider>
  );
}
