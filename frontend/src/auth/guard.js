import { useAuthStore } from '../stores/auth.js';

/**
 * - Signed-out users only ever see the auth pages.
 * - Signed-in users never see an auth page again.
 * - A pending or rejected account is parked on its status page.
 * - `meta.admin` routes are Admin only (the Users page joins them in 8D).
 */
export function authGuard(to) {
  const auth = useAuthStore();

  if (to.meta?.public) {
    return auth.user ? { path: '/' } : true;
  }

  if (!auth.user) {
    if (auth.pending) return { name: 'awaiting-confirmation' };
    return {
      name: 'login',
      query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : {},
    };
  }

  if (to.meta?.admin && !auth.isAdmin) return { name: 'forbidden' };
  return true;
}
