import { Heart, X } from 'lucide-react';
import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useEffect, useRef } from 'react';
import type { Idea } from '../../lib/linkPlan';

type Props = { idea: Idea; next?: Idea; busy: boolean; onLike: () => void; onPass: () => void; onHide: () => void };
const photoHeight = { height: 'clamp(250px, calc(100dvh - 390px), 520px)' };

/** A swipeable photo card: right to like, left to skip. Buttons and arrow keys do the same. */
export function IdeaDeck({ idea, next, busy, onLike, onPass, onHide }: Props) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-250, 250], [-16, 16]);
  const yes = useTransform(x, [20, 110], [0, 1]);
  const no = useTransform(x, [-110, -20], [1, 0]);
  const behind = useTransform(x, [-200, 0, 200], [1, 0.93, 1]);
  const leaving = useRef(false);
  // The card flies off before the choice is stored, and only once.
  const fling = (liked: boolean) => {
    if (leaving.current) return;
    leaving.current = true;
    void animate(x, liked ? 600 : -600, { duration: 0.22, ease: 'easeIn' }).then(liked ? onLike : onPass);
  };
  const choose = useRef(fling);
  choose.current = fling;
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.closest?.('input, textarea, select, [role="dialog"]')) return;
      if (event.key === 'ArrowRight') choose.current(true);
      else if (event.key === 'ArrowLeft') choose.current(false);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  return <div className="space-y-3">
    <div className="relative">
      {next && <motion.div aria-hidden="true" style={{ scale: behind }} className="absolute inset-0 translate-y-2 organic-card overflow-hidden bg-navy-800">
        {next.photo && <img src={next.photo} alt="" draggable={false} className="w-full h-full object-cover opacity-50" />}
      </motion.div>}
      <motion.article data-testid="idea-card" className="relative organic-card overflow-hidden bg-navy-800 cursor-grab active:cursor-grabbing select-none"
        style={{ x, rotate, touchAction: 'pan-y' }} drag="x" dragMomentum={false}
        onDragEnd={(_, info) => {
          const { offset, velocity } = info;
          if (offset.x > 90 || (offset.x > 30 && velocity.x > 500)) fling(true);
          else if (offset.x < -90 || (offset.x < -30 && velocity.x < -500)) fling(false);
          else void animate(x, 0, { type: 'spring', stiffness: 400, damping: 30 });
        }}>
        <div className="relative w-full" style={photoHeight}>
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
    </div>
    <div className="flex justify-center gap-8 pt-1">
      <motion.button type="button" aria-label="Geç" whileTap={{ scale: 0.85 }} onClick={() => fling(false)} className="w-16 h-16 rounded-full bg-white/10 border border-white/10 grid place-items-center text-red-300"><X size={30} /></motion.button>
      <motion.button type="button" aria-label="Beğen" whileTap={{ scale: 0.85 }} onClick={() => fling(true)} className="w-16 h-16 rounded-full bg-accent grid place-items-center text-navy-900"><Heart size={30} fill="currentColor" /></motion.button>
    </div>
    {idea.ideaId && <button type="button" className="block mx-auto py-1 text-sm opacity-50" disabled={busy} onClick={onHide}>Bunu gösterme</button>}
  </div>;
}
