import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState } from 'expo-audio';
import { Pause, Play, Send, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { LIMITS, type Media } from '@vybex/shared';
import { IconButton, Sheet } from '@/components/ui';
import { errorText, type LocalFile, mediaUrl } from '@/services/api';
import { toast } from '@/store/ui';
import { useTheme } from '@/theme/theme';
import { duration } from '@/utils/format';
export function VoiceRecorder({ onSend, onClose }: { onSend: (f: LocalFile) => void; onClose: () => void }) {
  const { c } = useTheme(), rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY), st = useAudioRecorderState(rec, 250), [started, setStarted] = useState(false), busy = useRef(false), ms = st.durationMillis ?? 0;
  useEffect(() => {
    let on = true;
    void (async () => {
      try {
        if (!(await requestRecordingPermissionsAsync()).granted) throw new Error('VYBEX cannot use the microphone. Allow it in your settings.');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true } as never); await rec.prepareToRecordAsync(); if (!on) return; rec.record(); setStarted(true);
      } catch (e) { toast(errorText(e), 'error'); onClose(); }
    })();
    return () => { on = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = async (send: boolean) => {
    if (busy.current) return; busy.current = true;
    try { if (started) await rec.stop(); } catch { /* nothing was recorded */ }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true } as never).catch(() => undefined);
    if (!send) return onClose();
    if (!rec.uri || ms < 500) { toast('That was too short'); return onClose(); }
    const web = Platform.OS === 'web'; onSend({ uri: rec.uri, name: web ? 'voice.webm' : 'voice.m4a', mime: web ? 'audio/webm' : 'audio/mp4', type: 'audio', width: 0, height: 0, durationMs: ms });
  };
  useEffect(() => { if (ms > LIMITS.voiceSeconds * 1000) void stop(true); }, [ms]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Sheet open onClose={() => void stop(false)} title="Voice note"><View className="flex-row items-center justify-between px-6 pb-4 pt-3"><IconButton icon={Trash2} color={c.bad} label="Discard recording" onPress={() => void stop(false)} /><View className="flex-row items-center gap-2.5"><View className="h-3 w-3 rounded-full bg-bad" /><Text accessibilityLiveRegion="polite" className="font-bold text-2xl text-text">{started ? duration(ms) : 'Starting'}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Send voice note" disabled={!started} onPress={() => void stop(true)} className="h-14 w-14 items-center justify-center rounded-full bg-violet"><Send size={22} color="#fff" /></Pressable></View></Sheet>;
}
export function VoiceBubble({ media, mine }: { media: Media; mine: boolean }) {
  const { c } = useTheme(), player = useAudioPlayer(mediaUrl(media.url)), st = useAudioPlayerStatus(player), total = media.durationMs ?? 1, at = Math.min(total, (st.currentTime ?? 0) * 1000), col = mine ? '#fff' : c.text;
  const toggle = () => { if (st.playing) return player.pause(); if (at >= total - 150) void player.seekTo(0); player.play(); };
  return <View className="w-[210px] flex-row items-center gap-3 py-1"><Pressable accessibilityRole="button" accessibilityLabel={st.playing ? 'Pause voice note' : 'Play voice note'} onPress={toggle} className={`h-11 w-11 items-center justify-center rounded-full ${mine ? 'bg-white/20' : 'bg-bg'}`}>{st.playing ? <Pause size={18} color={col} fill={col} /> : <Play size={18} color={col} fill={col} />}</Pressable><View className="flex-1 gap-1.5"><View className={`h-1.5 overflow-hidden rounded-full ${mine ? 'bg-white/30' : 'bg-line'}`}><View className="h-1.5 rounded-full bg-cyan" style={{ width: `${(at / total) * 100}%` }} /></View><Text className={`font-sans text-xs ${mine ? 'text-white/80' : 'text-muted'}`}>{duration(st.playing || at > 0 ? at : total)}</Text></View></View>;
}
