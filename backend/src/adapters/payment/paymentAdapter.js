/**
 * Payment Adapter contract.
 * Swap between MockPaymentAdapter and RazorpayPaymentAdapter via PAYMENT_PROVIDER env var.
 */
export function assertPaymentAdapter(adapter) {
  const required = ['createOrder', 'verifySignature', 'refundPayment'];
  for (const fn of required) {
    if (!adapter || typeof adapter[fn] !== 'function') {
      throw new Error(`Payment adapter must implement ${fn}().`);
    }
  }
  return adapter;
}
