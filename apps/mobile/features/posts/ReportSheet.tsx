import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { REPORT_REASONS, type ReportReason } from '@vybex/shared';
import { Button, Chip, Field, Sheet } from '@/components/ui';
import { sendReport } from './actions';
const LABEL: Record<ReportReason, string> = { spam: 'Spam', harassment: 'Bullying or harassment', hate: 'Hate', violence: 'Violence', nudity: 'Nudity', misinformation: 'False information', self_harm: 'Self-harm', impersonation: 'Pretending to be someone', copyright: 'Stolen content', other: 'Something else' };
export interface ReportTarget { type: 'user' | 'post' | 'comment' | 'message'; id: string }
export function ReportSheet({ target, onClose }: { target: ReportTarget | null; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null), [details, setDetails] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => { if (!target || !reason) return; setBusy(true); const ok = await sendReport(target.type, target.id, reason, details); setBusy(false); if (ok) { setReason(null); setDetails(''); onClose(); } };
  return <Sheet open={Boolean(target)} onClose={onClose} title="What is wrong?"><ScrollView contentContainerClassName="gap-4 px-5 pb-3 pt-2" keyboardShouldPersistTaps="handled"><View className="flex-row flex-wrap gap-2">{REPORT_REASONS.map((r) => <Chip key={r} label={LABEL[r]} active={reason === r} onPress={() => setReason(r)} />)}</View><Field label="Add details (optional)" value={details} onChangeText={setDetails} maxLength={500} multiline hint={target?.type === 'message' ? 'The text of this message is sent to moderators.' : undefined} /><Button label="Send report" disabled={!reason} loading={busy} onPress={send} /></ScrollView></Sheet>;
}
