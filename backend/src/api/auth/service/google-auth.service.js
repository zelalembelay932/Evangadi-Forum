import { OAuth2Client } from 'google-auth-library';
import { safeExecute } from '../../../../db/config.js';
import {
  BadRequestError,
  ServiceUnavailableError,
  UnauthenticatedError,
} from '../../../utils/errors/index.js';
import {
  generateApplicationToken,
  toApplicationUser,
} from './auth.service.js';

const GOOGLE_ISSUERS = new Set([
  'accounts.google.com',
  'https://accounts.google.com',
]);

const verificationDiagnostics = [
  {
    code: 'GOOGLE_AUDIENCE_MISMATCH',
    pattern: /wrong recipient|audience|aud\b/i,
    message:
      'Google token audience does not match the backend Client ID. Configure the same Web Client ID in frontend and backend.',
  },
  {
    code: 'GOOGLE_TOKEN_EXPIRED',
    pattern: /token used too late|expired|expiration|exp field/i,
    message:
      'The Google credential has expired. Try signing in again to obtain a fresh credential.',
  },
  {
    code: 'GOOGLE_CLOCK_SKEW',
    pattern: /token used too early|issue time/i,
    message:
      'The Google credential time is not yet valid. Check that the server clock is synchronized.',
  },
  {
    code: 'GOOGLE_ISSUER_INVALID',
    pattern: /invalid issuer/i,
    message: 'Google returned a token from an unexpected issuer.',
  },
  {
    code: 'GOOGLE_SIGNATURE_INVALID',
    pattern: /invalid token signature|no pem found|signature/i,
    message:
      'Google could not verify the token signature. Sign in again and check server connectivity.',
  },
  {
    code: 'GOOGLE_CERTIFICATE_FETCH_FAILED',
    pattern:
      /failed to retrieve verification certificates|enotfound|econn|etimedout|eai_again|network/i,
    message:
      'The server could not retrieve Google verification certificates. Check its network and DNS access.',
  },
  {
    code: 'GOOGLE_TOKEN_MALFORMED',
    pattern: /wrong number of segments|parse token|malformed|invalid token/i,
    message:
      'The submitted value is not a valid Google ID token. Sign in again and try once more.',
  },
];

const verifyGoogleCredential = async (credential, clientId) => {
  const client = new OAuth2Client(clientId);
  const ticket = await client.verifyIdToken({
    idToken: credential,
    audience: clientId,
  });
  return ticket.getPayload();
};

export const classifyGoogleVerificationError = error => {
  const safeMessage = typeof error?.message === 'string' ? error.message : '';
  return (
    verificationDiagnostics.find(({ pattern }) => pattern.test(safeMessage)) || {
      code: 'GOOGLE_VERIFICATION_FAILED',
      message:
        'Google could not verify this credential. Check the backend Client ID and try signing in again.',
    }
  );
};

const safeErrorCode = error => {
  const code = error?.code;
  return typeof code === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(code)
    ? code
    : 'UNAVAILABLE';
};

const createVerificationError = (
  error,
  clientId,
  environment,
  logVerificationFailure,
) => {
  const diagnostic = classifyGoogleVerificationError(error);

  const errorType =
    typeof error?.name === 'string' &&
    /^[A-Za-z0-9_.-]{1,64}$/.test(error.name)
      ? error.name
      : 'UnknownError';

  logVerificationFailure('[GOOGLE AUTH] Verification failed', {
    errorType,
    errorCode: safeErrorCode(error),
    diagnostic: diagnostic.code,
    clientConfiguration: clientId ? 'PRESENT' : 'MISSING',
    credentialReceived: 'YES',
  });

  const authError = new UnauthenticatedError(
    environment === 'production'
      ? 'Google authentication could not verify this credential.'
      : diagnostic.message,
  );
  authError.diagnosticCode = diagnostic.code;
  return authError;
};

