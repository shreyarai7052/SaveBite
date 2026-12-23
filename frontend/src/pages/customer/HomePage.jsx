import { useCallback, useEffect, useState } from 'react';
import { BookOpen, List, LocateFixed, Map as MapIcon, ShoppingBag } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../api/client.js';
import BagCard from '../../components/BagCard.jsx';
import ShopMap from '../../components/ShopMap.jsx';
import { EmptyState, ErrorBanner, LoadingState } from '../../components/StateBanner.jsx';

// Default center: Indiranagar, Bengaluru (matches seeded sample shop)
const DEFAULT_CENTER = { lat: 12.9716, lng: 77.6412 };

export default function HomePage() {
  const navigate = useNavigate();
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [view, setView] = useState('list');
  const [bags, setBags] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  const loadBags = useCallback(async (coords) => {
    setLoading(true);
    setError('');
    try {
      const data = await api.get(
        `/api/bags/nearby?lat=${coords.lat}&lng=${coords.lng}&radiusKm=5`
      );
      setBags(data.bags || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBags(center);
  }, [center, loadBags]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError('Location is not supported on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      () => {
        setError('Could not get your location. Showing Bengaluru sample area.');
        setLocating(false);
      },
      { timeout: 6000 }
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-3 px-4 py-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-stone-900">Nearby Bags</h1>
          <p className="text-xs text-stone-500">Approved shops within 5 km of you</p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            to="/guide"
            className="flex h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-brand-200 bg-brand-50 px-2.5 text-xs font-bold text-brand-700"
          >
            <BookOpen className="h-4 w-4 shrink-0" />
            Guide
          </Link>
          <button
            type="button"
            onClick={useMyLocation}
            disabled={locating}
            className="flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-700 shadow-sm hover:border-brand-500"
          >
            <LocateFixed className="h-4 w-4 shrink-0 text-brand-600" />
            {locating ? 'Finding…' : 'Near me'}
          </button>
        </div>
      </div>

      {/* List / Map toggle */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-stone-200/80 p-1">
        <button
          type="button"
          onClick={() => setView('list')}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${
            view === 'list' ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600'
          }`}
        >
          <List className="h-4 w-4" />
          List
        </button>
        <button
          type="button"
          onClick={() => setView('map')}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-xl text-sm font-bold transition ${
            view === 'map' ? 'bg-white text-brand-700 shadow-sm' : 'text-stone-600'
          }`}
        >
          <MapIcon className="h-4 w-4" />
          Map
        </button>
      </div>

      <ErrorBanner message={error} onRetry={() => loadBags(center)} />

      {loading ? (
        <LoadingState message="Finding bags near you…" />
      ) : view === 'map' ? (
        <div className="space-y-3 pb-2">
          <ShopMap
            center={center}
            bags={bags}
            onSelectBag={(bag) => navigate(`/bags/${bag.id}`)}
          />
          {bags.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No Surprise Bags within 5 km"
              subtitle="Check back later today when nearby shops post fresh surplus bags."
            />
          ) : (
            <div className="space-y-2.5">
              {bags.map((bag) => (
                <BagCard key={bag.id} bag={bag} />
              ))}
            </div>
          )}
        </div>
      ) : bags.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title="No Surprise Bags right now"
          subtitle="Check back later today when nearby shops post fresh surplus bags."
        />
      ) : (
        <div className="space-y-3 pb-2">
          {bags.map((bag) => (
            <BagCard key={bag.id} bag={bag} />
          ))}
        </div>
      )}
    </div>
  );
}
