import { useState } from 'react';
import { Check, LocateFixed, MapPin, Search } from 'lucide-react';
import { requestJSON } from '../lib/http';
import { popular, searchPlaces } from '../lib/locations';

/** Choose where suggestions are made for: tap a popular place or search for one. */
export function LocationPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [typing, setTyping] = useState(false);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState('');
  const matches = typing ? searchPlaces(value).filter(place => place !== value) : [];
  const choose = (place: string) => { setTyping(false); onChange(place); };
  // The position goes to this app's own server only to be matched to a district; it is not stored.
  const locate = () => {
    setNotice('');
    if (!navigator.geolocation) { setNotice('Bu cihaz konum vermiyor. Semt veya şehri yazarak seçebilirsin.'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const { area } = await requestJSON<{ area: string | null }>(`/api/ai/nearest-area?lat=${coords.latitude.toFixed(3)}&lon=${coords.longitude.toFixed(3)}`);
        if (area) choose(area); else setNotice('Bu konuma yakın bir semt bulunamadı. Yazarak seçebilirsin.');
      } catch { setNotice('Konum şu an çözülemedi. Yazarak seçebilirsin.'); }
      setLocating(false);
    }, () => { setLocating(false); setNotice('Konum izni verilmedi. Semt veya şehri yazarak seçebilirsin.'); }, { timeout: 10000, maximumAge: 600000 });
  };
  return <div className="organic-card p-4 space-y-3">
    <p className="flex items-center gap-2 font-bold"><MapPin size={18} className="text-accent" aria-hidden="true" />Konumun</p>
    <label className="location-search"><Search size={17} aria-hidden="true" /><input aria-label="Konumun (semt veya şehir)" placeholder="Semt veya şehir ara" maxLength={80} autoComplete="off" value={value} onFocus={e => e.target.select()} onChange={e => { setTyping(true); onChange(e.target.value); }} /></label>
    {matches.length > 0
      ? <ul className="location-results">{matches.map(place => <li key={place}><button type="button" onClick={() => choose(place)}>{place}</button></li>)}</ul>
      : <div className="location-chips">{popular.map(place => <button type="button" key={place} aria-pressed={value === place} onClick={() => choose(place)}>{value === place && <Check size={13} aria-hidden="true" />}{place.split(',')[0]}</button>)}</div>}
    <button type="button" className="location-locate" disabled={locating} onClick={locate}><LocateFixed size={15} aria-hidden="true" />{locating ? 'Konum aranıyor…' : 'Konumumu kullan'}</button>
    {notice && <p role="status" className="text-xs text-amber-200">{notice}</p>}
    <p className="text-xs opacity-50">Öneriler ve mekânlar bu konuma göre gelir.</p>
  </div>;
}
