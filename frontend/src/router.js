import { createRouter, createWebHistory } from 'vue-router';
import DashboardView from './views/DashboardView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'orders', component: DashboardView },
    {
      path: '/managements',
      name: 'managements',
      component: () => import('./views/ManagementsView.vue'),
    },
    {
      path: '/dlq',
      name: 'dlq',
      component: () => import('./views/FailedJobsDlqView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});
