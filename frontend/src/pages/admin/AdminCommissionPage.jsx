import { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { ErrorBanner, LoadingState } from '../../components/StateBanner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { formatDateTime, formatINR } from '../../utils/format.js';

export default function AdminCommissionPage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/api/admin/payments/commission-report')
      .then((d) => setReport(d))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading commission report…" />;

  const s = report?.summary;

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <div>
        <h1 className="text-xl font-extrabold text-stone-900">Commission Report</h1>
        <p className="text-xs text-stone-500">
          Platform fee rate: {s ? `${Math.round(s.commission_rate * 100)}%` : '—'}
        </p>
      </div>

      <ErrorBanner message={error} />

      {s && (
        <>
          <div className="rounded-3xl bg-stone-900 p-5 text-white shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-400">
              Total Commission
            </p>
            <p className="mt-1 text-4xl font-black text-brand-200">
              {formatINR(s.total_commission)}
            </p>
            <p className="mt-2 text-xs text-stone-300">
              Gross {formatINR(s.gross_revenue)} • Vendor payout{' '}
              {formatINR(s.vendor_payout)} • Refunded {formatINR(s.total_refunded)}
            </p>
          </div>

          <div className="space-y-2 pb-2">
            <h2 className="text-sm font-bold text-stone-800">
              Payments ({report.payments.length})
            </h2>
            {report.payments.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-4 text-center text-sm text-stone-500">
                No payments recorded yet.
              </p>
            ) : (
              report.payments.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm"
                >
                  <div>
                    <p className="text-sm font-bold text-stone-900">
                      {formatINR(p.amount)}{' '}
                      <span className="text-xs font-medium text-brand-700">
                        (fee {formatINR(p.commission)})
                      </span>
                    </p>
                    <p className="text-[11px] text-stone-400">
                      {formatDateTime(p.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
