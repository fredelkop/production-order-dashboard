import { Router } from 'express';
import * as authController from '../controllers/authController.js';
import * as dlqController from '../controllers/dlqController.js';
import * as eventController from '../controllers/eventController.js';
import * as healthController from '../controllers/healthController.js';
import * as managementController from '../controllers/managementController.js';
import * as orderController from '../controllers/orderController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { csrfProtection } from '../middleware/csrfMiddleware.js';
import { idempotency } from '../middleware/idempotency.js';
import { loginLimiter } from '../middleware/rateLimiter.js';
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
  router.post('/auth/refresh', csrfProtection, authController.refresh);
  router.post('/auth/logout', csrfProtection, authController.logout);

  // SSE cannot send an Authorization header, so the stream uses a single-use ticket instead.
  router.post('/events/ticket', authenticate, eventController.issueTicket);
  router.get('/events/stream', eventController.stream);

  router.use(authenticate);

  router.get('/auth/me', authController.me);
  router.get(
    '/events/poll',
    validateRequest({ query: schemas.pollQuerySchema }),
    eventController.poll,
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

  return router;
}
