import { z } from 'zod';

export const createShopSchema = z.object({
  name: z.string().trim().min(2, 'Shop name must be at least 2 characters.').max(120),
  address: z.string().trim().min(5, 'Enter a full shop address.').max(300),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  fssai_number: z
    .string()
    .trim()
    .regex(/^\d{14}$/, 'FSSAI number must be exactly 14 digits.'),
});

export const updateShopSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    address: z.string().trim().min(5).max(300).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    fssai_number: z
      .string()
      .trim()
      .regex(/^\d{14}$/, 'FSSAI number must be exactly 14 digits.')
      .optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update.',
  });

export const nearbyShopsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  radiusKm: z.coerce.number().min(0.5).max(50).default(10),
});

export const adminListShopsQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
});

export const updateShopStatusSchema = z.object({
  status: z.enum(['approved', 'rejected']),
});
