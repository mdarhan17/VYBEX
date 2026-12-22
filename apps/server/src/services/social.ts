import { createRemoteJWKSet, jwtVerify } from 'jose';
import { env, list } from '../config/env.js';
import { unauthorized, unavailable } from '../utils/errors.js';
const google = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const apple = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));
export const socialEnabled = { google: list(env.GOOGLE_CLIENT_IDS).length > 0, apple: list(env.APPLE_CLIENT_IDS).length > 0 };
export async function verifySocial(provider: 'google' | 'apple', idToken: string) {
  if (!socialEnabled[provider]) throw unavailable(`${provider === 'google' ? 'Google' : 'Apple'} sign-in is not set up on this server`, 'provider_not_configured');
  try {
    const { payload } = provider === 'google'
      ? await jwtVerify(idToken, google, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: list(env.GOOGLE_CLIENT_IDS) })
      : await jwtVerify(idToken, apple, { issuer: 'https://appleid.apple.com', audience: list(env.APPLE_CLIENT_IDS) });
    const verified = payload.email_verified === true || payload.email_verified === 'true';
    if (!payload.sub || typeof payload.email !== 'string' || !verified) throw new Error('no verified email');
    return { sub: payload.sub, email: payload.email.toLowerCase(), name: typeof payload.name === 'string' ? payload.name : '' };
  } catch { throw unauthorized('That sign-in could not be confirmed. Try again.', 'social_invalid'); }
}
