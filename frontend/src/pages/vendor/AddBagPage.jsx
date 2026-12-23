import { useEffect, useState } from 'react';
import { PlusCircle, Repeat } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import {
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';
import { toLocalDateTimeInput } from '../../utils/format.js';

export default function AddBagPage() {
  const navigate = useNavigate();
  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const startDefault = new Date(Date.now() + 60 * 60 * 1000);
  const endDefault = new Date(Date.now() + 4 * 60 * 60 * 1000);
  const safeDefault = new Date(Date.now() + 6 * 60 * 60 * 1000);

  const [form, setForm] = useState({
    price: '129',
    original_value: '350',
    quantity_left: '5',
    pickup_start: toLocalDateTimeInput(startDefault),
    pickup_end: toLocalDateTimeInput(endDefault),
    safe_by: toLocalDateTimeInput(safeDefault),
    allergen_note: 'Contains gluten and dairy',
  });

  useEffect(() => {
    api
      .get('/api/shops/me')
      .then((d) => setShop(d.shops?.[0] || null))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!shop) return;
    setError('');
    setSuccess('');

    const price = Number(form.price);
    const original = Number(form.original_value);
    const start = new Date(form.pickup_start);
    const end = new Date(form.pickup_end);
    const safeBy = new Date(form.safe_by);

    if (original < price) {
      setError('Original value must be at least the bag price.');
      return;
    }
    if (end <= start) {
      setError('Pickup end time must be after pickup start time.');
      return;
    }
    if (safeBy < start) {
      setError('Safe-by time must be on or after pickup start time.');
      return;
    }

    setBusy(true);
    try {
      await api.post('/api/vendor/bags', {
        shop_id: shop.id,
        price,
        original_value: original,
        quantity_left: Number(form.quantity_left),
        pickup_start: start.toISOString(),
        pickup_end: end.toISOString(),
        safe_by: safeBy.toISOString(),
        allergen_note: form.allergen_note,
      });
      setSuccess('Surprise Bag is live!');
      setTimeout(() => navigate('/vendor'), 700);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function repeatYesterday() {
    if (!shop) return;
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/vendor/bags/repeat-yesterday', { shop_id: shop.id });
      setSuccess("Repeated yesterday's bag!");
      setTimeout(() => navigate('/vendor'), 700);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState message="Loading shop…" />;

  if (!shop || shop.status !== 'approved') {
    return (
      <div className="p-4">
        <ErrorBanner
          message={
            !shop
              ? 'Register your shop on the Today tab first.'
              : 'Your shop must be approved by an admin before adding bags.'
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">Add a Bag</h1>
          <p className="text-xs text-stone-500">Quick 1-screen listing</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={repeatYesterday}
          className="flex h-10 items-center gap-1.5 rounded-xl border border-brand-600 bg-brand-50 px-3 text-xs font-bold text-brand-700"
        >
          <Repeat className="h-4 w-4" />
          Repeat last
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-3.5 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
      >
        <ErrorBanner message={error} />
        <SuccessBanner message={success} />

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Bag price (₹)
            </label>
            <input
              type="number"
              required
              min={1}
              value={form.price}
              onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
              className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Original value (₹)
            </label>
            <input
              type="number"
              required
              min={1}
              value={form.original_value}
              onChange={(e) =>
                setForm((p) => ({ ...p, original_value: e.target.value }))
              }
              className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            How many bags?
          </label>
          <input
            type="number"
            required
            min={1}
            value={form.quantity_left}
            onChange={(e) =>
              setForm((p) => ({ ...p, quantity_left: e.target.value }))
            }
            className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Pickup start
            </label>
            <input
              type="datetime-local"
              required
              value={form.pickup_start}
              onChange={(e) =>
                setForm((p) => ({ ...p, pickup_start: e.target.value }))
              }
              className="h-11 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Pickup end
            </label>
            <input
              type="datetime-local"
              required
              value={form.pickup_end}
              onChange={(e) =>
                setForm((p) => ({ ...p, pickup_end: e.target.value }))
              }
              className="h-11 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Safe to eat by
            </label>
            <input
              type="datetime-local"
              required
              value={form.safe_by}
              onChange={(e) =>
                setForm((p) => ({ ...p, safe_by: e.target.value }))
              }
              className="h-11 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-stone-700">
            Allergen note
          </label>
          <input
            type="text"
            placeholder="e.g. Contains gluten, nuts, dairy"
            value={form.allergen_note}
            onChange={(e) =>
              setForm((p) => ({ ...p, allergen_note: e.target.value }))
            }
            className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-base font-bold text-white shadow-sm"
        >
          <PlusCircle className="h-5 w-5" />
          {busy ? 'Posting…' : 'Post Surprise Bag'}
        </button>
      </form>
    </div>
  );
}
