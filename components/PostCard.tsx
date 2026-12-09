import { useTheme } from '../lib/theme-context';
import { useLanguage } from '../lib/language-context';
import { useEffect, useRef, useState } from 'react';
import { AppState, Alert, Animated, Platform, Pressable, Share, Text, View, useWindowDimensions } from 'react-native';
import Avatar from './Avatar';
import AppImage from './ui/AppImage';
import Icon from './ui/Icon';
import Card from './ui/Card';

import { timeAgo } from '../lib/time';
import type { Post } from '../lib/use-posts';

// React Native's Android Share.share() promise resolves as soon as the chooser
// is launched, not when the chooser is dismissed. Keep one app-wide lock until
// Android returns this app to the foreground.
let nativeShareSheetActive = false;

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
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  const scale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!liked) return;
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.16, speed: 30, bounciness: 8, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, speed: 24, bounciness: 5, useNativeDriver: true }),
    ]).start();
    return () => scale.stopAnimation();
  }, [liked, scale]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={liked ? `${tr('post.unlike')} · ${tr('post.likeCount', { count })}` : `${tr('post.like')} · ${tr('post.likeCount', { count })}`}
      accessibilityState={{ selected: liked, disabled }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        flexWrap: 'nowrap',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 38,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 7,
        backgroundColor: liked ? colors.likeBg : colors.tint,
        borderWidth: 1,
        borderColor: liked ? colors.likeBorder : colors.border,
        opacity: pressed ? 0.78 : disabled ? 0.55 : 1,
      })}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'nowrap',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Animated.View
          style={{
            width: 20,
            height: 20,
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale }],
          }}
        >
          <Icon
            name="heart"
            size={19}
            color={liked ? colors.like : colors.muted}
            filled={liked}
            strokeWidth={liked ? 2.2 : 1.8}
          />
        </Animated.View>
        <Text
          numberOfLines={1}
          style={{
            marginLeft: 6,
            flexShrink: 0,
            fontWeight: '800',
            fontSize: 13,
            lineHeight: 18,
            color: liked ? colors.like : colors.navy,
            fontVariant: ['tabular-nums'],
            includeFontPadding: false,
            textAlign: 'left',
            textAlignVertical: 'center',
          }}
        >
          {count}
        </Text>
      </View>
    </Pressable>
  );
}

