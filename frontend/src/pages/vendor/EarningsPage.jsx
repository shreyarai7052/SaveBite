import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBanner, LoadingState } from '../../components/StateBanner.jsx';
import { formatINR } from '../../utils/format.js';

export default function EarningsPage() {
  const [earnings, setEarnings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/api/vendor/earnings')
      .then((d) => setEarnings(d.earnings))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Calculating earnings…" />;

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <div>
        <h1 className="text-xl font-extrabold text-stone-900">Earnings</h1>
        <p className="text-xs text-stone-500">Your net payout after platform fee</p>
      </div>

      <ErrorBanner message={error} />

      {earnings && (
        <>
          <div className="rounded-3xl bg-brand-600 p-5 text-white shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-100">
              Net Earnings
            </p>
            <p className="mt-1 text-4xl font-black">
              {formatINR(earnings.net_earnings)}
            </p>
            <p className="mt-2 text-xs text-brand-100">
              Gross sales {formatINR(earnings.gross_sales)} − Platform fee{' '}
              {formatINR(earnings.commission)}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-center shadow-sm">
              <p className="text-2xl font-black text-stone-900">
                {earnings.collected_orders}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                Collected
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-center shadow-sm">
              <p className="text-2xl font-black text-blue-700">
                {earnings.paid_orders}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                Ready
              </p>
            </div>
            <div className="rounded-2xl border border-stone-200 bg-white p-3.5 text-center shadow-sm">
              <p className="text-2xl font-black text-purple-700">
                {earnings.refunded_orders}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-stone-500">
                Refunded
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
