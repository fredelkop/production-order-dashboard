import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { api, setAccessToken } from '../api/client.js';

// Real sign-in against /api/auth. Access tokens live in memory only; the refresh token is an
// httpOnly cookie the browser never exposes to this code.

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null);
  const ready = ref(false);
  const busy = ref(false);
  const error = ref('');

  // An account that cannot sign in yet still needs a page to look at. The pending token is a
  // 10-minute, status-only credential the server hands back with the 403.
  const pendingToken = ref('');
  const pendingEmail = ref('');
  const pendingState = ref('');
  const pendingReason = ref('');

  const isAdmin = computed(() => user.value?.role === 'Admin');
  const canWrite = computed(() =>
    ['Admin', 'Production Manager'].includes(user.value?.role ?? ''),
  );
  const pending = computed(() => Boolean(pendingToken.value));

  function apply(session) {
    setAccessToken(session.accessToken);
    user.value = session.user;
    error.value = '';
    pendingToken.value = '';
    pendingState.value = '';
    pendingReason.value = '';
  }

  function clear() {
    setAccessToken(null);
    user.value = null;
    pendingToken.value = '';
    pendingState.value = '';
    pendingReason.value = '';
  }

  // Shared by password and Google sign-in: the server answers a blocked account with a code and,
  // for pending accounts, a token the awaiting page polls with.
  function blocked(caught, email = '') {
    if (caught.code === 'ACCOUNT_PENDING' && caught.data?.pendingToken) {
      pendingToken.value = caught.data.pendingToken;
      pendingEmail.value = email;
      pendingState.value = 'pending';
      pendingReason.value = '';
      return { pending: true };
    }
    if (caught.code === 'ACCOUNT_REJECTED') {
      pendingEmail.value = email;
      pendingState.value = 'rejected';
      pendingReason.value = caught.data?.reason ?? '';
      return { pending: true };
    }
    return { ok: false, error: caught };
  }

  async function restore() {
    // No session hint means a guest: skip the 401 a pointless refresh would produce. The hint is
    // the non-httpOnly CSRF cookie, which the server only sets alongside a refresh token.
    if (!/(?:^|;\s*)csrf_token=/.test(document.cookie)) {
      clear();
      ready.value = true;
      return;
    }
    try {
      apply(await api.auth.refresh());
    } catch {
      clear();
    } finally {
      ready.value = true;
    }
  }

  async function signIn({ email, password, recaptchaToken }) {
    error.value = '';
    busy.value = true;
    try {
      const { data } = await api.auth.login({ email, password, recaptchaToken });
      apply(data);
      return { ok: true };
    } catch (caught) {
      error.value = caught.message;
      return blocked(caught, email);
    } finally {
      busy.value = false;
    }
  }

  async function signInWithGoogle({ credential, nonce, recaptchaToken }) {
    error.value = '';
    busy.value = true;
    try {
      const { data } = await api.auth.google({ credential, nonce, recaptchaToken });
      if (data.needsRole) return { needsRole: true, signupTicket: data.signupTicket };
      apply(data);
      return { ok: true };
    } catch (caught) {
      error.value = caught.message;
      return blocked(caught);
    } finally {
      busy.value = false;
    }
  }

  async function register(payload) {
    error.value = '';
    busy.value = true;
    try {
      // The server answers a fresh and an existing email the same way, so there is no status
      // token here by design. The awaiting page offers "Check now" after a sign-in attempt has
      // been turned away with ACCOUNT_PENDING and its token.
      await api.auth.register(payload);
      pendingEmail.value = payload.email;
      pendingState.value = 'pending';
      return { ok: true };
    } catch (caught) {
      error.value = caught.message;
      return { ok: false, error: caught };
    } finally {
      busy.value = false;
    }
  }

  async function completeGoogleSignup(signupTicket, requestedRole) {
    busy.value = true;
    try {
      await api.auth.googleComplete({ signupTicket, requestedRole });
      pendingState.value = 'pending';
      return { ok: true };
    } catch (caught) {
      error.value = caught.message;
      return { ok: false, error: caught };
    } finally {
      busy.value = false;
    }
  }

  /** One status read for the awaiting page. The token is scoped to this account only. */
  async function checkStatus() {
    if (!pendingToken.value) return { status: pendingState.value || 'unknown' };
    try {
      const { data } = await api.auth.status(pendingToken.value);
      pendingState.value = data.status;
      pendingReason.value = data.reason ?? '';
      return data;
    } catch (caught) {
      if (caught.code === 'PENDING_TOKEN_INVALID' || caught.code === 'ACCOUNT_MISSING') {
        pendingState.value = 'expired';
      }
      return { status: pendingState.value, error: caught };
    }
  }

  async function signOut() {
    try {
      await api.auth.logout();
    } catch {
      // A logout with a dead session still clears this tab.
    }
    clear();
  }

  /** The session ended without the user asking: idle timeout on the server, or an admin action. */
  function expire() {
    clear();
    error.value = '';
  }

  return {
    user,
    ready,
    busy,
    error,
    pendingToken,
    pendingEmail,
    pendingState,
    pendingReason,
    isAdmin,
    canWrite,
    pending,
    restore,
    signIn,
    signInWithGoogle,
    register,
    completeGoogleSignup,
    checkStatus,
    signOut,
    expire,
  };
});
