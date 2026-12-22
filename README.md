# Surplus Food — Surprise Bags (Modular Monolith)

A mobile-first marketplace where food shops in India sell unsold food as discounted **Surprise Bags** for self-pickup.

## Architecture

- **Backend:** Node.js + Express + PostgreSQL (`modular monolith`)
- **Modules (each owns its own table, routes, service, repository, validation, tests):**
  1. `auth` → `users`
  2. `shops` → `shops`
  3. `bags` → `bags`
  4. `orders` → `orders`
  5. `payments` → `payments`
  6. `notifications` → `notifications`
- **Adapters:**
  - Payment: `backend/src/adapters/payment/` (`mockPaymentAdapter.js` & `razorpayAdapter.js`)
  - Notification: `backend/src/adapters/notification/` (`inAppAdapter.js`)

## Setup Steps

1. Copy `.env.example` to `.env` and set your PostgreSQL `DATABASE_URL` and a strong `JWT_SECRET`.
2. Create the PostgreSQL database (if it doesn't exist):
   ```sql
   CREATE DATABASE surplus_food;
   ```
3. Install backend dependencies:
   ```powershell
   npm --prefix backend install
   ```
4. Run migrations and seed sample data:
   ```powershell
   npm run db:migrate
   npm run db:seed
   ```
5. Start the API server:
   ```powershell
   npm run dev:backend
   ```
   Health check: `http://localhost:4000/api/health`

## Running Tests

Run all modules at once:
```powershell
npm test
```

Or run one module at a time:
```powershell
npm --prefix backend run test:auth
npm --prefix backend run test:shops
npm --prefix backend run test:bags
npm --prefix backend run test:orders
npm --prefix backend run test:payments
npm --prefix backend run test:notifications
```

## Sample Accounts (after `npm run db:seed`)

| Role | Email | Password | Notes |
|---|---|---|---|
| Admin | `admin@surplusfood.in` | `Admin@1234` | Approves shops, issues refunds, sees commission |
| Vendor | `meera@bakery.in` | `Vendor@1234` | Owns approved shop with 2 active Surprise Bags |
| Vendor | `ravi@cafe.in` | `Vendor@1234` | Owns pending shop waiting for admin approval |
| Customer | `aarav@example.in` | `Customer@1234` | Browses, reserves, pays, views 4-digit pickup code |

## Before Going Live

- Check FSSAI registration/licence requirements for both participating shops and the platform.
- Switch `PAYMENT_PROVIDER=razorpay` with your Razorpay test-mode keys to verify live test checkout.
- Start with a few bakeries in one area before adding more features.
