import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { motion } from 'motion/react';
import { requestJSON } from '../../lib/http';
import type { Idea } from '../../lib/linkPlan';

type Venue = { name: string; address: string; lat: number; lon: number };
const maps = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;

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
export function Decided({ idea, city, onBack }: { idea: Idea; city: string; onBack: () => void }) {
  // undefined: still asking. null: the map could not tell. []: needs no particular place.
  const [places, setPlaces] = useState<Venue[] | null | undefined>(idea.ideaId ? undefined : null);
  useEffect(() => {
    if (!idea.ideaId) return;
    let mounted = true;
    const query = new URLSearchParams({ ideaId: idea.ideaId, area: idea.area, ...(city ? { city } : {}) });
    requestJSON<{ places: Venue[] | null }>(`/api/ai/idea-places?${query}`, {}, 15000)
      .then(result => { if (mounted) setPlaces(result.places); }).catch(() => { if (mounted) setPlaces(null); });
    return () => { mounted = false; };
  }, [idea.ideaId, idea.area]);
  return <div className="space-y-4">
    <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative h-56 overflow-hidden organic-card bg-navy-800">
      {idea.photo && <img src={idea.photo} alt={idea.title} className="absolute inset-0 w-full h-full object-cover" />}
      <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.92), transparent 75%)' }} />
      <div className="absolute bottom-0 inset-x-0 p-4 text-white"><p className="text-xs font-bold text-accent">KARAR VERİLDİ</p><h3 className="text-2xl font-extrabold">{idea.title}</h3><p className="text-sm opacity-80">{idea.duration} · {idea.budget}</p></div>
    </motion.div>
    <h4 className="font-bold text-lg">Nerede yapabilirsin?</h4>
    {places === undefined && <p role="status" className="text-sm opacity-70">Yerler aranıyor…</p>}
    {places === null && <p className="text-sm opacity-70">Şu an mekân listesi alınamadı. Haritada arayabilirsin.</p>}
    {places && !places.length && <p className="text-sm opacity-70">Bunun için özel bir mekân gerekmiyor: evde ya da istediğin yerde yapabilirsin.</p>}
    {!!places?.length && <>
      {places.map(place => <a key={`${place.name}-${place.lat}`} className="organic-card p-3 flex gap-3 items-center" href={maps(`${place.name} ${place.address} ${idea.area}`)} target="_blank" rel="noreferrer">
        <MapPin size={20} className="text-accent shrink-0" /><span className="min-w-0"><span className="block font-bold">{place.name}</span><span className="block text-xs opacity-60">{place.address || idea.area}</span></span>
      </a>)}
      <p className="text-xs opacity-50">Mekân bilgisi: <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></p>
    </>}
    <a className="glow-button block text-center" href={maps(idea.mapsQuery)} target="_blank" rel="noreferrer">Haritada ara</a>
    <button type="button" className="w-full text-accent py-1" onClick={onBack}>Kararı değiştir</button>
  </div>;
}
