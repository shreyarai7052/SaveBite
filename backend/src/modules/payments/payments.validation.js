import { z } from 'zod';

export const createPaymentSchema = z.object({
  order_id: z.string().uuid('Select a valid order.'),
});

export const verifyPaymentSchema = z.object({
  order_id: z.string().uuid('Select a valid order.'),
  provider_order_id: z.string().trim().min(1, 'Payment order reference is required.'),
  payment_id: z.string().trim().min(1, 'Payment ID is required.'),
  signature: z.string().trim().min(1, 'Payment signature is required.'),
});

export const refundSchema = z.object({
  reason: z.string().trim().max(200).optional(),
});
