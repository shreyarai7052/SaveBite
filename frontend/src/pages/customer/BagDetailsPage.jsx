import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  CreditCard,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../../api/client.js';
import {
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  discountPercent,
  formatDateTime,
  formatINR,
  formatWindow,
  getShopMapsUrl,
} from '../../utils/format.js';

export default function BagDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [bag, setBag] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [reservedOrder, setReservedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [paidCode, setPaidCode] = useState(null);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/api/bags/${id}`)
      .then((data) => setBag(data.bag))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  async function handleReserve() {
    if (!user) {
      navigate('/login');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const data = await api.post('/api/orders', {
        bag_id: bag.id,
        quantity,
      });
      setReservedOrder(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePay() {
    setError('');
    setBusy(true);
    try {
      const data = await api.post('/api/payments/mock-confirm', {
        order_id: reservedOrder.id,
      });
      setPaidCode(data.order.pickup_code);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState message="Loading bag details…" />;

  if (!bag) {
    return (
      <div className="p-4">
        <ErrorBanner message={error || 'Bag not found.'} />
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to nearby bags
        </Link>
      </div>
    );
  }

  const total = Number(bag.price) * quantity;
  const discount = discountPercent(bag.price, bag.original_value);

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <Link
        to="/"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </Link>

      <div className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm">
        {discount > 0 && (
          <span className="inline-block rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">
            Save {discount}%
          </span>
        )}
        <h1 className="mt-2 text-2xl font-extrabold text-stone-900">
          {bag.shop?.name || 'Surprise Bag'}
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-500">
          <MapPin className="h-4 w-4 shrink-0 text-stone-400" />
          {bag.shop?.address}
        </p>

        {getShopMapsUrl(bag.shop) && (
          <a
            href={getShopMapsUrl(bag.shop)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-700 hover:bg-brand-100"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open shop in Google Maps
          </a>
        )}

        <div className="mt-4 flex items-baseline gap-2.5 border-t border-stone-100 pt-4">
          <span className="text-3xl font-extrabold text-brand-700">
            {formatINR(bag.price)}
          </span>
          <span className="text-base text-stone-400 line-through">
            {formatINR(bag.original_value)}
          </span>
          <span className="ml-auto rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-700">
            {bag.quantity_left} left
          </span>
        </div>

        <div className="mt-4 space-y-2.5 text-sm text-stone-700">
          <div className="flex items-center gap-2 rounded-xl bg-stone-50 p-3">
            <Clock className="h-4 w-4 shrink-0 text-brand-600" />
            <span>
              <strong>Pickup window:</strong>{' '}
              {formatWindow(bag.pickup_start, bag.pickup_end)}
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-stone-50 p-3">
            <ShieldCheck className="h-4 w-4 shrink-0 text-brand-600" />
            <span>
              <strong>Best before:</strong> {formatDateTime(bag.safe_by)}
            </span>
          </div>
          {bag.allergen_note && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Allergen info:</strong> {bag.allergen_note}
              </span>
            </div>
          )}
        </div>
      </div>

      <ErrorBanner message={error} />

      {paidCode ? (
        <div className="space-y-4 rounded-3xl border border-brand-200 bg-brand-50 p-5 text-center">
          <SuccessBanner message="Payment verified! Your bag is confirmed." />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-brand-700">
              Your 4-digit pickup code
            </p>
            <p className="mt-2 font-mono text-5xl font-black tracking-[0.25em] text-stone-900">
              {paidCode}
            </p>
            <p className="mt-2 text-xs text-stone-600">
              Show this code only at <strong>{bag.shop?.name}</strong> when collecting.
            </p>
          </div>
          <Link
            to="/orders"
            className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-base font-bold text-white"
          >
            Go to My Orders
          </Link>
        </div>
      ) : reservedOrder ? (
        <div className="space-y-3 rounded-3xl border border-amber-200 bg-amber-50 p-5">
          <p className="text-sm font-bold text-amber-900">
            Reserved for 10 minutes! Complete payment to get your pickup code.
          </p>
          <p className="text-xs text-amber-800">
            Total to pay: <strong>{formatINR(reservedOrder.amount)}</strong> •
            Hold expires at {formatDateTime(reservedOrder.expires_at)}
          </p>
          <button
            type="button"
            onClick={handlePay}
            disabled={busy}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-base font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
          >
            <CreditCard className="h-5 w-5" />
            {busy ? 'Confirming payment…' : `Pay ${formatINR(reservedOrder.amount)} (Test Mode)`}
          </button>
        </div>
      ) : (
        <div className="space-y-3 rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-stone-700">Quantity</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-stone-50"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-6 text-center text-lg font-extrabold">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() =>
                  setQuantity((q) => Math.min(bag.quantity_left, 10, q + 1))
                }
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-stone-300 bg-stone-50"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {user && user.role !== 'customer' ? (
            <p className="rounded-xl bg-stone-100 p-3 text-center text-xs font-semibold text-stone-600">
              Log in with a Customer account to reserve Surprise Bags.
            </p>
          ) : (
            <button
              type="button"
              onClick={handleReserve}
              disabled={busy || bag.quantity_left === 0}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-base font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
            >
              {bag.quantity_left === 0
                ? 'Sold out'
                : busy
                ? 'Reserving…'
                : `Reserve bag • ${formatINR(total)}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
