import { Linking, Text } from 'react-native';
import { useTheme } from '../../lib/theme-context';
import { SUPPORT_EMAIL } from '../../lib/config';
import { useLanguage } from '../../lib/language-context';
import PolicyPage from '../../components/PolicyPage';

export default function PrivacyScreen() {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  return (
    <PolicyPage
      title={tr('policy.privacyTitle')}
      subtitle={tr('policy.privacySubtitle')}
      icon="shield"
      sections={[
        {
          heading: tr('policy.privacy1Heading'),
          paragraphs: [
            tr('policy.privacy1a'),
          ],
        },
        {
          heading: tr('policy.privacy2Heading'),
          paragraphs: [
            tr('policy.privacy2a'),
            tr('policy.privacy2b'),
          ],
        },
        {
          heading: tr('policy.privacy3Heading'),
          paragraphs: [
            tr('policy.privacy3a'),
          ],
        },
        {
          heading: tr('policy.privacy4Heading'),
          paragraphs: [
            tr('policy.privacy4a'),
          ],
        },
        {
          heading: tr('policy.privacy5Heading'),
          paragraphs: [
            tr('policy.privacy5a'),
            tr('policy.privacy5b'),
          ],
        },
        {
          heading: tr('policy.privacy6Heading'),
          paragraphs: [
            tr('policy.privacy6a'),
          ],
        },
      ]}
      footer={SUPPORT_EMAIL ? (
        <Text onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => undefined)} style={{ color: colors.primary, fontSize: 13, fontWeight: '700', marginBottom: 10 }}>
          {tr('policy.contactSupport', { email: SUPPORT_EMAIL })}
        </Text>
      ) : null}
    />
  );
}
