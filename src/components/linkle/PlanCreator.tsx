import { useEffect, useRef, useState } from 'react';
import { IdeaDeck } from './IdeaDeck';
import { requestJSON } from '../../lib/http';
import { api } from '../../sync/api';
import { useFormDraft } from '../../sync/SyncProvider';
import { useStoredState } from '../../hooks/useStoredState';
import { expiredTimes, formatTime, shareText, whatsappUrl, type Idea, type IdeaResult, type PlanSeed } from '../../lib/linkPlan';

const field = 'block w-full bg-white/10 rounded-xl p-3 mt-1';
const empty = { prompt: '', people: '', area: '', budget: '', environment: '', team: '', seed: '', time: '', note: '', seen: '[]', ideas: '[]', passed: '[]', planning: '', chosen: '[]', times: '[]', link: '' };
const post = (body: object): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const list = <T,>(value: string): T[] => { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; } };

export function PlanCreator({ seed, onRestart, openPlans }: { seed?: PlanSeed & { id: number }; onRestart: () => void; openPlans: () => void }) {
  // Everything typed or fetched lives in the draft, so errors and reloads lose nothing.
  const draft = useFormDraft('link-plan', empty);
  const form = draft.value;
  const [preferences] = useStoredState('preferences', { city: 'İstanbul' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [place, setPlace] = useState<string>();
  const ideas = list<Idea>(form.ideas), chosen = list<Idea>(form.chosen), times = list<number>(form.times);
  // Async work finishes after later renders, so changes merge into the newest values, not a captured copy.
  const latest = useRef(form);
  latest.current = form;
  const replace = (next: typeof empty) => { latest.current = next; draft.update(next); };
  const set = (change: Partial<typeof empty>) => replace({ ...latest.current, ...change });
  const same = (a: Idea, b: Idea) => JSON.stringify(a) === JSON.stringify(b);

  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  const suggest = (form = latest.current) => run(async () => {
    // Recently shown ideas are sent along so the next four are different ones.
    const seen = [...list<Idea>(form.ideas).flatMap(i => i.ideaId || []), ...list<string>(form.seen)].slice(0, 24);
    const result = await requestJSON<IdeaResult>('/api/ai/plan-ideas', post({
      team: form.team || 'group', area: form.area.trim() || preferences.city.trim() || 'İstanbul', city: preferences.city.trim() || undefined,
      people: form.people ? Number(form.people) : undefined, budget: form.budget || undefined,
      environment: form.environment || undefined, seen,
    }), 45000);
    set({ ideas: JSON.stringify(result.ideas), passed: '[]', planning: '', note: result.note || '', seen: JSON.stringify(seen) });
  });
  const hide = (idea: Idea) => run(async () => {
    await requestJSON('/api/ideas/hide', post({ ideaId: idea.ideaId }));
    const without = (value: string) => JSON.stringify(list<Idea>(value).filter(i => i.ideaId !== idea.ideaId));
    set({ ideas: without(latest.current.ideas), chosen: without(latest.current.chosen) });
  });
  // A new choice in the bored flow starts a fresh draft and fetches ideas right away.
  useEffect(() => {
    if (!seed || latest.current.seed === String(seed.id)) return;
    const next = { ...empty, seed: String(seed.id), prompt: seed.prompt, people: String(seed.people), environment: seed.environment || '', team: seed.team, budget: seed.budget || '' };
    replace(next); void suggest(next);
  }, [seed?.id]);
  const key = (idea: Idea) => idea.ideaId || idea.title;
  const passed = list<string>(form.passed);
  const current = ideas.find(i => !passed.includes(key(i)) && !chosen.some(c => key(c) === key(i)));
  const reviewing = !!form.planning || !current;
  const like = (idea: Idea) => {
    if (chosen.length >= 4) { setError('En fazla 4 öneri seçebilirsin.'); return; }
    setError(''); set({ chosen: JSON.stringify([...chosen, idea]), planning: chosen.length === 3 ? '1' : '' });
  };
  const pass = (idea: Idea) => { setError(''); set({ passed: JSON.stringify([...passed, key(idea)]) }); };
  const remove = (idea: Idea) => set({ chosen: JSON.stringify(chosen.filter(c => !same(c, idea))), passed: JSON.stringify([...passed, key(idea)]) });
  const addTime = () => {
    const at = new Date(form.time).getTime();
    if (!Number.isFinite(at) || at <= Date.now()) { setError('Gelecek bir tarih ve saat seç.'); return; }
    if (times.length >= 6) { setError('En fazla 6 zaman ekleyebilirsin.'); return; }
    setError(''); set({ time: '', times: JSON.stringify([...new Set([...times, at])].sort((a, b) => a - b)) });
  };
  const create = () => run(async () => {
    // Checked here so a passed time never becomes a rejected operation in the sync panel.
    const passed = expiredTimes(times, Date.now());
    if (passed.length) throw new Error(`Bu zaman geçti: ${passed.map(formatTime).join(', ')}. Kaldırıp tekrar dene.`);
    const made = await api<{ token: string }>('/api/link-plans', { prompt: form.prompt, activities: chosen, times });
    setCopied(false); draft.update({ ...empty, link: `${window.location.origin}/p/${made.token}` });
  });
  const area = form.area.trim() || preferences.city.trim() || 'İstanbul';
  const changeArea = () => { set({ area: (place || '').trim() }); setPlace(undefined); void suggest(); };
  const copy = () => run(async () => { await navigator.clipboard.writeText(form.link); setCopied(true); });

  if (form.link) return <section className="space-y-4">
    <h2 className="text-2xl font-bold">Link hazır</h2>
    <label className="block">Plan linki<input className={field} readOnly value={form.link} onFocus={e => e.target.select()} /></label>
    <a className="glow-button block text-center" href={whatsappUrl(shareText(form.link))} target="_blank" rel="noreferrer">WhatsApp'ta paylaş</a>
    <button className="w-full text-accent py-2" onClick={copy}>{copied ? 'Kopyalandı' : 'Linki kopyala'}</button>
    <p className="text-sm opacity-60">Linki bilen herkes oy verebilir ve adları görür.</p>
    {error && <p role="alert" className="text-red-300">{error}</p>}
    <button className="w-full text-accent py-2" onClick={openPlans}>Cevapları gör</button>
    <button className="w-full py-2" onClick={() => { draft.reset(); onRestart(); }}>Yeni plan başlat</button>
  </section>;

  return <section className="space-y-3">
    <div className="flex justify-between items-center gap-3 min-h-11">
      <h2 className="text-lg font-bold">Sana göre öneriler</h2>
      {chosen.length > 0 && !reviewing && <button type="button" aria-label={`Beğendiklerimle devam (${chosen.length})`} className="rounded-full bg-accent text-navy-900 font-bold text-sm px-4 py-2 shrink-0" onClick={() => set({ planning: '1' })}>♥ {chosen.length} · Devam</button>}
    </div>
    {place === undefined
      ? <p className="flex justify-between items-center gap-3 text-sm"><span className="opacity-70">Konum: {area}</span><button type="button" className="text-accent" onClick={() => setPlace(area)}>Konumu değiştir</button></p>
      : <form className="flex gap-2 items-end" onSubmit={e => { e.preventDefault(); changeArea(); }}><label className="flex-1 min-w-0 text-sm">Semt veya şehir<input autoFocus className={field} maxLength={80} value={place} onChange={e => setPlace(e.target.value)} /></label><button className="text-accent py-3" disabled={busy}>Uygula</button></form>}
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {busy && !ideas.length && <p role="status" className="text-sm opacity-70">Öneriler hazırlanıyor…</p>}
    {!form.prompt && <button type="button" className="glow-button w-full" onClick={onRestart}>Seçim yap</button>}
    {ideas.length > 0 && !reviewing && current && <>
      {form.note && <p role="status" className="text-sm opacity-70">{form.note}</p>}
      <IdeaDeck key={key(current)} idea={current} busy={busy} onLike={() => like(current)} onPass={() => pass(current)} onHide={() => void hide(current)} />
    </>}
    {ideas.length > 0 && reviewing && <>
      {chosen.length === 0 ? <p role="status" className="text-center py-6">Bu turda hiçbiri olmadı mı? Yeni kartlara bak.</p> : <div className="space-y-3">
        <h3 className="font-bold text-lg">Beğendiklerin</h3>
        {chosen.map(idea => <article key={key(idea)} className="organic-card p-3 flex gap-3 items-center">
          {idea.photo && <img src={idea.photo} alt="" className="w-16 h-16 rounded-xl object-cover shrink-0" />}
          <div className="flex-1 min-w-0"><h3 className="font-bold">{idea.title}</h3><p className="text-sm opacity-60">{idea.area} · {idea.duration} · {idea.budget}</p></div>
          <button type="button" className="text-sm opacity-60" onClick={() => remove(idea)}>Çıkar</button>
        </article>)}
        {current && <button type="button" className="w-full text-accent py-1" onClick={() => set({ planning: '' })}>Kartlara dön</button>}
      </div>}
    </>}
    {form.prompt && reviewing && <button type="button" className="w-full text-accent py-2 disabled:opacity-50" disabled={busy} onClick={() => void suggest()}>{busy ? 'Bekleyin…' : 'Yeni kartlar'}</button>}
    {chosen.length > 0 && reviewing && <div className="space-y-3">
      <h3 className="font-bold">Arkadaşlarına sor: ne zaman?</h3>
      <div className="flex gap-2 items-end"><label className="flex-1 min-w-0 text-sm">Aday zaman<input className={field} type="datetime-local" value={form.time} onChange={e => set({ time: e.target.value })} /></label><button type="button" className="text-accent py-3" onClick={addTime}>Zaman ekle</button></div>
      {times.map(at => <p key={at} className="flex justify-between gap-3"><span className={at <= Date.now() ? 'text-red-300' : ''}>{formatTime(at)}{at <= Date.now() ? ' (geçti)' : ''}</span><button type="button" className="text-accent" onClick={() => set({ times: JSON.stringify(times.filter(t => t !== at)) })}>Kaldır</button></p>)}
      <button type="button" className="glow-button w-full disabled:opacity-50" disabled={busy || !times.length || !form.prompt.trim()} onClick={create}>Link oluştur</button>
    </div>}
  </section>;
}
