import { ClerkProvider } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { Stack } from 'expo-router'
import { StatusBar } from 'react-native'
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
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="create-post" options={{ presentation: 'modal' }} />
          <Stack.Screen name="chat/[conversationId]" />
          <Stack.Screen name="club/[id]" />
          <Stack.Screen name="my-clubs" />
          <Stack.Screen
            name="account"
            options={{
              headerShown: true,
              title: 'Account',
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
