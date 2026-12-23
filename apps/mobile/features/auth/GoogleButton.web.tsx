import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { finishGoogle } from './google';
interface Gis { accounts: { id: { initialize: (o: object) => void; renderButton: (el: HTMLElement, o: object) => void } } }
export const googleReady = true;
let script: Promise<Gis> | null = null;
const load = () => (script ??= new Promise<Gis>((ok, no) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = () => ok((window as unknown as { google: Gis }).google); s.onerror = () => { script = null; no(new Error('blocked')); }; document.head.append(s); }));
/** On the web, Google requires its own button. */
export function GoogleButton({ clientId }: { clientId: string }) {
  const box = useRef<unknown>(null), [failed, setFailed] = useState(false);
  useEffect(() => { let on = true; load().then((g) => { const el = box.current as HTMLElement | null; if (!on || !el) return; g.accounts.id.initialize({ client_id: clientId, callback: (r: { credential: string }) => void finishGoogle(r.credential) }); g.accounts.id.renderButton(el, { theme: 'filled_black', shape: 'pill', size: 'large', width: 320, text: 'continue_with' }); }).catch(() => { if (on) setFailed(true); }); return () => { on = false; }; }, [clientId]);
  return failed ? <Text className="text-center font-sans text-sm text-muted">Google sign-in could not load. Check your connection or ad blocker.</Text> : <View ref={box as never} className="min-h-[44px] items-center" />;
}
