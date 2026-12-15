<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import AuthLayout from '../components/AuthLayout.vue';
import AwaitingPanel from '../components/AwaitingPanel.vue';
import { useAuthStore } from '../stores/auth.js';

const POLL_MS = 15_000;
const POLL_MAX_MS = 120_000;

const auth = useAuthStore();
const router = useRouter();
const checking = ref(false);

let timer = null;
let delay = POLL_MS;

function clearTimer() {
  if (timer) clearTimeout(timer);
  timer = null;
}

function schedule() {
  clearTimer();
  if (auth.pendingState !== 'pending' || document.hidden) return;
  timer = setTimeout(() => check(), delay);
}

async function check() {
  if (!auth.pendingToken || checking.value) return;
  checking.value = true;
  const result = await auth.checkStatus();
  checking.value = false;
  // A failed check backs off; the server being unreachable is not a reason to hammer it.
  delay = result?.error ? Math.min(POLL_MAX_MS, delay * 2) : POLL_MS;
  if (result?.status !== 'approved') schedule();
}

function signIn() {
  router.push('/login');
}

function onVisibility() {
  if (document.hidden) {
    clearTimer();
    return;
  }
  check();
}

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisibility);
  if (auth.pendingState === 'pending') await check();
});

onBeforeUnmount(() => {
  clearTimer();
  document.removeEventListener('visibilitychange', onVisibility);
});
</script>

<template>
  <AuthLayout>
    <AwaitingPanel
      :email="auth.pendingEmail"
      :status="auth.pendingState || 'pending'"
      :reason="auth.pendingReason"
      :can-check="Boolean(auth.pendingToken) && auth.pendingState === 'pending'"
      :checking="checking"
      @check="check"
      @signin="signIn"
    />
  </AuthLayout>
</template>
