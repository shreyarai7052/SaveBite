import { z } from 'zod';

export const createOrderSchema = z.object({
  bag_id: z.string().uuid('Select a valid Surprise Bag.'),
  quantity: z.coerce.number().int().min(1, 'Select at least 1 bag.').max(10).default(1),
});

export const verifyPickupSchema = z.object({
  shop_id: z.string().uuid('Select a valid shop.'),
  pickup_code: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Enter the 4-digit pickup code.'),
});
