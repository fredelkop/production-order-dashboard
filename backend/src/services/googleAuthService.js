import { OAuth2Client } from 'google-auth-library';
import env from '../config/env.js';
import { AppError } from '../errors.js';

let client = null;
let verifier = null;

// Tests inject a fake verifier; production always uses Google's library.
export function setVerifier(fn) {
  verifier = fn;
}

export function resetVerifier() {
  verifier = null;
}

export async function verifyCredential(credential) {
  let payload;
  if (verifier) {
    try {
      payload = await verifier(credential);
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(401, 'Google sign-in could not be verified', { code: 'GOOGLE_INVALID' });
    }
  } else {
    if (!env.googleClientId)
      throw new AppError(503, 'Google sign-in is not configured on this server', {
        code: 'GOOGLE_NOT_CONFIGURED',
      });

    client ??= new OAuth2Client(env.googleClientId);
    try {
      const ticket = await client.verifyIdToken({
        idToken: credential,
        audience: env.googleClientId,
      });
      payload = ticket.getPayload();
    } catch {
      throw new AppError(401, 'Google sign-in could not be verified', { code: 'GOOGLE_INVALID' });
    }
  }

  if (!payload?.email || payload.email_verified !== true) {
    throw new AppError(401, 'That Google account has no verified email address', {
      code: 'GOOGLE_EMAIL_UNVERIFIED',
    });
  }
  return payload;
}
