import { Platform } from 'react-native';
import * as Device from 'expo-device';
import { create } from 'zustand';
import type { Me } from '@vybex/shared';
import type { LoginInput, RegisterInput, UpdateMeInput } from '@vybex/validation';
import { api, ApiError, clearTokens, loadTokens, saveTokens, setSignedOutHandler } from '@/services/api';
import { queryClient } from '@/services/cache';
import { useOutbox } from './outbox';
interface AuthReply { accessToken: string; refreshToken: string; devCode?: string; restored?: boolean }
interface S {
  status: 'loading' | 'offline' | 'out' | 'in'; me: Me | null; devCode: string | null; notice: string | null;
  start: () => Promise<void>; login: (b: LoginInput) => Promise<void>; register: (b: RegisterInput) => Promise<void>; google: (b: { idToken: string; username?: string; dateOfBirth?: string; otp?: string }) => Promise<void>; refreshMe: () => Promise<void>; update: (b: UpdateMeInput) => Promise<void>;
  logout: () => Promise<void>; signedOut: (notice?: string) => void; setDevCode: (c: string | null) => void;
}
const deviceName = () => (Platform.OS === 'web' ? 'Web preview' : [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || Platform.OS);
export const useSession = create<S>((set, get) => ({
  status: 'loading', me: null, devCode: null, notice: null,
  start: async () => {
    set({ status: 'loading' });
    if (!(await loadTokens())) return set({ status: 'out' });
    try { await get().refreshMe(); set({ status: 'in' }); } catch (e) { set({ status: e instanceof ApiError && e.status === 401 ? 'out' : 'offline' }); }
  },
  login: async (b) => { const r = await api.post<AuthReply>('/auth/login', { ...b, deviceName: deviceName() }); await saveTokens(r); await get().refreshMe(); set({ status: 'in', devCode: null, notice: r.restored ? 'Welcome back. Your account will not be deleted.' : null }); },
  register: async (b) => { const r = await api.post<AuthReply>('/auth/register', b); await saveTokens(r); await get().refreshMe(); set({ status: 'in', devCode: r.devCode ?? null }); },
  google: async (b) => { const r = await api.post<AuthReply>('/auth/google', b); await saveTokens(r); await get().refreshMe(); set({ status: 'in', devCode: null, notice: r.restored ? 'Welcome back. Your account will not be deleted.' : null }); },
  refreshMe: async () => set({ me: await api.get<Me>('/users/me') }),
  update: async (b) => set({ me: await api.patch<Me>('/users/me', b) }),
  logout: async () => { await api.post('/auth/logout').catch(() => undefined); await clearTokens(); get().signedOut(); },
  signedOut: (notice) => { queryClient.clear(); useOutbox.getState().clear(); set({ status: 'out', me: null, devCode: null, notice: notice ?? null }); },
  setDevCode: (devCode) => set({ devCode }),
}));
setSignedOutHandler(() => useSession.getState().signedOut('Your session ended. Log in again.'));
