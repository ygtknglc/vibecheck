import { useEffect, useRef, useState } from 'react';
import type { Map as LeafletMap, CircleMarker } from 'leaflet';
import 'leaflet/dist/leaflet.css';

type Point = { name: string; lat: number; lon: number };

/** Venues on a map inside the app. The selected one is highlighted and centred. */
export function PlacesMap({ places, selected, onSelect }: { places: Point[]; selected: number; onSelect: (index: number) => void }) {
  const host = useRef<HTMLDivElement>(null), map = useRef<LeafletMap | null>(null), markers = useRef<CircleMarker[]>([]);
  const pick = useRef(onSelect);
  pick.current = onSelect;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let dead = false;
    void import('leaflet').then(L => {
      if (dead || !host.current) return;
      const m = L.map(host.current, { scrollWheelZoom: false });
      map.current = m;
      m.fitBounds(L.latLngBounds(places.map(p => [p.lat, p.lon])), { padding: [28, 28], maxZoom: 15 });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
      markers.current = places.map((p, i) => L.circleMarker([p.lat, p.lon]).on('click', () => pick.current(i)).addTo(m));
      setReady(true);
    }).catch(() => { if (!dead) setFailed(true); });
    return () => { dead = true; map.current?.remove(); map.current = null; markers.current = []; };
  }, [places]);
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    markers.current.forEach((marker, i) => {
      const on = i === selected;
      marker.setRadius(on ? 11 : 7).setStyle({ color: '#231f30', weight: on ? 3 : 2, fillColor: on ? '#e8fa79' : '#a9b6f6', fillOpacity: 1 });
      if (on) marker.bringToFront();
    });
    if (first.current) { first.current = false; return; }
    const place = places[selected];
    if (place) map.current?.setView([place.lat, place.lon], 16);
  }, [selected, ready, places]);
  return <>
    <div ref={host} data-testid="decision-map" role="region" aria-label="Mekân haritası" className="decision-map" />
    {failed && <p role="status" className="text-xs text-amber-200">Harita açılamadı.</p>}
  </>;
}
