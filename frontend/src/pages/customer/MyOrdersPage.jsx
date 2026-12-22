import { useEffect, useState } from 'react';
import { CreditCard, MapPin, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDateTime, formatINR, formatWindow } from '../../utils/format.js';

export default function MyOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [payingId, setPayingId] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/api/orders/me');
      setOrders(data.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function payNow(orderId) {
    setPayingId(orderId);
    setError('');
    setSuccess('');
    try {
      const res = await api.post('/api/payments/mock-confirm', {
        order_id: orderId,
      });
      setSuccess(`Paid! Your 4-digit pickup code is ${res.order.pickup_code}.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setPayingId(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 py-4">
      <div>
        <h1 className="text-xl font-extrabold text-stone-900">My Orders</h1>
        <p className="text-xs text-stone-500">
          Show your 4-digit code at the shop counter
        </p>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      <SuccessBanner message={success} />

      {loading ? (
        <LoadingState message="Loading your orders…" />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No orders yet"
          subtitle="Reserve a Surprise Bag near you to save money and food."
          action={
            <Link
              to="/"
              className="inline-flex h-11 items-center rounded-xl bg-brand-600 px-5 text-sm font-bold text-white"
            >
              Find bags
            </Link>
          }
        />
      ) : (
        <div className="space-y-3 pb-2">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-stone-900">
                    {order.shop?.name || 'Surprise Bag'}
                  </h3>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {order.shop?.address || 'Pickup location'}
                  </p>
                </div>
                <StatusBadge status={order.status} />
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-stone-600">
                <span>
                  {order.quantity} bag{order.quantity > 1 ? 's' : ''} •{' '}
                  <strong>{formatINR(order.amount)}</strong>
                </span>
                {order.bag && (
                  <span>
                    Pickup {formatWindow(order.bag.pickup_start, order.bag.pickup_end)}
                  </span>
                )}
              </div>

              {order.status === 'paid' && order.pickup_code && (
                <div className="mt-3 rounded-xl bg-brand-50 p-3 text-center">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
                    Pickup Code
                  </p>
                  <p className="mt-1 font-mono text-3xl font-black tracking-[0.25em] text-stone-900">
                    {order.pickup_code}
                  </p>
                </div>
              )}

              {order.status === 'reserved' && (
                <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
                  <p className="text-xs text-amber-800">
                    Hold expires: {formatDateTime(order.expires_at)}
                  </p>
                  <button
                    type="button"
                    onClick={() => payNow(order.id)}
                    disabled={payingId === order.id}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-bold text-white"
                  >
                    <CreditCard className="h-4 w-4" />
                    {payingId === order.id
                      ? 'Confirming…'
                      : `Pay ${formatINR(order.amount)} now`}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
