import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import * as dlqController from '../controllers/dlqController.js';
import * as eventController from '../controllers/eventController.js';
import * as healthController from '../controllers/healthController.js';
import * as managementController from '../controllers/managementController.js';
import * as notificationController from '../controllers/notificationController.js';
import * as orderController from '../controllers/orderController.js';
import * as userController from '../controllers/userController.js';
import {
  authenticate,
  backgroundTraffic,
  authenticatePending,
} from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfMiddleware.js';
import { idempotency } from '../middleware/idempotency.js';
import {
  forgotEmailLimiter,
  forgotIpLimiter,
  googleLimiter,
  loginLimiter,
  registerLimiter,
  resetLimiter,
  tokenLimiter,
} from '../middleware/rateLimiter.js';
import { requireRole } from '../middleware/rbacMiddleware.js';
import { validateRequest } from '../middleware/validateRequest.js';
import * as schemas from '../schemas.js';

const WRITERS = ['Admin', 'Production Manager'];

export function apiRoutes() {
  const router = Router();

  router.get('/health', healthController.get);

  router.post(
    '/auth/login',
    loginLimiter,
    validateRequest({ body: schemas.loginSchema }),
    authController.login,
  );
  router.post(
    '/auth/register',
    registerLimiter,
    validateRequest({ body: schemas.registerSchema }),
    authController.register,
  );
  router.get('/auth/status', authenticatePending, authController.status);
  router.post(
    '/auth/google',
    googleLimiter,
    validateRequest({ body: schemas.googleLoginSchema }),
    authController.google,
  );
  router.post(
    '/auth/google/complete',
    googleLimiter,
    validateRequest({ body: schemas.googleCompleteSchema }),
    authController.googleComplete,
  );
  router.post(
    '/auth/forgot',
    forgotEmailLimiter,
    forgotIpLimiter,
    validateRequest({ body: schemas.forgotPasswordSchema }),
    authController.forgot,
  );
  router.post(
    '/auth/reset',
    resetLimiter,
    validateRequest({ body: schemas.resetPasswordSchema }),
    authController.reset,
  );
  router.post('/auth/refresh', csrfProtection, authController.refresh);
  router.post('/auth/logout', csrfProtection, authController.logout);
  router.post(
    '/auth/token',
    tokenLimiter,
    loginLimiter,
    validateRequest({ body: schemas.tokenLoginSchema }),
    authController.token,
  );
  router.post(
    '/auth/token/refresh',
    tokenLimiter,
    validateRequest({ body: schemas.tokenRefreshSchema }),
    authController.tokenRefresh,
  );

  // SSE cannot send an Authorization header, so the stream uses a single-use ticket instead.
  router.post('/events/ticket', backgroundTraffic, authenticate, eventController.issueTicket);
  router.get('/events/stream', backgroundTraffic, eventController.stream);

  // Registered before the blanket authenticate below so the marker is read in time. Background
  // traffic must never keep an idle session alive.
  router.use('/events/poll', backgroundTraffic);
  router.use('/notifications', backgroundTraffic);

  router.use(authenticate);

  router.get('/auth/me', authController.me);
  router.get(
    '/events/poll',
    validateRequest({ query: schemas.pollQuerySchema }),
    eventController.poll,
  );

  router.get(
    '/notifications',
    validateRequest({ query: schemas.notificationQuerySchema }),
    notificationController.list,
  );
  router.post('/notifications/read-all', notificationController.readAll);
  router.patch(
    '/notifications/:id/read',
    validateRequest({ params: schemas.idParamSchema }),
    notificationController.read,
  );
  router.delete(
    '/notifications/:id',
    validateRequest({ params: schemas.idParamSchema }),
    notificationController.remove,
  );
  router.post(
    '/notifications/:id/restore',
    validateRequest({ params: schemas.idParamSchema }),
    notificationController.restore,
  );

  router.get(
    '/orders',
    validateRequest({ query: schemas.listOrdersQuerySchema }),
    orderController.list,
  );
  router.post(
    '/orders',
    requireRole(...WRITERS),
    idempotency,
    validateRequest({ body: schemas.createOrderSchema }),
    orderController.create,
  );
  router.post(
    '/orders/:id/clone',
    requireRole(...WRITERS),
    validateRequest({ params: schemas.idParamSchema }),
    orderController.clone,
  );
  router.patch(
    '/orders/:id',
    validateRequest({ params: schemas.idParamSchema, body: schemas.updateOrderSchema }),
    orderController.update,
  );
  router.delete(
    '/orders/:id',
    requireRole(...WRITERS),
    validateRequest({ params: schemas.idParamSchema, body: schemas.deleteOrderSchema }),
    orderController.remove,
  );
  router.post(
    '/orders/:id/restore',
    requireRole(...WRITERS),
    validateRequest({ params: schemas.idParamSchema }),
    orderController.restore,
  );

  router.get(
    '/managements',
    validateRequest({ query: schemas.listManagementsQuerySchema }),
    managementController.list,
  );
  router.get(
    '/managements/:id',
    validateRequest({ params: schemas.idParamSchema }),
    managementController.get,
  );
  router.post(
    '/managements',
    requireRole(...WRITERS),
    validateRequest({ body: schemas.managementSchema }),
    managementController.create,
  );
  router.patch(
    '/managements/:id',
    requireRole(...WRITERS),
    validateRequest({ params: schemas.idParamSchema, body: schemas.managementUpdateSchema }),
    managementController.update,
  );
  router.delete(
    '/managements/:id',
    requireRole(...WRITERS),
    validateRequest({ params: schemas.idParamSchema }),
    managementController.remove,
  );

  router.get(
    '/admin/dlq',
    requireRole('Admin'),
    validateRequest({ query: schemas.listDlqQuerySchema }),
    dlqController.list,
  );
  router.post(
    '/admin/dlq/:id/retry',
    requireRole('Admin'),
    validateRequest({ params: schemas.idParamSchema }),
    dlqController.retry,
  );
  router.delete(
    '/admin/dlq/:id',
    requireRole('Admin'),
    validateRequest({ params: schemas.idParamSchema }),
    dlqController.purge,
  );

  router.get(
    '/admin/users',
    requireRole('Admin'),
    validateRequest({ query: schemas.listUsersQuerySchema }),
    userController.list,
  );
  router.post(
    '/admin/users',
    requireRole('Admin'),
    validateRequest({ body: schemas.createUserSchema }),
    userController.create,
  );
  router.get(
    '/admin/users/:id',
    requireRole('Admin'),
    validateRequest({ params: schemas.userIdParamSchema }),
    userController.get,
  );
  router.patch(
    '/admin/users/:id',
    requireRole('Admin'),
    validateRequest({ params: schemas.userIdParamSchema, body: schemas.updateUserSchema }),
    userController.update,
  );
  router.post(
    '/admin/users/:id/reset-password',
    requireRole('Admin'),
    validateRequest({ params: schemas.userIdParamSchema }),
    userController.sendReset,
  );
  router.delete(
    '/admin/users/:id',
    requireRole('Admin'),
    validateRequest({ params: schemas.userIdParamSchema }),
    userController.remove,
  );

  return router;
}
