import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../services/api';
/** Runs a change, then reloads what is on screen. */
export function useAct() {
  const qc = useQueryClient(), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const run = async (method: string, path: string, body?: unknown) => { setBusy(true); setError(null); try { await api(method, path, body); await qc.invalidateQueries(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setBusy(false); } };
  return { run, busy, error };
}
