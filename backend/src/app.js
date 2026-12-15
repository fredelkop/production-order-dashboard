import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import env from './config/env.js';
import { getDb } from './config/db.js';
import { subscribe } from './infrastructure/eventBus.js';
import { registerHandler } from './infrastructure/jobQueue.js';
import { dispatchToMes } from './infrastructure/mesDispatch.js';
import { errorHandler, notFound, requestContext } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { insert as recordAudit } from './repositories/auditRepository.js';
import { apiRoutes } from './routes/apiRoutes.js';
import * as dlqService from './services/dlqService.js';
import { registerCleanupJob } from './services/maintenanceService.js';
import { registerSubscribers } from './services/notificationService.js';

let workersWired = false;

function wireWorkers() {
  if (workersWired) return;
  workersWired = true;

  registerHandler('mes.schedule', dispatchToMes);
  registerHandler('audit.record', (payload) => recordAudit(payload));

  subscribe((event) => {
    if (event.type !== 'job.failed') return;
    dlqService.record({
      jobId: event.data.jobId,
      jobType: event.data.jobType,
      payload: event.data.payload,
      error: new Error(event.data.error),
      attempts: event.data.attempts,
    });
  });

  registerSubscribers();
  registerCleanupJob();
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  getDb();
  wireWorkers();

  app.use(requestContext);
  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use('/api', apiLimiter);
  app.use('/api/v1', apiRoutes());
  app.use('/api', apiRoutes());

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
