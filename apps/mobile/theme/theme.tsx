import AsyncStorage from '@react-native-async-storage/async-storage';
import { vars } from 'nativewind';
import { createContext, type ReactNode, useContext } from 'react';
import { useColorScheme, View, type ViewStyle } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ThemeMode = 'dark' | 'amoled' | 'light' | 'system';
export const brand = { violet: '#8B5CF6', blue: '#387BFF', cyan: '#22D3EE', pink: '#FF4D94', good: '#22C55E', bad: '#EF4444' };
const palettes = {
  dark: { bg: '#08090D', surface: '#11131B', card: '#181B25', line: '#262A38', text: '#FFFFFF', muted: '#A4A8B8', link: '#A78BFA' },
  amoled: { bg: '#000000', surface: '#0A0B10', card: '#12141C', line: '#20232E', text: '#FFFFFF', muted: '#A4A8B8', link: '#A78BFA' },
  light: { bg: '#F7F7FB', surface: '#FFFFFF', card: '#ECEDF5', line: '#DDDFEA', text: '#12131A', muted: '#5C6072', link: '#6D3FE0' },
};
type Name = keyof typeof palettes;
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(' ');
const styles = Object.fromEntries(Object.entries(palettes).map(([n, p]) => [n, vars(Object.fromEntries(Object.entries(p).map(([k, v]) => [`--${k}`, rgb(v)])))])) as Record<Name, ReturnType<typeof vars>>;

export const useThemeStore = create<{ mode: ThemeMode; setMode: (m: ThemeMode) => void }>()(persist((set) => ({ mode: 'dark', setMode: (mode) => set({ mode }) }), { name: 'vybex-theme', storage: createJSONStorage(() => AsyncStorage) }));
/** Set by ThemeScope, so icons and text inside a forced scope use its colors too. */
const Forced = createContext<Name | null>(null);
export function useTheme() {
  const forced = useContext(Forced);
  const mode = useThemeStore((s) => s.mode), system = useColorScheme();
  const name: Name = forced ?? (mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode);
  return { name, isLight: name === 'light', c: { ...palettes[name], ...brand } };
}
/** Modals open outside the main view tree, so their content needs its own scope. `force` pins media screens to dark. */
export function ThemeScope({ children, style, force }: { children: ReactNode; style?: ViewStyle; force?: Name }) {
  const { name } = useTheme(), use = force ?? name;
  return <Forced.Provider value={force ?? null}><View style={[styles[use], { flex: 1 }, style]}>{children}</View></Forced.Provider>;
}
