import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Post } from '@vybex/shared';
import { Failed, Header, PostSkeleton } from '@/components/ui';
import { Comments } from '@/features/posts/Comments';
import { PostCard } from '@/features/posts/PostCard';
import { api } from '@/services/api';
export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), bottom = useSafeAreaInsets().bottom, q = useQuery({ queryKey: ['post', id], queryFn: () => api.get<Post>(`/posts/${id}`) });
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return <View className="flex-1 bg-bg"><Header title="Post" />{q.data ? <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}><Comments post={q.data} bottom={bottom} header={<PostCard post={q.data} detail onRemoved={leave} />} /></KeyboardAvoidingView> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <PostSkeleton />}</View>;
}
