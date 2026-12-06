import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useUser } from '@clerk/expo';
import { useSupabase } from './supabase';

// Finds or creates the conversation between the current student and a club, then opens the chat.
// Logic moved unchanged from the Clubs screen so Discover and Club Details share it.
export function useStartChat() {
  const supabase = useSupabase();
  const router = useRouter();
  const { user } = useUser();

  return useCallback(
    async (clubId: number, clubName: string) => {
      if (!user?.id) return;

      const studentName =
        user.fullName || user.username || user.primaryEmailAddress?.emailAddress || 'Student';

      // Check if a conversation already exists for this club + student
      const { data: existing, error: findErr } = await supabase
        .from('conversations')
        .select('id')
        .eq('club_id', clubId)
        .eq('student_id', user.id)
        .maybeSingle();

      if (findErr) {
        Alert.alert('Error', findErr.message);
        return;
      }

      let conversationId = existing?.id;

      if (!conversationId) {
        const { data: created, error: insertErr } = await supabase
          .from('conversations')
          .insert({
            club_id: clubId,
            student_id: user.id,
            student_name: studentName,
          })
          .select('id')
          .single();

        if (insertErr) {
          Alert.alert('Error', insertErr.message);
          return;
        }
        conversationId = created.id;
      }

      router.push({
        pathname: '/chat/[conversationId]',
        params: {
          conversationId: String(conversationId),
          title: clubName,
        },
      });
    },
    [supabase, router, user]
  );
}
