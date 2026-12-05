import { Heart, X } from 'lucide-react';
import { motion, useMotionValue, useTransform } from 'motion/react';
import type { Idea } from '../../lib/linkPlan';

type Props = { idea: Idea; busy: boolean; onLike: () => void; onPass: () => void; onHide: () => void };

/** One big photo card: drag or tap to like or skip. */
export function IdeaDeck({ idea, busy, onLike, onPass, onHide }: Props) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-10, 10]);
  const yes = useTransform(x, [20, 110], [0, 1]);
  const no = useTransform(x, [-110, -20], [1, 0]);
  return <div className="space-y-3">
    <motion.article data-testid="idea-card" className="organic-card overflow-hidden cursor-grab active:cursor-grabbing select-none"
      style={{ x, rotate }} drag="x" dragSnapToOrigin initial={{ scale: 0.94, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
      onDragEnd={(_, info) => { if (info.offset.x > 100) onLike(); else if (info.offset.x < -100) onPass(); }}>
      <div className="relative w-full bg-white/10" style={{ height: 'clamp(230px, calc(100dvh - 412px), 480px)' }}>
        {idea.photo && <img src={idea.photo} alt={idea.title} draggable={false} className="absolute inset-0 w-full h-full object-cover" />}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(0,0,0,.92), rgba(0,0,0,.55) 45%, transparent 75%)' }} />
        <motion.span aria-hidden="true" style={{ opacity: yes }} className="absolute top-4 left-4 rounded-xl border-4 border-green-400 text-green-400 px-3 py-1 text-xl font-extrabold -rotate-12">BU OLUR</motion.span>
        <motion.span aria-hidden="true" style={{ opacity: no }} className="absolute top-4 right-4 rounded-xl border-4 border-red-400 text-red-400 px-3 py-1 text-xl font-extrabold rotate-12">GEÇ</motion.span>
        <div className="absolute bottom-0 inset-x-0 p-4 space-y-1 text-white">
          <h3 className="text-2xl font-extrabold">{idea.title}</h3>
          <p className="text-sm opacity-80">{idea.area} · {idea.duration} · {idea.budget}</p>
          <p className="text-sm">{idea.why}</p>
          {idea.reason && <p data-testid="idea-reason" className="text-sm text-accent">{idea.reason}</p>}
          {idea.places && <p className="text-xs opacity-80">{idea.places.join(', ')} · <a className="underline" href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(idea.mapsQuery)}`} target="_blank" rel="noreferrer">OpenStreetMap verisi</a></p>}
        </div>
      </div>
    </motion.article>
    <div className="flex justify-center gap-8">
      <motion.button type="button" aria-label="Geç" whileTap={{ scale: 0.85 }} onClick={onPass} className="w-16 h-16 rounded-full bg-white/10 border border-white/10 grid place-items-center text-red-300"><X size={30} /></motion.button>
      <motion.button type="button" aria-label="Beğen" whileTap={{ scale: 0.85 }} onClick={onLike} className="w-16 h-16 rounded-full bg-accent grid place-items-center text-navy-900"><Heart size={30} fill="currentColor" /></motion.button>
    </div>
    {idea.ideaId && <button type="button" className="block mx-auto py-1 text-sm opacity-50" disabled={busy} onClick={onHide}>Bunu gösterme</button>}
  </div>;
}
