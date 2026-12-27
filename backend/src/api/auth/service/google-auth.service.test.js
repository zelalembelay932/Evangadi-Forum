import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { test } from 'node:test';

process.env.JWT_SECRET ||= 'google-auth-test-secret';

const [
  { authenticateUser },
  {
    classifyGoogleVerificationError,
    createGoogleAuthService,
    validateVerifiedGooglePayload,
  },
  { generateApplicationToken },
] = await Promise.all([
  import('../../../middleware/authentication.js'),
  import('./google-auth.service.js'),
  import('./auth.service.js'),
]);

const clientId = 'test-web-client.apps.googleusercontent.com';
const verifiedPayload = overrides => ({
  iss: 'https://accounts.google.com',
  aud: clientId,
  email_verified: true,
  sub: 'google-sub-123',
  email: 'User@Example.com',
  given_name: 'Ada',
  family_name: 'Lovelace',
  ...overrides,
});

const accountRow = overrides => ({
  user_id: 42,
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'user@example.com',
  google_sub: 'google-sub-123',
  ...overrides,
});

const createService = ({
  payload = verifiedPayload(),
  bySub = [],
  byEmail = [],
  insert = { insertId: 42 },
  execute,
  verifyCredential,
  createToken = user => `application-token-${user.user_id}`,
  getClientId = () => clientId,
  getEnvironment = () => 'test',
  logVerificationFailure = () => {},
} = {}) => {
  const queries = [];
  const database = execute || (async (sql, params) => {
    queries.push({ sql, params });
    if (sql.includes('WHERE google_sub = ?')) return bySub;
    if (sql.includes('WHERE email = ?')) return byEmail;
    if (sql.startsWith('INSERT INTO users')) return insert;
    throw new Error('Unexpected test query');
  });

  return {
    queries,
    authenticate: createGoogleAuthService({
      execute: database,
      verifyCredential:
        verifyCredential || (async () => payload),
      createToken,
      getClientId,
      getEnvironment,
      logVerificationFailure,
    }),
  };
};

test('rejects missing and empty Google credentials before verification', async () => {
  let verifyCalls = 0;
  const { authenticate } = createService({
    verifyCredential: async () => {
      verifyCalls += 1;
    },
  });

  await assert.rejects(authenticate(undefined), {
    statusCode: 400,
    message: 'Google credential is required.',
  });
  await assert.rejects(authenticate('  '), {
    statusCode: 400,
    message: 'Google credential is required.',
  });
  assert.equal(verifyCalls, 0);
});

test('rejects missing backend Google configuration clearly', async () => {
  const { authenticate } = createService({
    getClientId: () => '',
  });

  await assert.rejects(authenticate('fresh-google-credential'), {
    statusCode: 503,
    message: 'Google sign-in is not configured on the server.',
  });
});

test('classifies malformed, expired, bad-audience, bad-issuer, signature, and network failures', () => {
  const cases = [
    ['Wrong number of segments in token', 'GOOGLE_TOKEN_MALFORMED'],
    ['Token used too late', 'GOOGLE_TOKEN_EXPIRED'],
    ['Wrong recipient, payload audience != requiredAudience', 'GOOGLE_AUDIENCE_MISMATCH'],
    ['Invalid issuer, expected Google', 'GOOGLE_ISSUER_INVALID'],
    ['Invalid token signature: secret-token', 'GOOGLE_SIGNATURE_INVALID'],
    [
      'Failed to retrieve verification certificates: timeout',
      'GOOGLE_CERTIFICATE_FETCH_FAILED',
    ],
  ];

  for (const [message, expectedCode] of cases) {
    assert.equal(
      classifyGoogleVerificationError(new Error(message)).code,
      expectedCode,
    );
  }
});

test('reports an audience mismatch without logging the credential or provider message', async () => {
  const logEntries = [];
  const credential = 'sensitive-google-id-token';
  const { authenticate } = createService({
    verifyCredential: async () => {
      throw new Error('Wrong recipient; token contents: sensitive-google-id-token');
    },
    logVerificationFailure: (...entry) => logEntries.push(entry),
  });

  await assert.rejects(authenticate(credential), error => {
    assert.equal(error.statusCode, 401);
    assert.equal(error.diagnosticCode, 'GOOGLE_AUDIENCE_MISMATCH');
    assert.match(error.message, /same Web Client ID/i);
    return true;
  });

  const safeLog = JSON.stringify(logEntries);
  assert.match(safeLog, /GOOGLE_AUDIENCE_MISMATCH/);
  assert.match(safeLog, /clientConfiguration/);
  assert.doesNotMatch(safeLog, /sensitive-google-id-token|token contents/i);
});

