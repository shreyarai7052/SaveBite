import app from './app.js';
import { env } from './config/env.js';
import { ordersService } from './modules/orders/orders.service.js';

const SWEEP_INTERVAL_MS = 60 * 1000;

async function runExpirySweep() {
  try {
    const { expiredCount } = await ordersService.expireStaleReservations();
    if (expiredCount > 0) {
      console.log(`[ExpirySweep] Released ${expiredCount} expired reservation(s).`);
    }
  } catch (err) {
    console.error('[ExpirySweep] Failed:', err.message);
  }
}

const server = app.listen(env.port, () => {
  console.log(`Surplus Food API listening on http://localhost:${env.port}`);
  console.log(`Payment provider: ${env.paymentProvider}`);
});

const timer = setInterval(runExpirySweep, SWEEP_INTERVAL_MS);
timer.unref();

process.on('SIGTERM', () => {
  clearInterval(timer);
  server.close();
});
