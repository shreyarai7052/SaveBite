import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { ordersService as defaultService } from './orders.service.js';
import { createOrderSchema, verifyPickupSchema } from './orders.validation.js';

export function createOrdersRouter(service = defaultService) {
  const router = Router();

  // Customer: reserve a bag (10-min hold, atomic stock decrement)
  router.post(
    '/orders',
    authenticate,
    requireRole('customer'),
    validate(createOrderSchema),
    async (req, res, next) => {
      try {
        const order = await service.reserveOrder(req.user.id, req.body);
        res.status(201).json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  // Customer: my order history + pickup codes (only once paid)
  router.get(
    '/orders/me',
    authenticate,
    requireRole('customer'),
    async (req, res, next) => {
      try {
        const orders = await service.getMyOrders(req.user.id);
        res.status(200).json({ orders });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: today's orders for own shop(s)
  router.get(
    '/vendor/orders',
    authenticate,
    requireRole('vendor'),
    async (req, res, next) => {
      try {
        const orders = await service.getVendorOrders(req.user.id);
        res.status(200).json({ orders });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: verify 4-digit pickup code (once, own shop only)
  router.post(
    '/vendor/orders/verify-pickup',
    authenticate,
    requireRole('vendor'),
    validate(verifyPickupSchema),
    async (req, res, next) => {
      try {
        const order = await service.verifyPickupCode(req.user.id, req.body);
        res.status(200).json({ order });
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: cancel order (refunds customer if paid)
  router.post(
    '/vendor/orders/:id/cancel',
    authenticate,
    requireRole('vendor'),
    async (req, res, next) => {
      try {
        const result = await service.cancelOrderByVendor(
          req.user.id,
          req.params.id
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Vendor: earnings summary
  router.get(
    '/vendor/earnings',
    authenticate,
    requireRole('vendor'),
    async (req, res, next) => {
      try {
        const earnings = await service.getVendorEarnings(req.user.id);
        res.status(200).json({ earnings });
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin: list all orders
  router.get(
    '/admin/orders',
    authenticate,
    requireRole('admin'),
    async (_req, res, next) => {
      try {
        const orders = await service.listAllOrders();
        res.status(200).json({ orders });
      } catch (err) {
        next(err);
      }
    }
  );

  // Owner / Vendor / Admin: single order detail
  router.get('/orders/:id', authenticate, async (req, res, next) => {
    try {
      const order = await service.getOrderById(req.params.id, req.user);
      res.status(200).json({ order });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

export default createOrdersRouter();
