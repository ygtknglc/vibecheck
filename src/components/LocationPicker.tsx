import { useState } from 'react';
import { Check, MapPin, Search } from 'lucide-react';
import { popular, searchPlaces } from '../lib/locations';

/** Choose where suggestions are made for: tap a popular place or search for one. */
export function LocationPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [typing, setTyping] = useState(false);
  const matches = typing ? searchPlaces(value).filter(place => place !== value) : [];
  const choose = (place: string) => { setTyping(false); onChange(place); };
  return <div className="organic-card p-4 space-y-3">
    <p className="flex items-center gap-2 font-bold"><MapPin size={18} className="text-accent" aria-hidden="true" />Konumun</p>
    <label className="location-search"><Search size={17} aria-hidden="true" /><input aria-label="Konumun (semt veya şehir)" placeholder="Semt veya şehir ara" maxLength={80} autoComplete="off" value={value} onFocus={e => e.target.select()} onChange={e => { setTyping(true); onChange(e.target.value); }} /></label>
    {matches.length > 0
      ? <ul className="location-results">{matches.map(place => <li key={place}><button type="button" onClick={() => choose(place)}>{place}</button></li>)}</ul>
      : <div className="location-chips">{popular.map(place => <button type="button" key={place} aria-pressed={value === place} onClick={() => choose(place)}>{value === place && <Check size={13} aria-hidden="true" />}{place.split(',')[0]}</button>)}</div>}
    <p className="text-xs opacity-50">Öneriler ve mekânlar bu konuma göre gelir.</p>
  </div>;
}
