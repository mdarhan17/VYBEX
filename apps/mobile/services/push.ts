import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';
/** Returns a reason when push cannot be turned on, or null when it worked. */
export async function enablePush(): Promise<string | null> {
  if (Platform.OS === 'web') return 'Push notifications work on phones only.';
  if (!Device.isDevice) return 'Push notifications need a real phone, not an emulator.';
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) return 'Push needs an EAS project id in app.json. See docs/SETUP.md.';
  const N = await import('expo-notifications');
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: 'Notifications', importance: N.AndroidImportance.DEFAULT });
  const p = await N.requestPermissionsAsync(); if (!p.granted) return 'Notifications are blocked. Allow them in your phone settings.';
  const { data } = await N.getExpoPushTokenAsync({ projectId }); await api.put('/users/me/push-token', { token: data }); return null;
}
