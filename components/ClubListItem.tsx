import { useTheme } from '../lib/theme-context';
import { useLanguage } from '../lib/language-context';
import { Text, View } from 'react-native';
import Avatar from './Avatar';
import Card from './ui/Card';
import Button from './ui/Button';
import IconButton from './ui/IconButton';


export type ClubSummary = { id: number; name: string; description: string | null; avatar_url: string | null };

// Club row used in Discover and My Clubs: logo, name, description, follow + message actions.
export default function ClubListItem({
  club,
  isFollowing,
  followers,
  isOwn = false,
  onPress,
  onToggleFollow,
  onMessage,
  messageAsButton = false,
}: {
  club: ClubSummary;
  isFollowing: boolean;
  followers?: number | null;
  isOwn?: boolean;
  onPress: () => void;
  onToggleFollow: () => void;
  onMessage?: () => void;
  messageAsButton?: boolean;
}) {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  return (
    <Card onPress={onPress} padding={14} style={{ marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Avatar url={club.avatar_url} name={club.name} size={56} shape="rounded" />
        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <Text style={{ fontWeight: '700', fontSize: 16, color: colors.navy }} numberOfLines={2}>
            {club.name}
          </Text>
          {!!club.description && (
            <Text style={{ color: colors.muted, fontSize: 12.5, lineHeight: 17, marginTop: 2 }} numberOfLines={2}>
              {club.description}
            </Text>
          )}
          {typeof followers === 'number' && (
            <Text style={{ color: colors.mutedLight, fontSize: 12, marginTop: 4 }}>
              {followers} {tr('club.followers')}
            </Text>
          )}
        </View>
        {isOwn ? (
          <View style={{ backgroundColor: colors.tint, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
            <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>{tr('profile.yourClub')}</Text>
          </View>
        ) : (
          <View style={{ alignItems: 'center' }}>
            <Button
              label={isFollowing ? tr('club.following') : tr('club.follow')}
              size="sm"
              variant={isFollowing ? 'secondary' : 'primary'}
              onPress={onToggleFollow}
              style={{ minWidth: messageAsButton ? 120 : 96 }}
            />
            {onMessage && (messageAsButton ? (
              <Button
                label={tr('club.message')}
                icon="message"
                size="sm"
                variant="secondary"
                onPress={onMessage}
                style={{ minWidth: 120, marginTop: 8 }}
              />
            ) : (
              <IconButton
                icon="message"
                label={`${tr('club.message')} ${club.name}`}
                size={34}
                variant="soft"
                onPress={onMessage}
                style={{ marginTop: 10 }}
              />
            ))}
          </View>
        )}
      </View>
    </Card>
  );
}
