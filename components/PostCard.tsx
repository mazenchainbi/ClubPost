import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, Share, Text, View } from 'react-native';
import Avatar from './Avatar';
import AppImage from './ui/AppImage';
import Icon from './ui/Icon';
import Card from './ui/Card';
import { colors } from '../lib/theme';
import { timeAgo } from '../lib/time';
import type { Post } from '../lib/use-posts';

// Posts that already played their entrance animation. A list that recycles rows while scrolling
// must not replay it (that looked like flicker).
const animatedPostIds = new Set<number>();

function AnimatedLikeButton({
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
  const scale = useRef(new Animated.Value(1)).current;
  const countShift = useRef(new Animated.Value(0)).current;
  const countOpacity = useRef(new Animated.Value(1)).current;
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }

    scale.setValue(0.72);
    Animated.spring(scale, { toValue: 1, friction: 4.2, tension: 220, useNativeDriver: true }).start();

    countShift.setValue(liked ? -6 : 6);
    countOpacity.setValue(0.35);
    Animated.parallel([
      Animated.timing(countShift, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(countOpacity, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [liked, count, scale, countShift, countOpacity]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={liked ? 'Unlike post' : 'Like post'}
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingRight: 16 }}
    >
      <Animated.View style={{ transform: [{ scale }], marginRight: 6 }}>
        <Icon name="heart" size={22} color={liked ? colors.like : colors.muted} filled={liked} />
      </Animated.View>
      <Animated.Text
        style={{
          opacity: countOpacity,
          transform: [{ translateY: countShift }],
          fontWeight: '600',
          fontSize: 14,
          color: colors.navy,
        }}
      >
        {count} {count === 1 ? 'like' : 'likes'}
      </Animated.Text>
    </Pressable>
  );
}

export default function PostCard({
  item,
  index = 0,
  currentUserId,
  isLiking,
  onToggleLike,
  onClubPress,
}: {
  item: Post;
  index?: number;
  currentUserId: string | null;
  isLiking: boolean;
  onToggleLike: (postId: number) => void;
  onClubPress?: (clubId: number) => void;
}) {
  // Only the first few, never-seen posts animate in
  const shouldAnimate = useRef(index < 6 && !animatedPostIds.has(item.id)).current;
  const entrance = useRef(new Animated.Value(shouldAnimate ? 0 : 1)).current;

  useEffect(() => {
    if (!shouldAnimate) return;
    animatedPostIds.add(item.id);
    Animated.timing(entrance, {
      toValue: 1,
      duration: 320,
      delay: index * 60,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [entrance, index, item.id, shouldAnimate]);

  const translateY = entrance.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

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
    <Animated.View style={{ opacity: entrance, transform: [{ translateY }], marginBottom: 18 }}>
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
          <AnimatedLikeButton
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
    </Animated.View>
  );
}