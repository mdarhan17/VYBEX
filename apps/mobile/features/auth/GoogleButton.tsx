import { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin';
import Constants from 'expo-constants';
import { useState } from 'react';
import { Platform } from 'react-native';
import { Button } from '@/components/ui';
import { errorText } from '@/services/api';
import { toast } from '@/store/ui';
import { finishGoogle } from './google';
const iosClientId = Constants.expoConfig?.extra?.googleIosClientId as string | undefined;
/** iPhone builds also need GOOGLE_IOS_CLIENT_ID at build time. See docs/SETUP.md. */
export const googleReady = Platform.OS === 'android' || Boolean(iosClientId);
export function GoogleButton({ clientId }: { clientId: string }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      GoogleSignin.configure({ webClientId: clientId, ...(iosClientId ? { iosClientId } : {}) });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      // Forget the last choice, so people can pick another account.
      await GoogleSignin.signOut().catch(() => undefined);
      const r = await GoogleSignin.signIn();
      if (!isSuccessResponse(r)) return;
      if (!r.data.idToken) throw new Error('Google did not confirm your account. Try again.');
      await finishGoogle(r.data.idToken);
    } catch (e) {
      if (isErrorWithCode(e) && e.code === statusCodes.IN_PROGRESS) return;
      toast(isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE ? 'Google sign-in needs Google Play services on this phone.' : errorText(e), 'error');
    } finally { setBusy(false); }
  };
  return <Button kind="light" label="Continue with Google" loading={busy} onPress={() => void go()} />;
}
