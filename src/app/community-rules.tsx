import PolicyPage from '../../components/PolicyPage';

export default function CommunityRulesScreen() {
  return (
    <PolicyPage
      title="Community Rules"
      subtitle="Help make ClubPost a welcoming place to learn, build, and connect."
      icon="book-open"
      sections={[
        {
          heading: '1. Respect everyone',
          paragraphs: [
            'Treat students, club representatives, and other members with respect. Do not harass, threaten, bully, demean, or target people based on who they are or what they believe.',
          ],
        },
        {
          heading: '2. Protect privacy',
          paragraphs: [
            'Do not publish another person’s private information, private conversations, contact details, documents, or photos without their permission. Never post passwords, access tokens, or sensitive account information.',
          ],
        },
        {
          heading: '3. Be authentic',
          paragraphs: [
            'Do not impersonate another person, student, club, or institution. Keep club information and achievement descriptions honest. Do not claim work that belongs to someone else.',
          ],
        },
        {
          heading: '4. Keep content useful and safe',
          paragraphs: [
            'Avoid spam, scams, repetitive promotion, phishing, malicious links, and content unrelated to the community. Share project links only when you have permission to share them and they lead to the work described.',
          ],
        },
        {
          heading: '5. Discuss ideas, not people',
          paragraphs: [
            'Disagree constructively. Do not manipulate votes, flood discussions, or use comments to intimidate others. Criticism should address ideas or work, not attack the person.',
          ],
        },
        {
          heading: '6. Respect clubs and campus spaces',
          paragraphs: [
            'Be accurate when posting on behalf of a club. Do not advertise an event as official unless you are authorized to do so. Follow the relevant university and event rules when participating in activities arranged through ClubPost.',
          ],
        },
        {
          heading: '7. Report concerns',
          paragraphs: [
            'If you encounter harmful, misleading, or privacy-invasive content, contact the ClubPost team through the support option in Profile. Include enough context to help the team locate the content, but do not repost the harmful material elsewhere.',
          ],
        },
      ]}
    />
  );
}
