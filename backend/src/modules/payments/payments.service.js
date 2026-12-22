import { createMockPaymentAdapter } from '../../adapters/payment/mockPaymentAdapter.js';
import { assertPaymentAdapter } from '../../adapters/payment/paymentAdapter.js';
import { createRazorpayPaymentAdapter } from '../../adapters/payment/razorpayAdapter.js';
import { withTransaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import { bagsService as defaultBagsService } from '../bags/bags.service.js';
import { notificationsService as defaultNotificationsService } from '../notifications/notifications.service.js';
import { ordersService as defaultOrdersService } from '../orders/orders.service.js';
import * as defaultRepo from './payments.repository.js';

function createDefaultAdapter() {
  if (env.paymentProvider === 'razorpay') {
    return createRazorpayPaymentAdapter({
      keyId: env.razorpayKeyId,
      keySecret: env.razorpayKeySecret,
    });
  }
  return createMockPaymentAdapter({
    secret: env.razorpayKeySecret || env.jwtSecret,
  });
}

function normalizePayment(p) {
  if (!p) return null;
  return {
    ...p,
    amount: Number(p.amount),
    commission: Number(p.commission),
  };
}

export function createPaymentsService(
  repo = defaultRepo,
  {
    orders = defaultOrdersService,
    bags = defaultBagsService,
    notifications = defaultNotificationsService,
    adapter = createDefaultAdapter(),
    runInTransaction = withTransaction,
    commissionRate = env.commissionRate,
    clock = () => new Date(),
  } = {}
) {
  assertPaymentAdapter(adapter);

  async function createPaymentIntent(userId, orderId) {
    const { order, amount } = await orders.getOrderForPayment(orderId);

    if (order.user_id !== userId) {
      throw new AppError(403, 'You can only pay for your own order.');
    }
    if (order.status !== 'reserved') {
      throw new AppError(409, `Order cannot be paid (status: ${order.status}).`);
    }
    if (new Date(order.expires_at).getTime() <= clock().getTime()) {
      await orders.expireStaleReservations();
      throw new AppError(409, 'This reservation expired. Please reserve again.');
    }

    const commission = Math.round(amount * commissionRate * 100) / 100;
    const providerOrder = await adapter.createOrder({
      orderId,
      amountInr: amount,
      receipt: `rcpt_${orderId.slice(0, 12)}`,
    });

    const payment = await repo.upsertPayment({
      orderId,
      providerRef: providerOrder.providerOrderId,
      amount,
      commission,
      status: 'created',
    });

    if (!payment) {
      throw new AppError(409, 'Payment for this order is already completed.');
    }

    return {
      payment: normalizePayment(payment),
      checkout: providerOrder,
    };
  }

  async function verifyAndCapturePayment(
    userId,
    { order_id: orderId, provider_order_id: providerOrderId, payment_id: paymentId, signature }
  ) {
    const { order, shop } = await orders.getOrderForPayment(orderId);

    if (order.user_id !== userId) {
      throw new AppError(403, 'You can only verify payment for your own order.');
    }
    if (order.status !== 'reserved') {
      throw new AppError(409, `Order is not awaiting payment (status: ${order.status}).`);
    }

    const existingPayment = await repo.findByOrderId(orderId);
    if (!existingPayment) {
      throw new AppError(404, 'No payment session found for this order.');
    }
    if (existingPayment.provider_ref !== providerOrderId) {
      throw new AppError(400, 'Payment reference does not match this order.');
    }

    const valid = adapter.verifySignature({
      providerOrderId,
      paymentId,
      signature,
    });
    if (!valid) {
      await repo.markFailed(orderId);
      throw new AppError(400, 'Payment verification failed. Please try again.');
    }

    return runInTransaction(async (tx) => {
      const paidPayment = await repo.markPaid(orderId, paymentId, tx);
      if (!paidPayment) {
        throw new AppError(409, 'Payment was already processed.');
      }

      const paidOrder = await orders.markOrderPaid(orderId, tx);

      if (notifications) {
        await notifications.notifyUser(
          userId,
          `Payment confirmed! Your pickup code for ${shop.name} is ${paidOrder.pickup_code}.`,
          tx
        );
        await notifications.notifyUser(
          shop.owner_id,
          `New paid Surprise Bag order received (${paidOrder.quantity} bag${paidOrder.quantity > 1 ? 's' : ''}).`,
          tx
        );
      }

      return {
        payment: normalizePayment(paidPayment),
        order: paidOrder,
      };
    });
  }

  async function issueRefundForOrder(orderId, reason = 'Refund issued') {
    const { order, shop } = await orders.getOrderForPayment(orderId);
    if (order.status !== 'paid') {
      throw new AppError(409, 'Only paid orders can be refunded.');
    }

    const payment = await repo.findByOrderId(orderId);
    if (!payment || payment.status !== 'paid') {
      throw new AppError(409, 'No paid payment found to refund.');
    }

    const refund = await adapter.refundPayment({
      providerRef: payment.provider_ref,
      amountInr: Number(payment.amount),
      reason,
    });

    return runInTransaction(async (tx) => {
      const refundedPayment = await repo.markRefunded(orderId, tx);
      if (!refundedPayment) {
        throw new AppError(409, 'Payment was already refunded.');
      }
      const refundedOrder = await orders.markOrderRefunded(orderId, tx);
      await bags.releaseBagQuantity(order.bag_id, order.quantity, tx);

      if (notifications) {
        await notifications.notifyUser(
          order.user_id,
          `Your order from ${shop.name} has been refunded (₹${Number(payment.amount).toFixed(2)}).`,
          tx
        );
      }

      return {
        refund,
        payment: normalizePayment(refundedPayment),
        order: refundedOrder,
      };
    });
  }

  async function getCommissionReport() {
    const payments = (await repo.findAll()).map(normalizePayment);

    let grossRevenue = 0;
    let totalCommission = 0;
    let totalRefunded = 0;
    let paidCount = 0;
    let refundedCount = 0;

    for (const p of payments) {
      if (p.status === 'paid') {
        grossRevenue += p.amount;
        totalCommission += p.commission;
        paidCount += 1;
      } else if (p.status === 'refunded') {
        totalRefunded += p.amount;
        refundedCount += 1;
      }
    }

    grossRevenue = Math.round(grossRevenue * 100) / 100;
    totalCommission = Math.round(totalCommission * 100) / 100;
    totalRefunded = Math.round(totalRefunded * 100) / 100;
    const vendorPayout = Math.round((grossRevenue - totalCommission) * 100) / 100;

    return {
      summary: {
        paid_payments: paidCount,
        refunded_payments: refundedCount,
        gross_revenue: grossRevenue,
        total_commission: totalCommission,
        vendor_payout: vendorPayout,
        total_refunded: totalRefunded,
        commission_rate: commissionRate,
      },
      payments,
    };
  }

  async function mockConfirmPayment(userId, orderId) {
    if (env.paymentProvider !== 'mock' || env.nodeEnv === 'production') {
      throw new AppError(403, 'Mock payment confirmation is only available in development mock mode.');
    }
    if (typeof adapter.signForTest !== 'function') {
      throw new AppError(400, 'Current payment adapter does not support mock confirmation.');
    }

    const { payment, checkout } = await createPaymentIntent(userId, orderId);
    const paymentId = `pay_mock_${Date.now()}`;
    const signature = adapter.signForTest({
      providerOrderId: checkout.providerOrderId,
      paymentId,
    });
    return verifyAndCapturePayment(userId, {
      order_id: orderId,
      provider_order_id: checkout.providerOrderId,
      payment_id: paymentId,
      signature,
    });
  }

  return {
    createPaymentIntent,
    verifyAndCapturePayment,
    mockConfirmPayment,
    issueRefundForOrder,
    getCommissionReport,
  };
}

export const paymentsService = createPaymentsService();
export const {
  createPaymentIntent,
  verifyAndCapturePayment,
  mockConfirmPayment,
  issueRefundForOrder,
  getCommissionReport,
} = paymentsService;
