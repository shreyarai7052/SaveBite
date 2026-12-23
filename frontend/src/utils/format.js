export function formatINR(amount) {
  const n = Number(amount || 0);
  return `₹${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}`;
}

export function formatTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatWindow(startIso, endIso) {
  return `${formatTime(startIso)} – ${formatTime(endIso)}`;
}

export function discountPercent(price, original) {
  const p = Number(price || 0);
  const o = Number(original || 0);
  if (!o || o <= p) return 0;
  return Math.round(((o - p) / o) * 100);
}

export function toLocalDateTimeInput(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Extract latitude & longitude from common Google Maps URLs
 * (e.g. /@12.9716,77.6412, ?q=12.9716,77.6412, ?ll=..., !3d...!4d...)
 */
export function extractCoordsFromMapsUrl(url) {
  if (!url) return null;
  const str = String(url).trim();
  const patterns = [
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|ll|query|destination)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
  ];
  for (const re of patterns) {
    const m = str.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
}

/**
 * Build a Google Maps link for a shop using its saved location_url,
 * falling back to its latitude/longitude coordinates.
 */
export function getShopMapsUrl(shop) {
  if (!shop) return null;
  const raw = String(shop.location_url || '').trim();
  if (raw && /^https?:\/\//i.test(raw)) return raw;
  if (shop.latitude != null && shop.longitude != null) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${shop.latitude},${shop.longitude}`
    )}`;
  }
  return null;
}
