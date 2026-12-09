import PolicyPage from '../../components/PolicyPage';
import { useLanguage } from '../../lib/language-context';

export default function CommunityRulesScreen() {
  const { t: tr } = useLanguage();
  return (
    <PolicyPage
      title={tr('policy.rulesTitle')}
      subtitle={tr('policy.rulesSubtitle')}
      icon="book-open"
      sections={[
        {
          heading: tr('policy.rules1Heading'),
          paragraphs: [
            tr('policy.rules1'),
          ],
        },
        {
          heading: tr('policy.rules2Heading'),
          paragraphs: [
            tr('policy.rules2'),
          ],
        },
        {
          heading: tr('policy.rules3Heading'),
          paragraphs: [
            tr('policy.rules3'),
          ],
        },
        {
          heading: tr('policy.rules4Heading'),
          paragraphs: [
            tr('policy.rules4'),
          ],
        },
        {
          heading: tr('policy.rules5Heading'),
          paragraphs: [
            tr('policy.rules5'),
          ],
        },
        {
          heading: tr('policy.rules6Heading'),
          paragraphs: [
            tr('policy.rules6'),
          ],
        },
        {
          heading: tr('policy.rules7Heading'),
          paragraphs: [
            tr('policy.rules7'),
          ],
        },
      ]}
    />
  );
}
