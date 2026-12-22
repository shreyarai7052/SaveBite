import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api } from '../../api/client.js';
import {
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDateTime, formatINR } from '../../utils/format.js';

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/api/admin/orders');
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

  async function refund(orderId) {
    setBusyId(orderId);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/admin/payments/${orderId}/refund`, {
        reason: 'Refunded by admin',
      });
      setSuccess('Refund issued and bag quantity restored.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 py-4">
      <div>
        <h1 className="text-xl font-extrabold text-stone-900">Orders &amp; Refunds</h1>
        <p className="text-xs text-stone-500">All reservations across shops</p>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      <SuccessBanner message={success} />

      {loading ? (
        <LoadingState message="Loading orders…" />
      ) : orders.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-center text-sm text-stone-500">
          No orders placed yet.
        </p>
      ) : (
        <div className="space-y-2.5 pb-2">
          {orders.map((o) => (
            <div
              key={o.id}
              className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-stone-900">
                    {o.shop?.name || 'Order'}
                  </p>
                  <p className="text-xs text-stone-500">
                    {o.quantity} bag{o.quantity > 1 ? 's' : ''} •{' '}
                    <strong>{formatINR(o.amount)}</strong> •{' '}
                    {formatDateTime(o.created_at)}
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </div>

              {o.status === 'paid' && (
                <button
                  type="button"
                  disabled={busyId === o.id}
                  onClick={() => refund(o.id)}
                  className="mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 text-xs font-bold text-purple-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {busyId === o.id ? 'Refunding…' : 'Issue refund'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
