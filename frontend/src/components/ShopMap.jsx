import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { formatINR } from '../utils/format.js';

export default function ShopMap({ center, bags, onSelectBag }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = markersRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    map.setView([center.lat, center.lng], map.getZoom());

    // User location marker
    L.circleMarker([center.lat, center.lng], {
      radius: 7,
      fillColor: '#2563eb',
      color: '#ffffff',
      weight: 2,
      fillOpacity: 1,
    })
      .bindPopup('You are here')
      .addTo(layer);

    for (const bag of bags) {
      if (bag.shop?.latitude == null || bag.shop?.longitude == null) continue;
      const marker = L.circleMarker([bag.shop.latitude, bag.shop.longitude], {
        radius: 10,
        fillColor: '#16a34a',
        color: '#ffffff',
        weight: 2.5,
        fillOpacity: 0.95,
      }).addTo(layer);

      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '150px';

      const title = document.createElement('strong');
      title.textContent = bag.shop.name || 'Shop';
      popupEl.appendChild(title);
      popupEl.appendChild(document.createElement('br'));

      const meta = document.createElement('span');
      meta.textContent = `${formatINR(bag.price)} • ${bag.quantity_left} left`;
      popupEl.appendChild(meta);

      if (onSelectBag) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = 'View bag';
        btn.style.cssText =
          'display:block;margin-top:8px;width:100%;padding:6px 10px;border-radius:8px;background:#16a34a;color:#fff;font-weight:700;font-size:12px;border:none;cursor:pointer;';
        btn.addEventListener('click', () => onSelectBag(bag));
        popupEl.appendChild(btn);
      }

      marker.bindPopup(popupEl);
    }
  }, [center.lat, center.lng, bags, onSelectBag]);

  return (
    <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div ref={containerRef} className="h-[340px] w-full" />
    </div>
  );
}
