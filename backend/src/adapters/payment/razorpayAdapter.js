import crypto from 'node:crypto';

/**
 * Razorpay Test Mode adapter using Razorpay REST API via Node built-in fetch.
 * Verifies signatures server-side with HMAC-SHA256 using timingSafeEqual.
 */
export function createRazorpayPaymentAdapter({ keyId, keySecret }) {
  if (!keyId || !keySecret) {
    throw new Error(
      'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set when PAYMENT_PROVIDER=razorpay.'
    );
  }

  const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

  return {
    name: 'razorpay',
    async createOrder({ amountInr, receipt }) {
      const amountPaise = Math.round(Number(amountInr) * 100);
      const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Razorpay order creation failed (${res.status}): ${text}`);
      }
      const data = await res.json();
      return {
        providerOrderId: data.id,
        amountPaise: data.amount,
        currency: data.currency,
        receipt: data.receipt,
        keyId,
        mode: 'razorpay',
      };
    },

    verifySignature({ providerOrderId, paymentId, signature }) {
      if (!providerOrderId || !paymentId || !signature) return false;
      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${providerOrderId}|${paymentId}`)
        .digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(String(signature), 'utf8');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    },

    async refundPayment({ providerRef, amountInr }) {
      const amountPaise = Math.round(Number(amountInr) * 100);
      const res = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(providerRef)}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ amount: amountPaise }),
        }
      );

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Razorpay refund failed (${res.status}): ${text}`);
      }
      const data = await res.json();
      return {
        refundId: data.id,
        providerRef,
        amountPaise: data.amount,
        status: data.status || 'refunded',
      };
    },
  };
}
