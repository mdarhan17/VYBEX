export const compact = (n: number) => (n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, '')}K` : `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M`);
export function ago(iso: string) { const s = Math.max(0, (Date.now() - +new Date(iso)) / 1000); if (s < 60) return 'now'; if (s < 3600) return `${Math.floor(s / 60)}m`; if (s < 86400) return `${Math.floor(s / 3600)}h`; if (s < 604800) return `${Math.floor(s / 86400)}d`; return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(s > 31e6 ? { year: 'numeric' } : {}) }); }
export const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
export const duration = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
export const count = (n: number, one: string, many = `${one}s`) => `${compact(n)} ${n === 1 ? one : many}`;
/** Adds the dashes while someone types a date. */
export const typeDate = (t: string, old: string) => { if (t.length < old.length) return t; const d = t.replace(/\D/g, '').slice(0, 8); return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join('-'); };
