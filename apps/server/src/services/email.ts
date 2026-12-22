import nodemailer from 'nodemailer';
import { env, isProd } from '../config/env.js';
import { logger } from '../config/logger.js';
const transport = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null;
/** Without SMTP (development only) the code goes to the server log and back in the response as `devCode`. */
export async function sendCode(to: string, purpose: 'verify_email' | 'reset_password', code: string): Promise<{ devCode?: string }> {
  const what = purpose === 'verify_email' ? 'verify your email' : 'reset your password';
  if (transport) {
    await transport.sendMail({ from: env.MAIL_FROM, to, subject: `${code} is your VYBEX code`, text: `Use ${code} to ${what}. The code works for 15 minutes.\n\nIf you did not ask for this, ignore this email.` });
    return {};
  }
  if (isProd) throw new Error('SMTP is not configured');
  logger.info(`[development] code to ${what} for ${to}: ${code}`);
  return { devCode: code };
}
