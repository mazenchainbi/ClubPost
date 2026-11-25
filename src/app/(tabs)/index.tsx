import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Pressable,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useFocusEffect, useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from '../../../lib/supabase';
import { useApp } from '../../../lib/app-context';
import Avatar from '../../../components/Avatar';

type Post = {
  id: number;
  content: string;
  image_url: string | null;
  created_at: string;
  club_id: number;
  club: { id: number; name: string; avatar_url: string | null } | null;
  like_count: number;
  liked_by_me: boolean;
};

const HEART_PATH =
  'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d={HEART_PATH}
        fill={filled ? '#E1306C' : 'transparent'}
        stroke={filled ? '#E1306C' : '#3D3D3D'}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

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
    Animated.spring(scale, {
      toValue: 1,
      friction: 4.2,
      tension: 220,
      useNativeDriver: true,
    }).start();

    countShift.setValue(liked ? -6 : 6);
    countOpacity.setValue(0.35);
    Animated.parallel([
      Animated.timing(countShift, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(countOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  }, [liked, count, scale, countShift, countOpacity]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={10}
      className="flex-row items-center py-1 pr-3"
    >
      <Animated.View style={{ transform: [{ scale }] }} className="mr-1.5">
        <HeartIcon filled={liked} />
      </Animated.View>
      <Animated.Text
        style={{
          opacity: countOpacity,
          transform: [{ translateY: countShift }],
        }}
        className="font-semibold text-sm text-[#3D3D3D]"
      >
        {count} {count === 1 ? 'like' : 'likes'}
      </Animated.Text>
    </Pressable>
  );
}

function FeedPostCard({
  item,
  index,
  currentUserId,
  isLiking,
  onToggleLike,
}: {
  item: Post;
  index: number;
  currentUserId: string | null;
  isLiking: boolean;
  onToggleLike: (postId: number) => void;
}) {
  const entrance = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const delay = Math.min(index * 55, 275);
    Animated.timing(entrance, {
      toValue: 1,
      duration: 280,
      delay,
      useNativeDriver: true,
    }).start();
  }, [entrance, index]);

  const translateY = entrance.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });

  return (
    <Animated.View
      style={{
        opacity: entrance,
        transform: [{ translateY }],
      }}
      className="bg-white rounded-3xl p-5 mb-4 border border-[#F0EBE5]"
    >
      <View className="flex-row items-center mb-3">
        <View className="mr-3">
          <Avatar url={item.club?.avatar_url} name={item.club?.name ?? '?'} size={40} />
        </View>
        <Text className="flex-1 font-bold text-base text-[#3D3D3D]" numberOfLines={1}>
          {item.club?.name ?? 'Club'}
        </Text>
        <Text className="text-[#8A8A8A] text-xs">{timeAgo(item.created_at)}</Text>
      </View>

      {item.image_url ? (
        <View className="w-full h-72 rounded-2xl overflow-hidden bg-[#EFEAE3] mb-3">
          <Image
            source={{ uri: item.image_url }}
            className="w-full h-full"
            resizeMode="cover"
          />
        </View>
      ) : null}

      <View className="flex-row items-center mb-2">
        <AnimatedLikeButton
          liked={item.liked_by_me}
          count={item.like_count}
          disabled={!currentUserId || isLiking}
          onPress={() => onToggleLike(item.id)}
        />
      </View>

      {item.content ? (
        <Text className="text-[#3D3D3D] text-base leading-6">{item.content}</Text>
      ) : null}
    </Animated.View>
  );
}

function timeAgo(iso: string) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  return new Date(iso).toLocaleDateString();
}

