import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { api, setAccessToken } from '../api/client.js';

// Demo accounts from the brief. Evaluation only; the API still verifies the password. The seeded
// accounts all use DEMO_PASSWORD, and 8C replaces this list with a real sign-in form.
export const DEMO_ACCOUNTS = [
  { email: 'admin@sudo.ai', password: 'Demo123!', label: 'Admin' },
  { email: 'manager@sudo.ai', password: 'Demo123!', label: 'Production Manager' },
  { email: 'operator@sudo.ai', password: 'Demo123!', label: 'Shop Floor Operator' },
];

export const useAuthStore = defineStore('auth', () => {
  const user = ref(null);
  const ready = ref(false);
  const error = ref('');
  const activeEmail = ref(DEMO_ACCOUNTS[0].email);

  const isAdmin = computed(() => user.value?.role === 'Admin');
  const canWrite = computed(() => ['Admin', 'Production Manager'].includes(user.value?.role ?? ''));

  async function signIn(email = activeEmail.value) {
    const account =
      DEMO_ACCOUNTS.find((candidate) => candidate.email === email) ?? DEMO_ACCOUNTS[0];
    error.value = '';
    try {
      const { data } = await api.auth.login({
        email: account.email,
        password: account.password,
      });
      setAccessToken(data.accessToken);
      user.value = data.user;
      activeEmail.value = account.email;
    } catch (caught) {
      error.value = caught.message;
      user.value = null;
    } finally {
      ready.value = true;
    }
    return user.value;
  }

  async function signOut() {
    try {
      await api.auth.logout();
    } catch {
      setAccessToken(null);
    }
    user.value = null;
  }

  return { user, ready, error, activeEmail, isAdmin, canWrite, signIn, signOut };
});
