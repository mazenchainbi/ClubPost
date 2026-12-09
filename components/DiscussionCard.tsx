import { useTheme } from '../lib/theme-context';
import { useLanguage } from '../lib/language-context';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Avatar from './Avatar';
import Card from './ui/Card';
import Icon from './ui/Icon';
import { timeAgo } from '../lib/time';
import type { Discussion } from '../lib/use-discussions';

function VoteControl({
  value,
  score,
  disabled,
  onVote,
}: {
  value: -1 | 0 | 1;
  score: number;
  disabled: boolean;
  onVote: (vote: -1 | 1) => void;
}) {
  const { colors } = useTheme();
  const { t: tr } = useLanguage();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 999, backgroundColor: colors.tint, paddingHorizontal: 7, paddingVertical: 4 }}>
      <Pressable onPress={() => onVote(1)} disabled={disabled} hitSlop={7} accessibilityRole="button" accessibilityLabel={tr('discussion.upvote')} accessibilityState={{ selected: value === 1 }} style={{ padding: 3 }}>
        <Icon name="arrow-up" size={18} color={value === 1 ? colors.primary : colors.muted} strokeWidth={value === 1 ? 2.8 : 2} />
      </Pressable>
      <Text style={{ minWidth: 24, textAlign: 'center', color: colors.navy, fontSize: 13, fontWeight: '700' }}>{score}</Text>
      <Pressable onPress={() => onVote(-1)} disabled={disabled} hitSlop={7} accessibilityRole="button" accessibilityLabel={tr('discussion.downvote')} accessibilityState={{ selected: value === -1 }} style={{ padding: 3 }}>
        <Icon name="arrow-down" size={18} color={value === -1 ? colors.like : colors.muted} strokeWidth={value === -1 ? 2.8 : 2} />
      </Pressable>
    </View>
  );
}

export default function DiscussionCard({
  item,
  currentUserId,
  isVoting,
  onVote,
  onPress,
}: {
  item: Discussion;
  currentUserId: string | null;
  isVoting: boolean;
  onVote: (discussionId: number, value: -1 | 1) => void;
  onPress: (discussionId: number) => void;
}) {
  const { colors } = useTheme();
  const { t: tr, language } = useLanguage();
  const topicKey = item.topic === 'Studies' ? 'discussion.topicStudies' : item.topic === 'Technology' ? 'discussion.topicTechnology' : item.topic === 'Campus' ? 'discussion.topicCampus' : item.topic === 'Events' ? 'discussion.topicEvents' : 'discussion.topicGeneral';
  const router = useRouter();

  const openAuthor = () => {
    if (!item.author_id) return;
    router.push({
      pathname: '/member/[id]',
      params: {
        id: item.author_id,
        name: item.author_name || 'Student',
        avatarUrl: item.author_avatar_url || '',
      },
    });
  };

  return (
    <View style={{ marginBottom: 14 }}>
      <Card padding={15}>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 11 }}>
          <Pressable onPress={openAuthor} disabled={!item.author_id} accessibilityRole="button" accessibilityLabel={tr('common.viewMemberProfile', { name: item.author_name || tr('common.member') })} style={{ flexDirection: 'row', alignItems: 'center', flex: 1, minWidth: 0 }}>
            <Avatar url={item.author_avatar_url} name={item.author_name || 'Student'} size={36} kind="user" />
            <View style={{ flex: 1, marginLeft: 10, minWidth: 0 }}>
              <Text style={{ color: colors.navy, fontSize: 14, fontWeight: '700' }} numberOfLines={1}>{item.author_name || 'Student'}</Text>
              <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{timeAgo(item.created_at, true, language)}</Text>
            </View>
          </Pressable>
          <View style={{ backgroundColor: colors.tint, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, marginLeft: 8 }}>
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '700' }}>{tr(topicKey)}</Text>
          </View>
        </View>

        <Pressable onPress={() => onPress(item.id)} accessibilityRole="button" accessibilityLabel={tr('common.openDiscussion', { title: item.title })}>
          <Text style={{ color: colors.navy, fontSize: 17, lineHeight: 23, fontWeight: '800', marginBottom: 6 }}>{item.title}</Text>
          <Text style={{ color: colors.text, fontSize: 14, lineHeight: 21 }} numberOfLines={3}>{item.content}</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13, paddingTop: 11, borderTopWidth: 1, borderTopColor: colors.border }}>
          <VoteControl value={item.user_vote} score={item.vote_score} disabled={!currentUserId || isVoting} onVote={(vote) => onVote(item.id, vote)} />
          <Pressable
            onPress={() => onPress(item.id)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={tr('common.commentCount', { count: item.comment_count })}
            style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 5, paddingHorizontal: 3 }}
          >
            <Icon name="message" size={18} color={colors.muted} />
            <Text style={{ color: colors.muted, fontSize: 13, fontWeight: '600', marginLeft: 6 }}>{item.comment_count} {tr('discussion.comments')}</Text>
          </Pressable>
        </View>
      </Card>
    </View>
  );
}
