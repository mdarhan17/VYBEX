import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { VybeMode } from '@vybex/shared';
interface Toast { id: number; text: string; kind: 'info' | 'error' }
let n = 0;
export const useUi = create<{ createOpen: boolean; toast: Toast | null; setCreateOpen: (v: boolean) => void; hideToast: (id: number) => void }>((set) => ({ createOpen: false, toast: null, setCreateOpen: (createOpen) => set({ createOpen }), hideToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : s)) }));
export const toast = (text: string, kind: Toast['kind'] = 'info') => useUi.setState({ toast: { id: ++n, text, kind } });
interface Prefs { mode: VybeMode; muted: boolean; recent: string[]; aiConsent: boolean; set: (p: Partial<Pick<Prefs, 'mode' | 'muted' | 'aiConsent'>>) => void; addRecent: (q: string) => void; removeRecent: (q?: string) => void }
export const usePrefs = create<Prefs>()(persist((set) => ({ mode: 'all', muted: false, recent: [], aiConsent: false, set: (p) => set(p), addRecent: (q) => set((s) => ({ recent: [q, ...s.recent.filter((r) => r !== q)].slice(0, 12) })), removeRecent: (q) => set((s) => ({ recent: q ? s.recent.filter((r) => r !== q) : [] })) }), { name: 'vybex-prefs', storage: createJSONStorage(() => AsyncStorage) }));
