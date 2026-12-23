import { router } from 'expo-router';
import { ApiError, errorText } from '@/services/api';
import { useSession } from '@/store/session';
import { toast } from '@/store/ui';
/** Kept in memory only, while a new person picks a username. */
export const pendingGoogle: { idToken: string | null; otp: boolean } = { idToken: null, otp: false };
export async function finishGoogle(idToken: string) {
  try { await useSession.getState().google({ idToken }); const n = useSession.getState().notice; if (n) toast(n); }
  catch (e) { if (e instanceof ApiError && ['signup_details_required', 'two_factor_required'].includes(e.code)) { pendingGoogle.idToken = idToken; pendingGoogle.otp = e.code === 'two_factor_required'; router.push('/google'); } else toast(errorText(e), 'error'); }
}
