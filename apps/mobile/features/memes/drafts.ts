import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
export interface Layer { id: string; kind: 'text' | 'sticker'; value: string; x: number; y: number; w: number; scale: number; rot: number; color: string; outline: boolean; caps: boolean }
export interface Stroke { d: string; color: string; width: number }
export interface Background { uri: string; width: number; height: number; name?: string; remote: boolean }
export interface Draft { id: string; bg: Background; layers: Layer[]; strokes: Stroke[]; ai: boolean; updatedAt: string }
const copy = (bg: Background, id: string): Background => {
  // Photos from the picker sit in a cache that the phone may clear, so drafts keep their own copy.
  if (bg.remote || Platform.OS === 'web' || bg.uri.includes('/meme-drafts/')) return bg;
  const dir = new Directory(Paths.document, 'meme-drafts'); if (!dir.exists) dir.create({ intermediates: true });
  const to = new File(dir, `${id}.jpg`); if (to.exists) to.delete(); new File(bg.uri).copy(to); return { ...bg, uri: to.uri };
};
interface S { items: Draft[]; save: (d: Omit<Draft, 'updatedAt'>) => void; remove: (id: string) => void }
export const useDrafts = create<S>()(persist((set, get) => ({
  items: [],
  save: (d) => { const n: Draft = { ...d, bg: copy(d.bg, d.id), updatedAt: new Date().toISOString() }; set({ items: [n, ...get().items.filter((x) => x.id !== d.id)].slice(0, 30) }); },
  remove: (id) => { const d = get().items.find((x) => x.id === id); if (d && !d.bg.remote && Platform.OS !== 'web') { try { new File(d.bg.uri).delete(); } catch { /* already gone */ } } set({ items: get().items.filter((x) => x.id !== id) }); },
}), { name: 'vybex-meme-drafts', storage: createJSONStorage(() => AsyncStorage) }));
/** What the editor opens with. */
export const editorStart: { current: { bg: Background; layers?: Layer[]; strokes?: Stroke[]; draftId?: string; ai?: boolean; remixOf?: string; target?: 'story' } | null } = { current: null };
