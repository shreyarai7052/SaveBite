import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRouter from './modules/auth/auth.routes.js';
import bagsRouter from './modules/bags/bags.routes.js';
import notificationsRouter from './modules/notifications/notifications.routes.js';
import ordersRouter from './modules/orders/orders.routes.js';
import { ordersService } from './modules/orders/orders.service.js';
import paymentsRouter from './modules/payments/payments.routes.js';
import { paymentsService } from './modules/payments/payments.service.js';
import shopsRouter from './modules/shops/shops.routes.js';

// Connect vendor cancellation refunds without introducing a circular import
ordersService.setRefundHandler((orderId, reason) =>
  paymentsService.issueRefundForOrder(orderId, reason)
);

export function createApp({ routers = {} } = {}) {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      paymentProvider: env.paymentProvider,
      notificationProvider: env.notificationProvider,
    });
  });

  // Mount module routers (each module keeps its own routes, service & repository)
  app.use('/api', routers.auth || authRouter);
  app.use('/api', routers.shops || shopsRouter);
  app.use('/api', routers.bags || bagsRouter);
  app.use('/api', routers.orders || ordersRouter);
  app.use('/api', routers.payments || paymentsRouter);
  app.use('/api', routers.notifications || notificationsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export default createApp();
