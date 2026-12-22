import { useQuery } from '@tanstack/react-query';
import { MonitorSmartphone } from 'lucide-react-native';
import { ScrollView, View } from 'react-native';
import { Button, Failed, Header, Row, Skeleton } from '@/components/ui';
import { api, errorText } from '@/services/api';
import { toast } from '@/store/ui';
import { ago } from '@/utils/format';
interface D { id: string; deviceName: string; lastUsedAt: string; current: boolean }
export default function Devices() {
  const q = useQuery({ queryKey: ['devices'], queryFn: () => api.get<{ items: D[] }>('/auth/sessions') }), end = async (p: string) => { try { await api.del(`/auth/sessions/${p}`); toast('Logged out'); void q.refetch(); } catch (e) { toast(errorText(e), 'error'); } };
  return <View className="flex-1 bg-bg"><Header title="Devices" />{q.isPending ? <View className="p-5"><Skeleton className="h-14 rounded-2xl" /></View> : q.isError ? <Failed error={q.error} retry={q.refetch} /> : <ScrollView>{q.data.items.map((d) => <Row key={d.id} icon={MonitorSmartphone} label={d.deviceName} hint={d.current ? 'This device' : ago(d.lastUsedAt) === 'now' ? 'Active now' : `Last active ${ago(d.lastUsedAt)} ago`} right={d.current ? null : <Button small kind="danger" label="Log out" onPress={() => void end(d.id)} />} />)}{q.data.items.length > 1 && <Button className="m-5" kind="danger" label="Log out all other devices" onPress={() => void end('others')} />}</ScrollView>}</View>;
}
