import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { requestJSON } from '../../lib/http';
import { MapPicker, type MapPoint } from '../MapPicker';
import { PlacesMap } from './PlacesMap';
import { SharePlan } from './SharePlan';
import type { Idea } from '../../lib/linkPlan';

type Venue = { name: string; address: string; lat: number; lon: number };

/** The final round: the liked cards side by side, one tap decides. */
export function Shortlist({ ideas, onDecide, onRemove }: { ideas: Idea[]; onDecide: (idea: Idea) => void; onRemove: (idea: Idea) => void }) {
  return <div className="space-y-3">
    <div><h3 className="font-extrabold text-2xl">Son karar hangisi?</h3><p className="text-sm opacity-60">Beğendiklerinden birine dokun.</p></div>
    <div className="grid grid-cols-2 gap-3">
      {ideas.map(idea => <div key={idea.ideaId || idea.title} className="space-y-1">
        <motion.button type="button" aria-label={`${idea.title} seç`} whileTap={{ scale: 0.95 }} onClick={() => onDecide(idea)} className="relative block w-full h-52 overflow-hidden organic-card text-left bg-navy-800">
          {idea.photo && <img src={idea.photo} alt="" className="absolute inset-0 w-full h-full object-cover" />}
          <span className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.9), transparent 65%)' }} />
          <span className="absolute bottom-0 inset-x-0 p-3 text-white"><span className="block font-extrabold leading-tight">{idea.title}</span><span className="block text-xs opacity-80 mt-1">{idea.duration} · {idea.budget}</span></span>
        </motion.button>
        <button type="button" className="block mx-auto text-xs opacity-50 py-1" onClick={() => onRemove(idea)}>Çıkar</button>
      </div>)}
    </div>
  </div>;
}

/** The decided activity, with places where it can be done. */
export function Decided({ idea, city, onHome }: { idea: Idea; city: string; onHome: () => void }) {
  const [sharing, setSharing] = useState(false);
  // undefined: still asking. null: the map could not be asked.
  const [places, setPlaces] = useState<Venue[] | null | undefined>(idea.ideaId ? undefined : null);
  const [note, setNote] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(0);
  const [point, setPoint] = useState<MapPoint | null>(null);
  useEffect(() => {
    if (!idea.ideaId) return;
    let mounted = true;
    setPlaces(undefined);
    const query = new URLSearchParams({ ideaId: idea.ideaId, area: idea.area, ...(city ? { city } : {}) });
    requestJSON<{ places: Venue[] | null; note?: string }>(`/api/ai/idea-places?${query}`, {}, 30000)
      .then(result => { if (mounted) { setPlaces(result.places); setNote(result.note || ''); setSelected(0); } }).catch(() => { if (mounted) setPlaces(null); });
    return () => { mounted = false; };
  }, [idea.ideaId, idea.area, attempt]);
  return <div className="space-y-4">
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative h-56 overflow-hidden organic-card bg-navy-800">
      {idea.photo && <img src={idea.photo} alt={idea.title} className="absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.92), transparent 75%)' }} />
      <div className="absolute bottom-0 inset-x-0 p-4 text-white"><p className="text-xs font-bold text-accent">KARAR VERİLDİ</p><h3 className="text-2xl font-extrabold">{idea.title}</h3><p className="text-sm opacity-80">{idea.duration} · {idea.budget}</p></div>
    </motion.div>
    <h4 className="font-bold text-lg">Nerede yapabilirsin?</h4>
    {places === undefined && <p role="status" className="text-sm opacity-70">Yerler aranıyor…</p>}
    {places === null && <><p className="text-sm opacity-70">Öneri servisine şu an ulaşılamadı.</p>{idea.ideaId && <button type="button" className="card-primary w-full" onClick={() => setAttempt(attempt + 1)}>Tekrar dene</button>}<MapPicker value={point} onChange={setPoint} /></>}
    {places && note && <p className="text-sm opacity-70">{note}</p>}
    {!!places?.length && <>
      <PlacesMap places={places} selected={selected} onSelect={setSelected} />
      <div className="space-y-2">
        {places.map((place, i) => <button type="button" key={`${place.name}-${place.lat}`} aria-pressed={i === selected} onClick={() => setSelected(i)} className="venue-row">
          <MapPin size={19} className="shrink-0" aria-hidden="true" /><span className="min-w-0"><span className="block font-bold">{place.name}</span><span className="block text-xs opacity-60">{place.address || idea.area}</span></span>
        </button>)}
      </div>
    </>}
    {places !== undefined && <button type="button" className="glow-button w-full" onClick={() => setSharing(true)}>Devam et</button>}
    {sharing && <SharePlan idea={idea} place={places?.[selected] || (point ? { name: point.name || idea.area, address: point.address || '', lat: point.lat, lon: point.lng } : undefined)} close={() => setSharing(false)} home={onHome} />}
  </div>;
}
