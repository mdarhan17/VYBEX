import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { View } from 'react-native';
import { IconButton } from '@/components/ui';
import { ProfileView } from '@/features/posts/ProfileView';
export default function User() { const { username } = useLocalSearchParams<{ username: string }>(); return <ProfileView key={username} username={username} back={<View className="self-start rounded-full bg-black/40"><IconButton icon={ChevronLeft} size={26} color="#fff" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /></View>} />; }
