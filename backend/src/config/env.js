import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from project root if present
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://postgres:postgres@localhost:5432/surplus_food',
  jwtSecret:
    process.env.JWT_SECRET ||
    (process.env.NODE_ENV === 'production'
      ? (() => {
          throw new Error('JWT_SECRET must be set in production');
        })()
      : 'dev-only-insecure-secret-change-in-env-32chars'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  commissionRate: Number(process.env.COMMISSION_RATE || 0.1),
  reservationExpiryMinutes: Number(
    process.env.RESERVATION_EXPIRY_MINUTES || 10
  ),
  paymentProvider: process.env.PAYMENT_PROVIDER || 'mock',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  // Notifications ("in_app" stores in PostgreSQL + logs to console)
  notificationProvider: process.env.NOTIFICATION_PROVIDER || 'in_app',
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID || 'savebite-2436f',
};
