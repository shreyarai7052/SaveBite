import { useEffect, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { api } from '../../api/client.js';
import {
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';

export default function VerifyCodePage() {
  const [shop, setShop] = useState(null);
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    api
      .get('/api/shops/me')
      .then((d) => setShop(d.shops?.[0] || null))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleVerify(e) {
    e.preventDefault();
    if (!shop) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await api.post('/api/vendor/orders/verify-pickup', {
        shop_id: shop.id,
        pickup_code: code.trim(),
      });
      setSuccess(
        `Verified! Hand over ${data.order.quantity} bag${
          data.order.quantity > 1 ? 's' : ''
        }. Order marked collected.`
      );
      setCode('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState message="Loading…" />;

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <div>
        <h1 className="text-xl font-extrabold text-stone-900">Verify Code</h1>
        <p className="text-xs text-stone-500">
          Ask the customer for their 4-digit pickup code
        </p>
      </div>

      {!shop ? (
        <ErrorBanner message="Register your shop on the Today tab first." />
      ) : (
        <form
          onSubmit={handleVerify}
          className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 shadow-sm"
        >
          <ErrorBanner message={error} />
          <SuccessBanner message={success} />

          <div className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
              <KeyRound className="h-6 w-6" />
            </div>
            <label className="block text-sm font-bold text-stone-800">
              Enter 4-digit code for {shop.name}
            </label>
          </div>

          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="0000"
            className="h-16 w-full rounded-2xl border-2 border-stone-300 text-center font-mono text-4xl font-black tracking-[0.4em] focus:border-brand-600 focus:outline-none"
          />

          <button
            type="submit"
            disabled={busy || code.length !== 4}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-base font-bold text-white disabled:opacity-50"
          >
            {busy ? 'Checking…' : 'Mark as Collected'}
          </button>
        </form>
      )}
    </div>
  );
}
