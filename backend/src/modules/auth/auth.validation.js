import { z } from 'zod';

const phoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100),
  phone: phoneSchema,
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters.')
    .max(128),
  role: z.enum(['customer', 'vendor']).default('customer'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').toLowerCase(),
  password: z.string().min(1, 'Password is required.'),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters.').max(100).optional(),
    phone: phoneSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.phone !== undefined, {
    message: 'Provide at least one field to update.',
  });
