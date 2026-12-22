import { z } from 'zod';

const isoDate = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Enter a valid date and time.');

export const createBagSchema = z
  .object({
    shop_id: z.string().uuid('Select a valid shop.'),
    price: z.coerce.number().positive('Price must be greater than 0.').max(10000),
    original_value: z.coerce.number().positive('Original value must be greater than 0.').max(50000),
    quantity_left: z.coerce.number().int().min(1, 'Add at least 1 bag.').max(500),
    pickup_start: isoDate,
    pickup_end: isoDate,
    allergen_note: z.string().trim().max(300).default(''),
    safe_by: isoDate,
  })
  .refine((d) => d.original_value >= d.price, {
    message: 'Original value must be at least the selling price.',
    path: ['original_value'],
  })
  .refine((d) => new Date(d.pickup_end) > new Date(d.pickup_start), {
    message: 'Pickup end time must be after pickup start time.',
    path: ['pickup_end'],
  })
  .refine((d) => new Date(d.safe_by) >= new Date(d.pickup_start), {
    message: 'Safe-by time must be on or after pickup start time.',
    path: ['safe_by'],
  });

export const updateBagSchema = z
  .object({
    price: z.coerce.number().positive().max(10000).optional(),
    original_value: z.coerce.number().positive().max(50000).optional(),
    quantity_left: z.coerce.number().int().min(0).max(500).optional(),
    pickup_start: isoDate.optional(),
    pickup_end: isoDate.optional(),
    allergen_note: z.string().trim().max(300).optional(),
    safe_by: isoDate.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const repeatYesterdaySchema = z.object({
  shop_id: z.string().uuid('Select a valid shop.'),
  quantity_left: z.coerce.number().int().min(1).max(500).optional(),
});

export const nearbyBagsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(0.5).max(50).default(10),
});
