import { UserProfileView } from '@clerk/expo/native-components'

// Clerk's native account management (name, email, password, security, sign out…).
// Reached from Profile → Settings, so no account functionality is lost.
export default function AccountScreen() {
  return <UserProfileView />
}
