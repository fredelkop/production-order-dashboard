import { beforeEach, describe, expect, it } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { authGuard } from '../src/auth/guard.js';
import { useAuthStore } from '../src/stores/auth.js';

const order = { meta: {}, fullPath: '/' };
const admin = { meta: { admin: true }, fullPath: '/admin/users' };
const login = { meta: { public: true }, fullPath: '/login' };

let auth;

beforeEach(() => {
  setActivePinia(createPinia());
  auth = useAuthStore();
});

describe('authGuard', () => {
  it('sends a guest to the sign-in page and remembers where they were going', () => {
    expect(authGuard({ ...admin, fullPath: '/dlq' })).toEqual({
      name: 'login',
      query: { redirect: '/dlq' },
    });
    expect(authGuard(order)).toEqual({ name: 'login', query: {} });
  });

  it('parks a pending account on the awaiting page', () => {
    auth.pendingToken = 'pending-token';

    expect(authGuard(order)).toEqual({ name: 'awaiting-confirmation' });
  });

  it('keeps a signed-in user out of the auth pages', () => {
    auth.user = { id: 1, role: 'Shop Floor Operator' };

    expect(authGuard(login)).toEqual({ path: '/' });
  });

  it('lets a signed-in user reach the app', () => {
    auth.user = { id: 1, role: 'Shop Floor Operator' };

    expect(authGuard(order)).toBe(true);
  });

  it('turns a non-admin away from an admin page', () => {
    auth.user = { id: 1, role: 'Production Manager' };

    expect(authGuard(admin)).toEqual({ name: 'forbidden' });
  });

  it('lets an admin through', () => {
    auth.user = { id: 1, role: 'Admin' };

    expect(authGuard(admin)).toBe(true);
  });
});
