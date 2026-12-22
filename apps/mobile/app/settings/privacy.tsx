import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Me } from '@vybex/shared';
import type { UpdateMeInput } from '@vybex/validation';
import { Chip, Confirm, Header, Toggle } from '@/components/ui';
import { errorText } from '@/services/api';
import { queryClient } from '@/services/cache';
import { enablePush } from '@/services/push';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
const WHO: [Me['privacy']['messages'], string][] = [['everyone', 'Everyone'], ['following', 'People you follow'], ['none', 'Nobody new']];
export default function Privacy() {
  const me = useSession((s) => s.me)!, update = useSession((s) => s.update), [open, setOpen] = useState(false), set = async (b: UpdateMeInput) => { try { await update(b); void queryClient.invalidateQueries({ queryKey: ['posts'] }); } catch (e) { toast(errorText(e), 'error'); } };
  return <View className="flex-1 bg-bg"><Header title="Privacy and notifications" /><ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
    <Toggle label="Private account" hint="Only followers you approve can see your posts" value={me.isPrivate} onChange={(v) => (v ? void set({ isPrivate: true }) : setOpen(true))} />
    <View className="gap-3 px-5 py-4"><Text className="font-semi text-base text-text">Who can start a chat with you</Text><View className="flex-row flex-wrap gap-2">{WHO.map(([k, l]) => <Chip key={k} label={l} active={me.privacy.messages === k} onPress={() => void set({ privacy: { messages: k } })} />)}</View><Text className="font-sans text-[13px] leading-5 text-muted">Messages from people you do not follow arrive as requests first.</Text></View>
    <Toggle label="Show when I am online" hint="People you chat with see a green dot" value={me.privacy.showActivity} onChange={(v) => void set({ privacy: { showActivity: v } })} /><Toggle label="Personalize my feed" hint="When off, For you ignores your interests and what you like" value={me.privacy.personalization} onChange={(v) => void set({ privacy: { personalization: v } })} />
    <Toggle label="Push notifications" value={me.privacy.pushEnabled} onChange={async (v) => { if (v) { const why = await enablePush().catch((e) => errorText(e)); if (why) return toast(why, 'error'); } await set({ privacy: { pushEnabled: v } }); }} /></ScrollView>
    <Confirm open={open} danger={false} onClose={() => setOpen(false)} title="Make your account public?" text="Everyone will be able to see your public posts, and waiting follow requests will be accepted." action="Make public" onConfirm={() => void set({ isPrivate: false })} /></View>;
}
