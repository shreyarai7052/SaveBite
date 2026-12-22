import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { notificationsService as defaultService } from './notifications.service.js';
import { listNotificationsQuerySchema } from './notifications.validation.js';

export function createNotificationsRouter(service = defaultService) {
  const router = Router();

  router.get(
    '/notifications',
    authenticate,
    validate(listNotificationsQuerySchema, 'query'),
    async (req, res, next) => {
      try {
        const notifications = await service.listMyNotifications(
          req.user.id,
          req.query
        );
        res.status(200).json({ notifications });
      } catch (err) {
        next(err);
      }
    }
  );

  router.patch('/notifications/read-all', authenticate, async (req, res, next) => {
    try {
      const result = await service.markAllNotificationsRead(req.user.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.patch('/notifications/:id/read', authenticate, async (req, res, next) => {
    try {
      const notification = await service.markNotificationRead(
        req.params.id,
        req.user.id
      );
      res.status(200).json({ notification });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export default createNotificationsRouter();
