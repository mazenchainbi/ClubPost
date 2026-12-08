import { useTheme } from '../../../lib/theme-context';
import { Redirect, Stack } from 'expo-router'
import { useAuth } from '@clerk/expo'


export default function AuthLayout() {
  const { colors } = useTheme();
  
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false })

  if (!isLoaded) return null

  if (isSignedIn) return <Redirect href="/(tabs)" />

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen
        name="sign-in"
        options={{
          headerShown: true,
          title: '',
          headerTintColor: colors.primary,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
        }}
      />
    </Stack>
  )
}
