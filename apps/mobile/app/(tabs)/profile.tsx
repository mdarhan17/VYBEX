import { ProfileView } from '@/features/posts/ProfileView';
import { useSession } from '@/store/session';
export default function Me() { const me = useSession((s) => s.me); return me ? <ProfileView username={me.username} /> : null; }
