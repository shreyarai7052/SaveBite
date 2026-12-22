import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { authService as defaultAuthService } from './auth.service.js';
import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from './auth.validation.js';

export function createAuthRouter(service = defaultAuthService) {
  const router = Router();

  router.post(
    '/auth/register',
    validate(registerSchema),
    async (req, res, next) => {
      try {
        const result = await service.register(req.body);
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  router.post('/auth/login', validate(loginSchema), async (req, res, next) => {
    try {
      const result = await service.login(req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/auth/me', authenticate, async (req, res, next) => {
    try {
      const user = await service.getUserById(req.user.id);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  });

  router.patch(
    '/auth/me',
    authenticate,
    validate(updateProfileSchema),
    async (req, res, next) => {
      try {
        const user = await service.updateProfile(req.user.id, req.body);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/admin/users',
    authenticate,
    requireRole('admin'),
    async (_req, res, next) => {
      try {
        const users = await service.listUsers();
        res.status(200).json({ users });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

export default createAuthRouter();
