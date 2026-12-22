import { Clock, MapPin, ShoppingBag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { discountPercent, formatINR, formatWindow } from '../utils/format.js';

export default function BagCard({ bag }) {
  const discount = discountPercent(bag.price, bag.original_value);

  return (
    <Link
      to={`/bags/${bag.id}`}
      className="block rounded-2xl border border-stone-200 bg-white p-4 shadow-sm transition active:scale-[0.99] hover:border-brand-500"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-brand-700">
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
            <span>{bag.quantity_left} left</span>
            {discount > 0 && (
              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] text-brand-700">
                Save {discount}%
              </span>
            )}
          </div>
          <h3 className="mt-1 truncate text-base font-bold text-stone-900">
            {bag.shop?.name || 'Surprise Bag'}
          </h3>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-stone-500">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {bag.shop?.address || 'Nearby shop'}
              {bag.shop?.distance_km != null ? ` • ${bag.shop.distance_km} km` : ''}
            </span>
          </p>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-lg font-extrabold text-brand-700">
            {formatINR(bag.price)}
          </p>
          <p className="text-xs text-stone-400 line-through">
            {formatINR(bag.original_value)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 text-xs text-stone-600">
        <span className="flex items-center gap-1 font-medium">
          <Clock className="h-3.5 w-3.5 text-brand-600" />
          Pickup {formatWindow(bag.pickup_start, bag.pickup_end)}
        </span>
        {bag.allergen_note && (
          <span className="rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            {bag.allergen_note}
          </span>
        )}
      </div>
    </Link>
  );
}