export default function HomeScreen() {
  const router = useRouter();
  const supabase = useSupabase();
  const { user } = useUser();
  const { followedIds, myClub } = useApp();

  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<number[]>([]);

  const currentUserId = user?.id ?? null;

  // Feed = clubs I follow (+ my own club once approved)
  const ids = [...followedIds];
  if (myClub?.status === 'approved' && !ids.includes(myClub.id)) ids.push(myClub.id);
  const idsKey = ids.join(',');

  const load = useCallback(async () => {
    if (ids.length === 0) {
      setPosts([]);
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from('posts')
      .select('id, content, image_url, created_at, club_id, clubs(id, name, avatar_url)')
      .in('club_id', ids)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      setErrorMsg(error.message);
      setLoading(false);
      return;
    }

    const rawPosts = data ?? [];
    const postIds = rawPosts.map((p: any) => p.id);

    const countByPost = new Map<number, number>();
    const likedByMeSet = new Set<number>();

    if (postIds.length > 0) {
      const { data: likesData, error: likesError } = await supabase
        .from('post_likes')
        .select('post_id, user_id')
        .in('post_id', postIds);

      if (!likesError && likesData) {
        for (const row of likesData) {
          countByPost.set(row.post_id, (countByPost.get(row.post_id) ?? 0) + 1);
          if (currentUserId && row.user_id === currentUserId) {
            likedByMeSet.add(row.post_id);
          }
        }
      }
    }

    setErrorMsg(null);
    setPosts(
      rawPosts.map((p: any) => ({
        ...p,
        club: Array.isArray(p.clubs) ? p.clubs[0] ?? null : p.clubs ?? null,
        like_count: countByPost.get(p.id) ?? 0,
        liked_by_me: likedByMeSet.has(p.id),
      }))
    );
    setLoading(false);
  }, [idsKey, currentUserId, supabase]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const toggleLike = async (postId: number) => {
    if (!currentUserId || likingIds.includes(postId)) return;

    const currentPost = posts.find((p) => p.id === postId);
    if (!currentPost) return;

    const wasLiked = currentPost.liked_by_me;
    const nextLiked = !wasLiked;
    const delta = nextLiked ? 1 : -1;

    setLikingIds((prev) => [...prev, postId]);
    setErrorMsg(null);

    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: nextLiked,
              like_count: Math.max(0, p.like_count + delta),
            }
          : p
      )
    );

    try {
      if (nextLiked) {
        const { error } = await supabase.from('post_likes').insert({
          post_id: postId,
          user_id: currentUserId,
        });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('post_likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', currentUserId);
        if (error) throw error;
      }
    } catch (err: unknown) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                liked_by_me: wasLiked,
                like_count: currentPost.like_count,
              }
            : p
        )
      );
      const message =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : err instanceof Error
            ? err.message
            : 'Could not update like.';
      setErrorMsg(message);
    } finally {
      setLikingIds((prev) => prev.filter((id) => id !== postId));
    }
  };

  const canPost = myClub?.status === 'approved';

  return (
    <View className="flex-1 bg-[#FAF7F2] pt-16 px-5">
      <Text className="text-3xl font-bold text-[#3D3D3D]">Home</Text>
      <Text className="text-[#8A8A8A] text-base mt-1 mb-4">Latest from the clubs you follow</Text>

      {myClub?.status === 'pending' && (
        <View className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4">
          <Text className="text-amber-800 text-sm">
            {myClub.name} is under review. You'll be able to post once it's approved.
          </Text>
        </View>
      )}

      {errorMsg && (
        <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4">
          <Text className="text-red-600 text-sm">{errorMsg}</Text>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size="large" color="#C56A53" className="mt-10" />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(item) => item.id.toString()}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={onRefresh}
          contentContainerStyle={{ paddingBottom: 120 }}
          renderItem={({ item, index }) => (
            <FeedPostCard
              item={item}
              index={index}
              currentUserId={currentUserId}
              isLiking={likingIds.includes(item.id)}
              onToggleLike={toggleLike}
            />
          )}
          ListEmptyComponent={
            ids.length === 0 ? (
              <View className="items-center mt-16">
                <Text className="text-6xl mb-4">📭</Text>
                <Text className="text-center text-[#8A8A8A] text-lg font-medium">
                  Follow some clubs to see their posts here.
                </Text>
                <Pressable
                  onPress={() => router.push('/clubs')}
                  className="mt-5 bg-[#C56A53] px-6 py-3 rounded-full active:opacity-80"
                >
                  <Text className="text-white font-bold">Discover clubs</Text>
                </Pressable>
              </View>
            ) : (
              <Text className="text-center mt-16 text-[#8A8A8A] text-base">
                No posts yet from the clubs you follow.
              </Text>
            )
          }
        />
      )}

      {canPost && (
        <Pressable
          onPress={() => router.push('/create-post')}
          className="absolute bottom-6 right-5 bg-[#C56A53] rounded-full px-6 py-4 active:opacity-80"
          style={{ elevation: 4 }}
        >
          <Text className="text-white font-bold text-base">＋ New post</Text>
        </Pressable>
      )}
    </View>
  );
}