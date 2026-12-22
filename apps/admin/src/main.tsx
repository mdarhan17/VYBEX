import './index.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Me } from '@vybex/shared';
import { Shell } from './layouts/Shell';
import { Content } from './pages/Content';
import { Login } from './pages/Login';
import { Overview } from './pages/Overview';
import { Reports } from './pages/Reports';
import { AiUsage, Audit, Flags, Health, Trends } from './pages/System';
import { Users } from './pages/Users';
import { api, hasTokens, onSignedOut, setTokens } from './services/api';
const qc = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 10_000 } } });
function App() {
  const [me, setMe] = useState<Me | null | undefined>(hasTokens() ? undefined : null);
  useEffect(() => { if (hasTokens()) api<Me>('GET', '/users/me').then(setMe, () => setMe(null)); return onSignedOut(() => { qc.clear(); setMe(null); }); }, []);
  if (me === undefined) return <p className="p-8 text-muted" role="status">Loading</p>;
  if (!me || me.role === 'user') return <Login onDone={setMe} />;
  const admin = me.role === 'admin';
  return <Routes><Route element={<Shell me={me} logout={async () => { await api('POST', '/auth/logout').catch(() => undefined); setTokens(null); qc.clear(); setMe(null); }} />}><Route index element={<Overview />} /><Route path="reports" element={<Reports />} /><Route path="users" element={<Users me={me} />} /><Route path="content" element={<Content />} /><Route path="trends" element={<Trends />} /><Route path="health" element={<Health />} />{admin && <><Route path="ai" element={<AiUsage />} /><Route path="flags" element={<Flags />} /><Route path="audit" element={<Audit />} /></>}<Route path="*" element={<Navigate to="/" replace />} /></Route></Routes>;
}
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={qc}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></StrictMode>);
