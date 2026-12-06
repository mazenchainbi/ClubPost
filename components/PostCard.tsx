import { useEffect, useRef } from 'react';
import { Animated, Pressable, Share, Text, View } from 'react-native';
import Avatar from './Avatar';
import AppImage from './ui/AppImage';
import Icon from './ui/Icon';
import Card from './ui/Card';
import { colors } from '../lib/theme';
import { timeAgo } from '../lib/time';
import type { Post } from '../lib/use-posts';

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
      style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingRight: 16 }}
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
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const delay = Math.min(index * 55, 275);
    Animated.timing(entrance, { toValue: 1, duration: 280, delay, useNativeDriver: true }).start();
  }, [entrance, index]);

  const translateY = entrance.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });

  const share = () => {
    const clubName = item.club?.name ?? 'ClubPost';
    Share.share({ message: item.content ? `${clubName}: ${item.content}` : `New post from ${clubName} on ClubPost` }).catch(
      () => {}
    );
  };

  const Header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
      <View style={{ marginRight: 10 }}>
        <Avatar url={item.club?.avatar_url} name={item.club?.name ?? '?'} size={40} shape="rounded" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontWeight: '700', fontSize: 15, color: colors.navy }} numberOfLines={1}>
          {item.club?.name ?? 'Club'}
        </Text>
        <Text style={{ color: colors.muted, fontSize: 12, marginTop: 1 }}>{timeAgo(item.created_at, true)}</Text>
      </View>
    </View>
  );

  return (
    <Animated.View style={{ opacity: entrance, transform: [{ translateY }], marginBottom: 16 }}>
      <Card padding={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          {onClubPress ? (
            <Pressable onPress={() => onClubPress(item.club_id)} style={{ flex: 1 }}>
              {Header}
            </Pressable>
          ) : (
            Header
          )}
        </View>

        {/* Post image: optional – hidden when missing or failed to load */}
        {item.image_url ? (
          <View style={{ marginBottom: 12 }}>
            <AppImage source={item.image_url} height={288} radius={16} hideWhenMissing />
          </View>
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
          <Pressable onPress={share} hitSlop={10} accessibilityRole="button" accessibilityLabel="Share post" style={{ padding: 4 }}>
            <Icon name="share" size={21} color={colors.muted} />
          </Pressable>
        </View>
      </Card>
    </Animated.View>
  );
}
