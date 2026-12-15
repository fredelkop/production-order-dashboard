import { jest } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../src/app.js';
import env from '../src/config/env.js';
import { resetCircuit } from '../src/services/recaptchaService.js';
import * as googleAuthService from '../src/services/googleAuthService.js';
import { hashPassword } from '../src/services/passwordService.js';
import * as userRepository from '../src/repositories/userRepository.js';
import { cookiesOf, resetWorld, seedTestUsers, uniqueEmail } from './helpers/users.js';

const app = createApp();
seedTestUsers();
const originalFetch = globalThis.fetch;
const originalHostnames = [...env.recaptcha.hostnames];
const PASSWORD = 'StrongPassphrase1';

beforeEach(resetWorld);

afterEach(() => {
  env.recaptcha.enabled = false;
  env.recaptcha.hostnames = [...originalHostnames];
  googleAuthService.resetVerifier();
  resetCircuit();
  globalThis.fetch = originalFetch;
});

function makeUser(overrides = {}) {
  return userRepository.insert({
    id: `usr_${Math.random().toString(16).slice(2)}`,
    email: uniqueEmail('member'),
    name: 'Test Member',
    passwordHash: hashPassword(PASSWORD),
    role: 'Production Manager',
    status: 'approved',
    ...overrides,
  });
}

describe('reCAPTCHA', () => {
  function mockGoogle(payload) {
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => payload,
    });
  }

  it('accepts a token with a good score and the expected action', async () => {
    const user = makeUser();
    env.recaptcha.enabled = true;
    env.recaptcha.secret = 'test-secret';
    mockGoogle({ success: true, score: 0.9, action: 'login', hostname: 'localhost' });

    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD, recaptchaToken: 'good-token' })
      .expect(200);

    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects a low score, a wrong action and a missing token', async () => {
    const user = makeUser();
    env.recaptcha.enabled = true;
    env.recaptcha.secret = 'test-secret';

    mockGoogle({ success: true, score: 0.1, action: 'login', hostname: 'localhost' });
    const low = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD, recaptchaToken: 'low' })
      .expect(400);
    expect(low.body.code).toBe('RECAPTCHA_FAILED');

    mockGoogle({ success: true, score: 0.9, action: 'register', hostname: 'localhost' });
    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD, recaptchaToken: 'action' })
      .expect(400);

    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(400);
  });

  it('rejects a hostname outside the allow-list', async () => {
    const user = makeUser();
    env.recaptcha.enabled = true;
    env.recaptcha.secret = 'test-secret';
    env.recaptcha.hostnames = ['app.sudo.ai'];
    mockGoogle({ success: true, score: 0.9, action: 'login', hostname: 'evil.example' });

    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD, recaptchaToken: 'host' })
      .expect(400);
  });

  it('fails closed when Google is unreachable', async () => {
    const user = makeUser();
    env.recaptcha.enabled = true;
    env.recaptcha.secret = 'test-secret';
    globalThis.fetch = jest.fn().mockRejectedValue(new Error('network down'));

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD, recaptchaToken: 'down' })
      .expect(503);
    expect(response.body.code).toBe('RECAPTCHA_UNAVAILABLE');
  });

  it('skips verification when disabled or unconfigured', async () => {
    const user = makeUser();
    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    expect(globalThis.fetch).toBe(originalFetch);
  });
});

describe('Google sign-in', () => {
  function payload(overrides = {}) {
    return {
      sub: 'google-sub-1',
      email: `google.${Math.random().toString(16).slice(2)}@example.com`,
      email_verified: true,
      name: 'Google Member',
      nonce: 'nonce-12345678',
      ...overrides,
    };
  }

  function google(body) {
    return request(app)
      .post('/api/auth/google')
      .send({ credential: 'fake-google-credential', nonce: 'nonce-12345678', ...body });
  }

  it('signs in a known, approved account', async () => {
    const claims = payload();
    googleAuthService.setVerifier(async () => claims);
    makeUser({
      email: claims.email,
      googleSub: claims.sub,
      emailVerifiedAt: new Date().toISOString(),
    });

    const response = await google({}).expect(200);
    expect(response.body.data.user.email).toBe(claims.email);
    expect(response.body.data.accessToken).toEqual(expect.any(String));
    expect(cookiesOf(response).refresh_token).toEqual(expect.any(String));
  });

  it('rejects a nonce mismatch, an unverified email and an invalid token', async () => {
    googleAuthService.setVerifier(async () => payload({ nonce: 'a-different-nonce' }));
    await google({}).expect(401);

    googleAuthService.resetVerifier();
    googleAuthService.setVerifier(async () => payload({ email_verified: false }));
    const unverified = await google({}).expect(401);
    expect(unverified.body.code).toBe('GOOGLE_EMAIL_UNVERIFIED');

    googleAuthService.resetVerifier();
    googleAuthService.setVerifier(async () => {
      throw Object.assign(new Error('Wrong recipient'), { name: 'Error' });
    });
    const invalid = await google({}).expect(401);
    expect(invalid.body.code).toBe('GOOGLE_INVALID');
  });

  it('asks for a role when the email is new, then creates a pending account once', async () => {
    const claims = payload({ sub: 'google-new', email: uniqueEmail('google-new') });
    googleAuthService.setVerifier(async () => claims);

    const first = await google({}).expect(200);
    expect(first.body.data.needsRole).toBe(true);
    const signupTicket = first.body.data.signupTicket;
    expect(signupTicket).toEqual(expect.any(String));

    await request(app)
      .post('/api/auth/google/complete')
      .send({ signupTicket, requestedRole: 'Production Manager' })
      .expect(202);

    expect(userRepository.findByEmail(claims.email)).toMatchObject({
      status: 'pending',
      role: 'Production Manager',
      google_sub: 'google-new',
    });

    await request(app)
      .post('/api/auth/google/complete')
      .send({ signupTicket, requestedRole: 'Production Manager' })
      .expect(400);
  });

  it('links an unverified local account, clears its password and revokes sessions', async () => {
    const user = makeUser({ emailVerifiedAt: null });
    const session = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);

    googleAuthService.setVerifier(async () =>
      payload({ sub: 'google-link', email: user.email, name: user.name }),
    );
    await google({}).expect(200);

    const linked = userRepository.findById(user.id);
    expect(linked.password_hash).toBeNull();
    expect(linked.google_sub).toBe('google-link');
    expect(linked.email_verified_at).toEqual(expect.any(String));

    const cookie = cookiesOf(session);
    await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `refresh_token=${cookie.refresh_token}; csrf_token=${cookie.csrf_token}`)
      .set('X-CSRF-Token', session.body.data.csrfToken)
      .expect(401);

    await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(401);
  });

  it('keeps the account status rules for a pending Google user', async () => {
    const claims = payload({ sub: 'google-pending', email: uniqueEmail('google-pending') });
    googleAuthService.setVerifier(async () => claims);
    makeUser({
      email: claims.email,
      googleSub: claims.sub,
      status: 'pending',
      emailVerifiedAt: new Date().toISOString(),
    });

    const response = await google({}).expect(403);
    expect(response.body.code).toBe('ACCOUNT_PENDING');
  });
});
