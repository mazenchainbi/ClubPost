import { ClerkProvider } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { Stack } from 'expo-router'
import { Platform, StatusBar } from 'react-native'
import "../../global.css"
import { AppProvider } from '../../lib/app-context'
import { colors } from '../../lib/theme'

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!

if (!publishableKey) {
  throw new Error('Add your Clerk Publishable Key to the .env file')
}

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <AppProvider>
        <StatusBar barStyle="dark-content" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.bg },
            // iOS keeps its native push + swipe-back; Android gets a matching slide instead of a fade-up.
            animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
            gestureEnabled: true,
          }}
        >
          {/* App-level switches (sign in/out, onboarding) cross-fade instead of sliding */}
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
          <Stack.Screen name="onboarding" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="create-club" options={{ animation: 'fade' }} />
          <Stack.Screen name="create-post" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="create-discussion" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
          <Stack.Screen name="chat/[conversationId]" />
          <Stack.Screen name="club/[id]" />
          <Stack.Screen name="discussion/[id]" />
          <Stack.Screen name="my-clubs" />
          <Stack.Screen
            name="account"
            options={{
              headerShown: true,
              title: 'Account',
              headerBackTitle: '',
              headerTintColor: colors.primary,
              headerShadowVisible: false,
              headerStyle: { backgroundColor: colors.bg },
            }}
          />
        </Stack>
      </AppProvider>
    </ClerkProvider>
  )
}
