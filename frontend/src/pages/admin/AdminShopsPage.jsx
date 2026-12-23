import { useEffect, useState } from 'react';
import { Check, ExternalLink, LogOut, Store, X } from 'lucide-react';
import { api } from '../../api/client.js';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { getShopMapsUrl } from '../../utils/format.js';

export default function AdminShopsPage() {
  const { logout } = useAuth();
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await api.get('/api/admin/shops');
      setShops(data.shops || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function updateStatus(id, status) {
    setError('');
    setSuccess('');
    try {
      await api.patch(`/api/admin/shops/${id}/status`, { status });
      setSuccess(`Shop marked ${status}.`);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">Shop Approvals</h1>
          <p className="text-xs text-stone-500">Check FSSAI before approving</p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold text-red-600"
        >
          <LogOut className="h-4 w-4" />
          Log out
        </button>
      </div>

      <ErrorBanner message={error} onRetry={load} />
      <SuccessBanner message={success} />

      {loading ? (
        <LoadingState message="Loading shops…" />
      ) : shops.length === 0 ? (
        <EmptyState
          icon={Store}
          title="No shops registered yet"
          subtitle="Shops submitted by vendors will appear here for approval."
        />
      ) : (
        <div className="space-y-3 pb-2">
          {shops.map((s) => (
            <div
              key={s.id}
              className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-stone-900">{s.name}</h3>
                  <p className="text-xs text-stone-500">{s.address}</p>
                  <p className="mt-1 text-xs font-semibold text-stone-700">
                    FSSAI: {s.fssai_number}
                  </p>
                  {getShopMapsUrl(s) && (
                    <a
                      href={getShopMapsUrl(s)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Verify location on Maps
                    </a>
                  )}
                </div>
                <StatusBadge status={s.status} />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={s.status === 'approved'}
                  onClick={() => updateStatus(s.id, 'approved')}
                  className="flex h-10 items-center justify-center gap-1 rounded-xl bg-brand-600 text-xs font-bold text-white disabled:opacity-40"
                >
                  <Check className="h-4 w-4" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={s.status === 'rejected'}
                  onClick={() => updateStatus(s.id, 'rejected')}
                  className="flex h-10 items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 disabled:opacity-40"
                >
                  <X className="h-4 w-4" />
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
