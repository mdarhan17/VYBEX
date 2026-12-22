import { useLocalSearchParams } from 'expo-router';
import { Hash } from 'lucide-react-native';
import { View } from 'react-native';
import { Empty, Header } from '@/components/ui';
import { PostList, usePosts } from '@/features/posts/PostList';
export default function Tag() { const { tag } = useLocalSearchParams<{ tag: string }>(), q = usePosts(['tag', tag], `/posts/tag/${encodeURIComponent(tag)}`); return <View className="flex-1 bg-bg"><Header title={`#${tag}`} /><PostList query={q} bottom={40} empty={<Empty icon={Hash} title="No posts with this tag" text="Use it in a post and it will show up here." />} /></View>; }
