import { useState } from 'react';
import type { Me } from '@vybex/shared';
import { Err } from '../components/ui';
import { api, setTokens } from '../services/api';
export function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [id, setId] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const go = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(null); try { setTokens(await api('POST', '/auth/login', { identifier: id, password: pw, deviceName: 'Admin panel' })); const me = await api<Me>('GET', '/users/me'); if (me.role === 'user') { await api('POST', '/auth/logout').catch(() => undefined); setTokens(null); throw new Error('This account cannot open the admin panel.'); } onDone(me); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
  return <div className="grid min-h-screen place-items-center p-6"><form onSubmit={go} className="w-full max-w-sm space-y-5"><img src="/logo.svg" alt="VYBEX" className="h-12 w-12" /><h1 className="text-3xl font-extrabold tracking-tight">Admin panel</h1><label className="block space-y-1.5 text-sm font-semibold">Email or username<input className="input w-full" autoComplete="username" required value={id} onChange={(e) => setId(e.target.value)} /></label><label className="block space-y-1.5 text-sm font-semibold">Password<input className="input w-full" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} /></label><Err text={err} /><button className="btn btn-main h-11 w-full" disabled={busy}>{busy ? 'Logging in' : 'Log in'}</button></form></div>;
}