export default function PostCard({
  item,
  currentUserId,
  isLiking,
  onToggleLike,
  onClubPress,
  onEditPost,
  onDeletePost,
}: {
  item: Post;
  currentUserId: string | null;
  isLiking: boolean;
  onToggleLike: (postId: number) => void;
  onClubPress?: (clubId: number) => void;
  onEditPost?: (postId: number) => void;
  onDeletePost?: (postId: number) => Promise<boolean> | boolean;
}) {
  const { colors } = useTheme();
  const { t: tr, language } = useLanguage();
  const { width: viewportWidth } = useWindowDimensions();
  const useWideWebLayout = Platform.OS === 'web' && viewportWidth >= 768;
  // The ref locks synchronously, so two rapid taps cannot open two share sheets
  // before React has had a chance to render the disabled state.
  const shareInProgressRef = useRef(false);
  const mountedRef = useRef(true);
  const [isSharing, setIsSharing] = useState(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const share = async () => {
    // This module-level guard also prevents another PostCard from opening a
    // second share sheet while the first one is still visible.
    if (nativeShareSheetActive || shareInProgressRef.current) return;

    nativeShareSheetActive = true;
    shareInProgressRef.current = true;
    setIsSharing(true);

    let appWasBackgrounded = false;
    let appStateSubscription: { remove: () => void } | undefined;
    let released = false;

    const releaseShareLock = () => {
      if (released) return;
      released = true;
      appStateSubscription?.remove();
      nativeShareSheetActive = false;
      shareInProgressRef.current = false;
      if (mountedRef.current) setIsSharing(false);
    };

    // On Android the chooser is a separate activity. Its return to foreground
    // is the reliable signal that the user dismissed/finished the share flow.
    if (Platform.OS === 'android') {
      appStateSubscription = AppState.addEventListener('change', (nextState) => {
        if (nextState !== 'active') {
          appWasBackgrounded = true;
          return;
        }

        if (appWasBackgrounded) releaseShareLock();
      });
    }

    try {
      const clubName = item.club?.name ?? 'ClubPost';
      const sharePromise = Share.share({
        message: item.content
          ? `${clubName}: ${item.content}`
          : `New post from ${clubName} on ClubPost`,
      });

      await sharePromise;

      // Android resolves Share.share() immediately after opening the chooser,
      // so intentionally keep the lock until AppState reports that the app
      // has returned to the foreground. iOS and web resolve on dismissal.
      if (Platform.OS !== 'android') releaseShareLock();
    } catch {
      // If the native share action fails, allow the user to try again.
      releaseShareLock();
    }
  };

  const isOwner = Boolean(currentUserId && item.author_id === currentUserId);
  const showPostActions = () => {
    const options = [
      { text: tr('common.cancel'), style: 'cancel' as const },
      ...(onEditPost ? [{ text: tr('common.edit'), onPress: () => onEditPost(item.id) }] : []),
      ...(onDeletePost
        ? [
            {
              text: tr('common.delete'),
              style: 'destructive' as const,
              onPress: () =>
                Alert.alert(tr('post.deleteTitle'), tr('post.deleteConfirm'), [
                  { text: tr('common.cancel'), style: 'cancel' },
                  { text: tr('common.delete'), style: 'destructive', onPress: () => void onDeletePost(item.id) },
                ]),
            },
          ]
        : []),
    ];
    Alert.alert(tr('post.optionsTitle'), undefined, options);
  };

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
        <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 16, marginTop: 1, includeFontPadding: false }}>
          {timeAgo(item.created_at, true, language)}
        </Text>
      </View>
    </View>
  );

  return (
    <View
      style={{
        width: '100%',
        maxWidth: useWideWebLayout ? 760 : undefined,
        alignSelf: 'center',
        marginBottom: 18,
      }}
    >
      <Card padding={16}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
          {onClubPress ? (
            <Pressable onPress={() => onClubPress(item.club_id)} style={{ flex: 1 }} accessibilityRole="button">
              {Header}
            </Pressable>
          ) : (
            Header
          )}
          {isOwner && (onEditPost || onDeletePost) ? (
            <Pressable
              onPress={showPostActions}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={tr('post.options')}
              style={({ pressed }) => ({
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? colors.tint : 'transparent',
                marginLeft: 6,
              })}
            >
              <Icon name="more-horizontal" size={21} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>

        {item.image_url ? (
          <AppImage
            source={item.image_url}
            height={useWideWebLayout ? undefined : 288}
            aspectRatio={useWideWebLayout ? 16 / 9 : undefined}
            preserveAspectRatio={useWideWebLayout}
            resizeMode={useWideWebLayout ? 'contain' : 'cover'}
            radius={16}
            hideWhenMissing
            style={{ marginBottom: 12, maxHeight: useWideWebLayout ? 640 : undefined }}
          />
        ) : null}

        {item.content ? (
          <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22, marginBottom: 12 }}>{item.content}</Text>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.border }}>
          <LikeButton
            liked={item.liked_by_me}
            count={item.like_count}
            disabled={!currentUserId || isLiking}
            onPress={() => onToggleLike(item.id)}
          />
          <Pressable
            onPress={share}
            disabled={isSharing}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('post.share')}
            accessibilityState={{ disabled: isSharing }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              alignSelf: 'center',
              height: 40,
              minWidth: 112,
              borderRadius: 999,
              paddingHorizontal: 14,
              backgroundColor: pressed ? colors.tint : colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              opacity: pressed ? 0.8 : isSharing ? 0.55 : 1,
            })}
          >
            <View
              style={{
                height: 20,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="share" size={17} color={colors.muted} />
              <Text
                style={{
                  color: colors.muted,
                  fontSize: 12,
                  lineHeight: 18,
                  fontWeight: '700',
                  marginLeft: 8,
                  includeFontPadding: false,
                  textAlignVertical: 'center',
                  flexShrink: 0,
                }}
              >
                {tr('post.share')}
              </Text>
            </View>
          </Pressable>
        </View>
      </Card>
    </View>
  );
}
