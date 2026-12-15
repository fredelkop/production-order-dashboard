import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router.js';
import { useAuthStore } from './stores/auth.js';
import { setSessionExpiredHandler } from './api/client.js';
import './styles/tokens.css';
import './styles/main.css';
import './styles/motion.css';
import './styles/auth.css';

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);

const auth = useAuthStore(pinia);
setSessionExpiredHandler(() => auth.expire());

// Route changes cross-fade through the View Transitions API. RouterLink navigates with
// router.push, so the wrapper covers every link; the promise contract is unchanged.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

if (typeof document.startViewTransition === 'function') {
  const push = router.push.bind(router);
  router.push = (...args) =>
    reduceMotion.matches
      ? push(...args)
      : new Promise((resolve, reject) => {
          document
            .startViewTransition(async () => {
              try {
                resolve(await push(...args));
              } catch (error) {
                reject(error);
              }
              await nextTick();
            })
            .finished.catch(() => {});
        });
}

async function start() {
  // Restore the session before the first navigation, so a guard never mistakes a signed-in user
  // for a guest and bounces them to the sign-in page.
  await auth.restore();
  app.use(router);
  await router.isReady();
  app.mount('#app');
}

start();
