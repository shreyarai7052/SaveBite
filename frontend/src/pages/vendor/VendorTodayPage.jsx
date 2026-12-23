import { useEffect, useState } from 'react';
import { ExternalLink, LocateFixed, LogOut, Minus, Plus, Repeat, Store, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import {
  ErrorBanner,
  LoadingState,
  SuccessBanner,
} from '../../components/StateBanner.jsx';
import StatusBadge from '../../components/StatusBadge.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  extractCoordsFromMapsUrl,
  formatINR,
  formatWindow,
  getShopMapsUrl,
} from '../../utils/format.js';

export default function VendorTodayPage() {
  const { logout } = useAuth();
  const [shops, setShops] = useState([]);
  const [bags, setBags] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [shopForm, setShopForm] = useState({
    name: '',
    address: '',
    location_url: '',
    latitude: '12.9716',
    longitude: '77.6412',
    fssai_number: '',
  });
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);

  function handleLocationUrlChange(value) {
    const parsed = extractCoordsFromMapsUrl(value);
    setShopForm((prev) => ({
      ...prev,
      location_url: value,
      ...(parsed
        ? {
            latitude: String(parsed.lat),
            longitude: String(parsed.lng),
          }
        : {}),
    }));
  }

  function fillCurrentLocation() {
    if (!navigator.geolocation) {
      setError('Location is not supported on this device.');
      return;
    }
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setShopForm((prev) => ({
          ...prev,
          latitude: String(lat),
          longitude: String(lng),
          location_url:
            prev.location_url ||
            `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`,
        }));
        setLocating(false);
      },
      () => {
        setError('Could not read GPS location. Paste a Google Maps link or enter lat/lng.');
        setLocating(false);
      },
      { timeout: 6000 }
    );
  }

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [sRes, bRes, oRes] = await Promise.all([
        api.get('/api/shops/me'),
        api.get('/api/vendor/bags'),
        api.get('/api/vendor/orders'),
      ]);
      setShops(sRes.shops || []);
      setBags(bRes.bags || []);
      setOrders(oRes.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function registerShop(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/shops', {
        ...shopForm,
        latitude: Number(shopForm.latitude),
        longitude: Number(shopForm.longitude),
      });
      setSuccess('Shop submitted! Waiting for admin approval.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function repeatYesterday(shopId) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post('/api/vendor/bags/repeat-yesterday', { shop_id: shopId });
      setSuccess("Repeated yesterday's Surprise Bag for today!");
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder(orderId) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.post(`/api/vendor/orders/${orderId}/cancel`);
      setSuccess('Order cancelled and customer refunded.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function adjustBagQuantity(bag, delta) {
    const nextQty = Math.max(0, Number(bag.quantity_left || 0) + delta);
    setBusy(true);
    setError('');
    try {
      await api.patch(`/api/vendor/bags/${bag.id}`, { quantity_left: nextQty });
      setBags((prev) =>
        prev.map((item) =>
          item.id === bag.id ? { ...item, quantity_left: nextQty } : item
        )
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteBag(bagId) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await api.delete(`/api/vendor/bags/${bagId}`);
      setBags((prev) => prev.filter((item) => item.id !== bagId));
      setSuccess('Bag removed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingState message="Loading your shop…" />;

  const primaryShop = shops[0] || null;

  return (
    <div className="flex flex-1 flex-col gap-4 px-4 py-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">Today</h1>
          <p className="text-xs text-stone-500">
            {primaryShop ? primaryShop.name : 'Register your shop to start'}
          </p>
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

      {!primaryShop ? (
        <form
          onSubmit={registerShop}
          className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Store className="h-5 w-5 text-brand-600" />
            Register your shop
          </div>
          <input
            type="text"
            required
            placeholder="Shop name (e.g. Meera Bakery)"
            value={shopForm.name}
            onChange={(e) => setShopForm((p) => ({ ...p, name: e.target.value }))}
            className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
          />
          <input
            type="text"
            required
            placeholder="Full address"
            value={shopForm.address}
            onChange={(e) => setShopForm((p) => ({ ...p, address: e.target.value }))}
            className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
          />
          <div>
            <label className="mb-1 block text-xs font-semibold text-stone-700">
              Google Maps Shop Location Link
            </label>
            <input
              type="url"
              placeholder="https://maps.google.com/..."
              value={shopForm.location_url}
              onChange={(e) => handleLocationUrlChange(e.target.value)}
              className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
            <p className="mt-1 text-[11px] text-stone-500">
              Customers will tap this link to reach your shop. Latitude/longitude auto-fills when present.
            </p>
          </div>
          <button
            type="button"
            onClick={fillCurrentLocation}
            disabled={locating}
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 text-xs font-bold text-brand-700"
          >
            <LocateFixed className="h-4 w-4" />
            {locating ? 'Getting shop GPS…' : 'Use my current shop location'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              required
              placeholder="Latitude"
              value={shopForm.latitude}
              onChange={(e) =>
                setShopForm((p) => ({ ...p, latitude: e.target.value }))
              }
              className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
            <input
              type="number"
              step="any"
              required
              placeholder="Longitude"
              value={shopForm.longitude}
              onChange={(e) =>
                setShopForm((p) => ({ ...p, longitude: e.target.value }))
              }
              className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
            />
          </div>
          <input
            type="text"
            required
            maxLength={14}
            placeholder="14-digit FSSAI number"
            value={shopForm.fssai_number}
            onChange={(e) =>
              setShopForm((p) => ({ ...p, fssai_number: e.target.value }))
            }
            className="h-12 w-full rounded-xl border border-stone-300 px-3 text-sm"
          />
          <button
            type="submit"
            disabled={busy}
            className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-bold text-white"
          >
            {busy ? 'Submitting…' : 'Submit for approval'}
          </button>
        </form>
      ) : (
        <>
          <div className="flex items-center justify-between rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
            <div className="min-w-0 flex-1 pr-2">
              <p className="text-sm font-bold text-stone-900">{primaryShop.name}</p>
              <p className="text-xs text-stone-500">FSSAI: {primaryShop.fssai_number}</p>
              {getShopMapsUrl(primaryShop) && (
                <a
                  href={getShopMapsUrl(primaryShop)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  View shop on Maps
                </a>
              )}
            </div>
            <StatusBadge status={primaryShop.status} />
          </div>

          {primaryShop.status === 'approved' && (
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/vendor/add"
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-brand-600 text-sm font-bold text-white shadow-sm"
              >
                <Plus className="h-4 w-4" />
                Add a bag
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={() => repeatYesterday(primaryShop.id)}
                className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-brand-600 bg-brand-50 text-sm font-bold text-brand-700"
              >
                <Repeat className="h-4 w-4" />
                Repeat last
              </button>
            </div>
          )}

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-stone-800">
              Your Surprise Bags ({bags.length})
            </h2>
            {bags.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-4 text-center text-sm text-stone-500">
                No bags listed yet.
              </p>
            ) : (
              bags.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-stone-900">
                      {formatINR(b.price)}{' '}
                      <span className="text-xs font-normal text-stone-400 line-through">
                        {formatINR(b.original_value)}
                      </span>
                    </p>
                    <p className="text-xs text-stone-500">
                      Pickup {formatWindow(b.pickup_start, b.pickup_end)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy || Number(b.quantity_left) <= 0}
                      onClick={() => adjustBagQuantity(b, -1)}
                      aria-label="Decrease quantity"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[44px] text-center text-xs font-bold text-brand-700">
                      {b.quantity_left} left
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => adjustBagQuantity(b, 1)}
                      aria-label="Increase quantity"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => deleteBag(b.id)}
                      aria-label="Delete bag"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="space-y-2 pb-2">
            <h2 className="text-sm font-bold text-stone-800">
              Orders ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-4 text-center text-sm text-stone-500">
                No customer orders yet.
              </p>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-stone-900">
                      {o.quantity} bag{o.quantity > 1 ? 's' : ''} •{' '}
                      {formatINR(o.amount)}
                    </span>
                    <StatusBadge status={o.status} />
                  </div>
                  {o.status === 'paid' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => cancelOrder(o.id)}
                      className="mt-2.5 text-xs font-bold text-red-600 underline"
                    >
                      Cancel &amp; refund customer
                    </button>
                  )}
                </div>
              ))
            )}
          </section>
        </>
      )}
    </div>
  );
}
