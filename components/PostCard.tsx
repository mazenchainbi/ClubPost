import { Pressable, Share, Text, View } from 'react-native';
import Avatar from './Avatar';
import AppImage from './ui/AppImage';
import Icon from './ui/Icon';
import Card from './ui/Card';
import { colors } from '../lib/theme';
import { timeAgo } from '../lib/time';
import type { Post } from '../lib/use-posts';

function LikeButton({
  liked,
  count,
  disabled,
  onPress,
}: {
  liked: boolean;
  count: number;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={liked ? 'Unlike post' : 'Like post'}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 16 }}
    >
      <Icon name="heart" size={22} color={liked ? colors.like : colors.muted} filled={liked} />
      <Text style={{ marginLeft: 6, fontWeight: '600', fontSize: 14, color: colors.navy }}>
        {count} {count === 1 ? 'like' : 'likes'}
      </Text>
    </Pressable>
  );
}

export default function PostCard({
  item,
  currentUserId,
  isLiking,
  onToggleLike,
  onClubPress,
}: {
  item: Post;
  currentUserId: string | null;
  isLiking: boolean;
  onToggleLike: (postId: number) => void;
  onClubPress?: (clubId: number) => void;
}) {
  const share = () => {
    const clubName = item.club?.name ?? 'ClubPost';
    Share.share({ message: item.content ? `${clubName}: ${item.content}` : `New post from ${clubName} on ClubPost` }).catch(
      () => {}
    );
  };

  // The row is exactly as tall as the avatar, and the text block is centered inside that height.
  // Explicit lineHeights + includeFontPadding:false remove Android's hidden extra padding,
  // which is what made the text look slightly off from the image.
  const AVATAR = 40;
  const Header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', height: AVATAR, flex: 1 }}>
      <Avatar url={item.club?.avatar_url} name={item.club?.name ?? '?'} size={AVATAR} shape="rounded" />
      <View style={{ flex: 1, height: AVATAR, justifyContent: 'center', marginLeft: 12 }}>
        <Text
          style={{ fontWeight: '700', fontSize: 15, lineHeight: 19, color: colors.navy, includeFontPadding: false }}
          numberOfLines={1}
        >
          {item.club?.name ?? 'Club'}
        </Text>
        <Text
          style={{ color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: 1, includeFontPadding: false }}
        >
          {timeAgo(item.created_at, true)}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={{ marginBottom: 18 }}>
      <Card padding={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          {onClubPress ? (
            <Pressable onPress={() => onClubPress(item.club_id)} style={{ flex: 1 }} accessibilityRole="button">
              {Header}
            </Pressable>
          ) : (
            Header
          )}
        </View>

        {/* Post image: optional – hidden (with its spacing) when missing or failed to load */}
        {item.image_url ? (
          <AppImage source={item.image_url} height={288} radius={16} hideWhenMissing style={{ marginBottom: 12 }} />
        ) : null}

        {item.content ? (
          <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22, marginBottom: 10 }}>{item.content}</Text>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <LikeButton
            liked={item.liked_by_me}
            count={item.like_count}
            disabled={!currentUserId || isLiking}
            onPress={() => onToggleLike(item.id)}
          />
          <Pressable onPress={share} hitSlop={10} accessibilityRole="button" accessibilityLabel="Share post" style={{ padding: 6 }}>
            <Icon name="share" size={21} color={colors.muted} />
          </Pressable>
        </View>
      </Card>
    </View>
  );
}