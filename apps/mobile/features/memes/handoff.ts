import type { LocalFile } from '@/services/api';
/** Passes the finished picture from the editor to the publish screen. A data URL is too long for a route parameter. */
let pending: { file: LocalFile; ai: boolean } | null = null, ai = false;
export const handoff = { give: (file: LocalFile, usedAi: boolean) => { pending = { file, ai: usedAi }; }, take: () => { const p = pending; pending = null; ai = p?.ai ?? false; return p; }, usedAi: () => { const v = ai; ai = false; return v; } };