test('uses a generic production message for token verification failures', async () => {
  const { authenticate } = createService({
    verifyCredential: async () => {
      throw new Error('Wrong recipient');
    },
    getEnvironment: () => 'production',
  });

  await assert.rejects(authenticate('fresh-google-credential'), error => {
    assert.equal(error.message, 'Google authentication could not verify this credential.');
    assert.equal(error.diagnosticCode, 'GOOGLE_AUDIENCE_MISMATCH');
    return true;
  });
});

test('validates issuer, audience, verified email, subject, and normalized email', () => {
  assert.deepEqual(
    validateVerifiedGooglePayload(verifiedPayload(), clientId),
    {
      googleSub: 'google-sub-123',
      email: 'user@example.com',
    },
  );

  const invalidPayloads = [
    verifiedPayload({ iss: 'https://example.com' }),
    verifiedPayload({ aud: 'another-client.apps.googleusercontent.com' }),
    verifiedPayload({ email_verified: false }),
    verifiedPayload({ sub: '' }),
    verifiedPayload({ email: 'not-an-email' }),
  ];

  for (const payload of invalidPayloads) {
    assert.throws(() => validateVerifiedGooglePayload(payload, clientId));
  }
});

test('creates a Google-only account without a password and issues an application token', async () => {
  let tokenUser;
  const { authenticate, queries } = createService({
    createToken: user => {
      tokenUser = user;
      return 'application-jwt';
    },
  });

  const result = await authenticate('fresh-google-credential');

  assert.deepEqual(result, {
    user: {
      id: 42,
      firstName: 'Ada',
      lastName: 'Lovelace',
      email: 'user@example.com',
    },
    token: 'application-jwt',
  });
  assert.deepEqual(tokenUser, {
    user_id: 42,
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: 'user@example.com',
    google_sub: 'google-sub-123',
  });
  const insert = queries.find(({ sql }) => sql.startsWith('INSERT INTO users'));
  assert.match(insert.sql, /password_hash, google_sub\) VALUES \(\?, \?, \?, NULL, \?\)/);
  assert.deepEqual(insert.params, [
    'Ada',
    'Lovelace',
    'user@example.com',
    'google-sub-123',
  ]);
});

test('authenticates an existing Google sub without inserting a duplicate account', async () => {
  const { authenticate, queries } = createService({
    bySub: [accountRow()],
    byEmail: [],
  });

  const result = await authenticate('fresh-google-credential');

  assert.equal(result.user.id, 42);
  assert.equal(result.token, 'application-token-42');
  assert.equal(queries.some(({ sql }) => sql.startsWith('INSERT INTO users')), false);
  assert.equal(queries.length, 1);
});

test('does not silently link an existing password account by email', async () => {
  const { authenticate, queries } = createService({
    byEmail: [accountRow({ google_sub: null })],
  });

  await assert.rejects(authenticate('fresh-google-credential'), {
    statusCode: 400,
    message:
      'This email is already registered with a password. Sign in with your existing email and password.',
  });
  assert.equal(queries.some(({ sql }) => sql.startsWith('INSERT INTO users')), false);
});

test('recovers a concurrent duplicate insert when the Google sub now exists', async () => {
  let subLookups = 0;
  const existing = accountRow();
  const execute = async sql => {
    if (sql.includes('WHERE google_sub = ?')) {
      subLookups += 1;
      return subLookups === 1 ? [] : [existing];
    }
    if (sql.includes('WHERE email = ?')) return [];
    if (sql.startsWith('INSERT INTO users')) {
      const error = new Error('duplicate key');
      error.code = 'ER_DUP_ENTRY';
      throw error;
    }
    throw new Error('Unexpected test query');
  };
  const { authenticate } = createService({ execute });

  const result = await authenticate('fresh-google-credential');
  assert.equal(result.user.id, existing.user_id);
  assert.equal(result.token, `application-token-${existing.user_id}`);
  assert.equal(subLookups, 2);
});

test('generates a JWT accepted by the existing authentication middleware', () => {
  const user = {
    user_id: 57,
    first_name: 'Ada',
    last_name: 'Lovelace',
    email: 'ada@example.com',
  };
  const token = generateApplicationToken(user);
  const payload = jwt.verify(token, process.env.JWT_SECRET);

  assert.equal(payload.id, user.user_id);
  assert.equal(payload.firstName, user.first_name);
  assert.equal(payload.lastName, user.last_name);
  assert.ok(payload.exp > payload.iat);

  let nextCalled = false;
  const request = { headers: { authorization: `Bearer ${token}` } };
  authenticateUser(request, {}, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(request.user.id, user.user_id);
});

test('the existing authentication middleware rejects an invalid JWT', () => {
  assert.throws(
    () =>
      authenticateUser(
        { headers: { authorization: 'Bearer invalid-token' } },
        {},
        () => {},
      ),
    { statusCode: 401 },
  );
});
