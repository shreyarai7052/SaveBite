import crypto from 'node:crypto';

/**
 * Deterministic mock payment adapter for local testing & automated tests.
 * Generates verifiable HMAC-SHA256 signatures using the same contract as Razorpay.
 */
export function createMockPaymentAdapter({ secret = 'mock-payment-secret' } = {}) {
  return {
    name: 'mock',
    async createOrder({ orderId, amountInr, receipt }) {
      const providerOrderId = `order_mock_${crypto
        .createHash('sha256')
        .update(`${orderId}:${Date.now()}:${crypto.randomUUID()}`)
        .digest('hex')
        .slice(0, 14)}`;
      return {
        providerOrderId,
        amountPaise: Math.round(Number(amountInr) * 100),
        currency: 'INR',
        receipt: receipt || orderId,
        keyId: 'mock_key_id',
        mode: 'mock',
      };
    },

    signForTest({ providerOrderId, paymentId }) {
      return crypto
        .createHmac('sha256', secret)
        .update(`${providerOrderId}|${paymentId}`)
        .digest('hex');
    },

    verifySignature({ providerOrderId, paymentId, signature }) {
      if (!providerOrderId || !paymentId || !signature) return false;
      const expected = crypto
        .createHmac('sha256', secret)
        .update(`${providerOrderId}|${paymentId}`)
        .digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(String(signature), 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },

    async refundPayment({ providerRef, amountInr }) {
      return {
        refundId: `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`,
        providerRef,
        amountPaise: Math.round(Number(amountInr) * 100),
        status: 'refunded',
      };
    },
  };
}
