import { createApp, nextTick } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router.js';
import './styles/tokens.css';
import './styles/main.css';

const app = createApp(App).use(createPinia()).use(router);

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

app.mount('#app');
