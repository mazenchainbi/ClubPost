import { Linking, Text } from 'react-native';
import { useTheme } from '../../lib/theme-context';
import { SUPPORT_EMAIL } from '../../lib/config';
import PolicyPage from '../../components/PolicyPage';

export default function PrivacyScreen() {
  const { colors } = useTheme();
  return (
    <PolicyPage
      title="Privacy & Confidentiality"
      subtitle="Understand what you share and how ClubPost uses it."
      icon="shield"
      sections={[
        {
          heading: '1. Account information',
          paragraphs: [
            'ClubPost uses Clerk to authenticate your account. Your account name, username, email address, and profile image may be used to identify you inside the app. Passwords and sign-in credentials are handled by Clerk, not displayed in your public ClubPost content.',
          ],
        },
        {
          heading: '2. Content visible to other members',
          paragraphs: [
            'Posts, discussions, comments, club information, and achievements you publish are intended to be visible to signed-in ClubPost members in the relevant parts of the app. Achievement titles, descriptions, and project or repository links are public to signed-in members once published.',
            'Your name and profile image may appear beside discussions and comments. Do not publish private contact details, passwords, access tokens, student numbers, confidential documents, or information about another person without their permission.',
          ],
        },
        {
          heading: '3. Activity and messages',
          paragraphs: [
            'ClubPost stores app activity needed for features such as club follows, post likes, discussion votes, comments, and conversations. Messages contain information you choose to share within a conversation; do not send passwords, access tokens, or other sensitive information.',
          ],
        },
        {
          heading: '4. Service providers and external links',
          paragraphs: [
            'Clerk provides authentication services, and Supabase provides the app database and related backend services. When you open a GitHub repository, portfolio, or other project link, that destination is operated by its own provider and its privacy practices apply there.',
          ],
        },
        {
          heading: '5. Your choices',
          paragraphs: [
            'You can edit or delete achievements you have published. Use the app’s available edit and delete controls to manage your own content. Account and authentication details can be managed through the account settings provided by Clerk.',
            'For a privacy question or a request about your data, contact the ClubPost team using the support contact below. We may need to verify that the request is yours before acting on it.',
          ],
        },
        {
          heading: '6. Changes',
          paragraphs: [
            'This in-app notice describes the current ClubPost features at a high level. It may be updated as the app and its data practices change. Review it again after major app updates.',
          ],
        },
      ]}
      footer={SUPPORT_EMAIL ? (
        <Text onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => undefined)} style={{ color: colors.primary, fontSize: 13, fontWeight: '700', marginBottom: 10 }}>
          Contact support: {SUPPORT_EMAIL}
        </Text>
      ) : null}
    />
  );
}
