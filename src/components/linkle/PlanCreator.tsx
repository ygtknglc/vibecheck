import { useEffect, useRef, useState } from 'react';
import { IdeaDeck } from './IdeaDeck';
import { Decided, Shortlist } from './Decision';
import { requestJSON } from '../../lib/http';
import { useFormDraft } from '../../sync/SyncProvider';
import { useStoredState } from '../../hooks/useStoredState';
import { type Idea, type IdeaResult, type PlanSeed } from '../../lib/linkPlan';

const empty = { prompt: '', people: '', area: '', budget: '', environment: '', team: '', seed: '', note: '', seen: '[]', ideas: '[]', passed: '[]', planning: '', chosen: '[]', decided: '' };
const post = (body: object): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const key = (idea: Idea) => idea.ideaId || idea.title;
const list = <T,>(value: string): T[] => { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; } };

export function PlanCreator({ seed, onRestart, onBack, onHome }: { seed?: PlanSeed & { id: number }; onRestart: () => void; onBack: () => void; onHome: () => void }) {
  // Everything typed or fetched lives in the draft, so errors and reloads lose nothing.
  const draft = useFormDraft('link-plan', empty);
  const form = draft.value;
  const [preferences] = useStoredState('preferences', { city: 'İstanbul' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ideas = list<Idea>(form.ideas), chosen = list<Idea>(form.chosen);
  const decided = chosen.find(c => (c.ideaId || c.title) === form.decided);
  // Async work finishes after later renders, so changes merge into the newest values, not a captured copy.
  const latest = useRef(form);
  const exhausted = useRef(false);
  latest.current = form;
  const replace = (next: typeof empty) => { latest.current = next; draft.update(next); };
  const set = (change: Partial<typeof empty>) => replace({ ...latest.current, ...change });
  const same = (a: Idea, b: Idea) => JSON.stringify(a) === JSON.stringify(b);

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  const suggest = (form = latest.current, more = false) => run(async () => {
    // Recently shown ideas are sent along so the next four are different ones.
    const seen = [...list<Idea>(form.ideas).flatMap(i => i.ideaId || []), ...list<string>(form.seen)].slice(0, 24);
    const result = await requestJSON<IdeaResult>('/api/ai/plan-ideas', post({
      team: form.team || 'group', area: preferences.city.trim().slice(0, 80) || 'İstanbul', city: preferences.city.trim() || undefined,
      people: form.people ? Number(form.people) : undefined, budget: form.budget || undefined,
      environment: form.environment || undefined, seen,
    }), 45000);
    // Earlier cards stay behind the new ones, and likes carry over; "Kartlara dön" brings them all back.
    const fresh = result.ideas, now = latest.current;
    const earlier = list<Idea>(now.ideas).filter(old => !fresh.some(idea => key(idea) === key(old)));
    const liked = list<Idea>(now.chosen).map(key);
    if (more) {
      // Endless swiping: new cards queue behind the ones already there, so the card on screen never changes underneath a tap.
      exhausted.current = !fresh.some(idea => !list<Idea>(now.ideas).some(old => key(old) === key(idea)));
      const queued = [...list<Idea>(now.ideas), ...fresh.filter(idea => !list<Idea>(now.ideas).some(old => key(old) === key(idea)))];
      set({ ideas: JSON.stringify(queued.slice(0, 60)), note: result.note || '', seen: JSON.stringify(seen) });
      return;
    }
    exhausted.current = false;
    set({ ideas: JSON.stringify([...fresh, ...earlier].slice(0, 40)), passed: JSON.stringify(earlier.map(key).filter(k => !liked.includes(k))), planning: '', decided: '', note: result.note || '', seen: JSON.stringify(seen) });
  });
  // A new choice in the bored flow starts a fresh draft and fetches ideas right away.
  useEffect(() => {
    if (!seed || latest.current.seed === String(seed.id)) return;
    const next = { ...empty, seed: String(seed.id), prompt: seed.prompt, people: String(seed.people), environment: seed.environment || '', team: seed.team, budget: seed.budget || '' };
    replace(next); void suggest(next);
  }, [seed?.id]);
  const passed = list<string>(form.passed);
  const current = ideas.find(i => !passed.includes(key(i)) && !chosen.some(c => key(c) === key(i)));
  const reviewing = !!form.planning || (!current && !(busy || (!!form.prompt && ideas.length > 0 && !exhausted.current)));
  // The deck never ends on its own: fetch more when one card or none is left; the person decides when to continue.
  const waiting = ideas.filter(i => !passed.includes(key(i)) && !chosen.some(c => key(c) === key(i))).length;
  useEffect(() => {
    if (!form.prompt || !ideas.length || busy || form.planning || form.decided || waiting > 1 || exhausted.current) return;
    exhausted.current = true; // stays set if the request fails, so errors never loop
    void suggest(latest.current, true);
  }, [waiting, busy, form.planning, form.decided, ideas.length]);
  // Likes and the final decision teach the suggestions; a failure here must not interrupt choosing.
  const learn = (idea: Idea, kind: 'chosen' | 'final' | 'passed') => { if (idea.ideaId) void requestJSON('/api/ideas/choose', post({ ideaId: idea.ideaId, area: idea.area.slice(0, 80), kind })).catch(() => {}); };
  const like = (idea: Idea) => {
    const next = [...list<Idea>(latest.current.chosen), idea];
    set({ chosen: JSON.stringify(next) });
    learn(idea, 'chosen');
  };
  const pass = (idea: Idea) => { set({ passed: JSON.stringify([...list<string>(latest.current.passed), key(idea)]) }); learn(idea, 'passed'); };
  const remove = (idea: Idea) => set({ chosen: JSON.stringify(chosen.filter(c => !same(c, idea))), passed: JSON.stringify([...passed, key(idea)]) });
  const decide = (idea: Idea) => { set({ decided: key(idea), planning: '1' }); learn(idea, 'final'); };
  const upcoming = ideas.find(i => current && key(i) !== key(current) && !passed.includes(key(i)) && !chosen.some(c => key(c) === key(i)));

  // Back on the cards every choice is open again, over the same set.
  const reopen = () => set({ chosen: '[]', passed: '[]', planning: '', decided: '' });
  const finished = !!decided || (reviewing && ideas.length > 0);

  return <section className="space-y-3">
    <div className="flex justify-between items-center gap-3 min-h-10">
      <button type="button" className="text-sm opacity-60 py-2" onClick={finished ? reopen : onBack}>{finished ? '← Kartlara dön' : '← Seçimi değiştir'}</button>
      {form.prompt && finished && <button type="button" className="rounded-full bg-white/10 text-sm font-bold px-4 py-2 disabled:opacity-50" disabled={busy} onClick={() => void suggest()}>{busy ? 'Bekleyin…' : 'Yeni kartlar'}</button>}
    </div>
    {!decided && !(reviewing && ideas.length > 0) && <div className="flex justify-between items-center gap-3 min-h-11">
      <h2 className="text-lg font-bold">Sana göre öneriler</h2>
      {chosen.length > 0 && !reviewing && <button type="button" aria-label={`Beğendiklerimle devam (${chosen.length})`} className="rounded-full bg-accent text-navy-900 font-bold text-sm px-4 py-2 shrink-0" onClick={() => set({ planning: '1' })}>♥ {chosen.length} · Devam</button>}
    </div>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {busy && !ideas.length && <p role="status" className="text-sm opacity-70">Öneriler hazırlanıyor…</p>}
    {!form.prompt && <button type="button" className="glow-button w-full" onClick={onRestart}>Seçim yap</button>}
    {ideas.length > 0 && !reviewing && current && <>
      {form.note && <p role="status" className="text-sm opacity-70">{form.note}</p>}
      <IdeaDeck key={key(current)} idea={current} next={upcoming} onLike={() => like(current)} onPass={() => pass(current)} />
    </>}
    {decided && <Decided key={key(decided)} idea={decided} city={preferences.city.trim().slice(0, 100)} onHome={onHome} />}
    {!decided && ideas.length > 0 && reviewing && <>
      {chosen.length === 0 ? <p role="status" className="text-center py-6">Bu turda hiçbiri olmadı mı? Yeni kartlara bak.</p> : <Shortlist ideas={chosen} onDecide={decide} onRemove={remove} />}
    </>}
  </section>;
}
