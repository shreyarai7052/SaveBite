import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { paymentsService as defaultService } from './payments.service.js';
import {
  createPaymentSchema,
  refundSchema,
  verifyPaymentSchema,
} from './payments.validation.js';

export function createPaymentsRouter(service = defaultService) {
  const router = Router();

  // Customer: create payment order (Razorpay test mode or mock adapter)
  router.post(
    '/payments/create',
    authenticate,
    requireRole('customer'),
    validate(createPaymentSchema),
    async (req, res, next) => {
      try {
        const result = await service.createPaymentIntent(
          req.user.id,
          req.body.order_id
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Customer: verify payment signature on server
  router.post(
    '/payments/verify',
    authenticate,
    requireRole('customer'),
    validate(verifyPaymentSchema),
    async (req, res, next) => {
      try {
        const result = await service.verifyAndCapturePayment(
          req.user.id,
          req.body
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Dev-only: confirm a mock payment through server-side signature verification
  router.post(
    '/payments/mock-confirm',
    authenticate,
    requireRole('customer'),
    validate(createPaymentSchema),
    async (req, res, next) => {
      try {
        const result = await service.mockConfirmPayment(
          req.user.id,
          req.body.order_id
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin: issue refund for a paid order
  router.post(
    '/admin/payments/:orderId/refund',
    authenticate,
    requireRole('admin'),
    validate(refundSchema),
    async (req, res, next) => {
      try {
        const result = await service.issueRefundForOrder(
          req.params.orderId,
          req.body?.reason || 'Refunded by admin'
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  // Admin: commission report
  router.get(
    '/admin/payments/commission-report',
    authenticate,
    requireRole('admin'),
    async (_req, res, next) => {
      try {
        const report = await service.getCommissionReport();
        res.status(200).json(report);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

export default createPaymentsRouter();
