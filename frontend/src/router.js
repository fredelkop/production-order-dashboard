import { createRouter, createWebHistory } from 'vue-router';
import DashboardView from './views/DashboardView.vue';
import { authGuard } from './auth/guard.js';

export { authGuard };

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('./views/LoginView.vue'),
      meta: { public: true },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('./views/RegisterView.vue'),
      meta: { public: true },
    },
    {
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('./views/ForgotPasswordView.vue'),
      meta: { public: true },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('./views/ResetPasswordView.vue'),
      meta: { public: true },
    },
    {
      path: '/awaiting-confirmation',
      name: 'awaiting-confirmation',
      component: () => import('./views/AwaitingConfirmationView.vue'),
      meta: { public: true },
    },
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
    {
      path: '/admin/users',
      name: 'admin-users',
      component: () => import('./views/UsersView.vue'),
      meta: { admin: true },
    },
    {
      path: '/forbidden',
      name: 'forbidden',
      component: () => import('./views/ForbiddenView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

router.beforeEach(authGuard);
