import { type Href, router } from 'expo-router';
/** Goes back, or somewhere sensible when the screen was opened directly from a link. */
export const goBack = (fallback: Href = '/') => { if (router.canGoBack()) router.back(); else router.replace(fallback); };