export const validateVerifiedGooglePayload = (payload, clientId) => {
  if (!payload || !GOOGLE_ISSUERS.has(payload.iss)) {
    throw new UnauthenticatedError('The Google credential issuer is invalid.');
  }

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(clientId)) {
    throw new UnauthenticatedError(
      'The Google credential audience does not match this application.',
    );
  }

  if (payload.email_verified !== true) {
    throw new UnauthenticatedError('Google did not verify this email address.');
  }

  const googleSub =
    typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const email =
    typeof payload.email === 'string'
      ? payload.email.trim().toLowerCase()
      : '';

  if (!googleSub || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new UnauthenticatedError(
      'Google did not provide a valid account identifier or email.',
    );
  }

  return { googleSub, email };
};

export const createGoogleAuthService = ({
  execute = safeExecute,
  verifyCredential = verifyGoogleCredential,
  createToken = generateApplicationToken,
  getClientId = () => process.env.GOOGLE_CLIENT_ID?.trim(),
  getEnvironment = () => process.env.NODE_ENV,
  logVerificationFailure = (...args) => console.error(...args),
} = {}) => async credential => {
  if (typeof credential !== 'string' || !credential.trim()) {
    throw new BadRequestError('Google credential is required.');
  }

  const clientId = getClientId();
  if (!clientId) {
    throw new ServiceUnavailableError(
      'Google sign-in is not configured on the server.',
    );
  }

  let payload;
  try {
    payload = await verifyCredential(credential.trim(), clientId);
  } catch (error) {
    throw createVerificationError(
      error,
      clientId,
      getEnvironment(),
      logVerificationFailure,
    );
  }

  const { googleSub, email } = validateVerifiedGooglePayload(
    payload,
    clientId,
  );

  const subRows = await execute(
    'SELECT user_id, first_name, last_name, email, google_sub FROM users WHERE google_sub = ? LIMIT 1',
    [googleSub],
  );

  if (subRows.length > 0) {
    const user = subRows[0];
    return {
      user: toApplicationUser(user),
      token: createToken(user),
    };
  }

  const emailRows = await execute(
    'SELECT user_id, first_name, last_name, email, google_sub, password_hash FROM users WHERE email = ? LIMIT 1',
    [email],
  );

  if (emailRows.length > 0) {
    throw new BadRequestError(
      'This email is already registered with a password. Sign in with your existing email and password.',
    );
  }

  const firstName =
    typeof payload.given_name === 'string' && payload.given_name.trim()
      ? payload.given_name.trim().slice(0, 50)
      : 'Google';
  const lastName =
    typeof payload.family_name === 'string' && payload.family_name.trim()
      ? payload.family_name.trim().slice(0, 50)
      : 'User';

  let insertResult;
  try {
    insertResult = await execute(
      'INSERT INTO users (first_name, last_name, email, password_hash, google_sub) VALUES (?, ?, ?, NULL, ?)',
      [firstName, lastName, email, googleSub],
    );
  } catch (error) {
    if (error?.code !== 'ER_DUP_ENTRY') {
      throw error;
    }

    const existingBySub = await execute(
      'SELECT user_id, first_name, last_name, email, google_sub FROM users WHERE google_sub = ? LIMIT 1',
      [googleSub],
    );
    if (existingBySub.length > 0) {
      const user = existingBySub[0];
      return {
        user: toApplicationUser(user),
        token: createToken(user),
      };
    }

    const existingByEmail = await execute(
      'SELECT user_id FROM users WHERE email = ? LIMIT 1',
      [email],
    );
    if (existingByEmail.length > 0) {
      throw new BadRequestError(
        'This email is already registered with a password. Sign in with your existing email and password.',
      );
    }

    throw new BadRequestError(
      'Google account registration conflicted with another request. Please try again.',
    );
  }

  const createdUser = {
    user_id: insertResult.insertId,
    first_name: firstName,
    last_name: lastName,
    email,
    google_sub: googleSub,
  };

  return {
    user: toApplicationUser(createdUser),
    token: createToken(createdUser),
  };
};

export const googleAuthService = createGoogleAuthService();
