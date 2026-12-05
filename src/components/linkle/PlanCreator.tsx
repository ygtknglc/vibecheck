import { useEffect, useRef, useState } from 'react';
import { requestJSON } from '../../lib/http';
import { api } from '../../sync/api';
import { useFormDraft } from '../../sync/SyncProvider';
import { useStoredState } from '../../hooks/useStoredState';
import { expiredTimes, formatTime, shareText, whatsappUrl, type Idea, type IdeaResult, type PlanSeed } from '../../lib/linkPlan';

const field = 'block w-full bg-white/10 rounded-xl p-3 mt-1';
const empty = { prompt: '', people: '', area: '', budget: '', day: '', note: '', environment: '', lovers: '', seed: '', time: '', source: '', ideas: '[]', chosen: '[]', times: '[]', link: '' };
const list = <T,>(value: string): T[] => { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : []; } catch { return []; } };

export function PlanCreator({ seed, openPlans, onCall }: { seed?: PlanSeed & { id: number }; openPlans: () => void; onCall: (title: string) => void }) {
  // Everything typed or fetched lives in the draft, so errors and reloads lose nothing.
  const draft = useFormDraft('link-plan', empty);
  const form = draft.value;
  const [preferences] = useStoredState('preferences', { city: 'İstanbul' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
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
    if (!form.prompt.trim()) throw new Error('Önce ne yapmak istediğinizi yaz.');
    const result = await requestJSON<IdeaResult>('/api/ai/plan-ideas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
      prompt: form.prompt, area: form.area.trim() || preferences.city.trim() || 'İstanbul',
      people: form.people ? Number(form.people) : undefined, budget: form.budget || undefined,
      day: form.day.trim() || undefined, note: form.note.trim() || undefined,
      environment: form.environment || undefined, lovers: form.lovers ? true : undefined,
    }) }, 45000);
    set({ ideas: JSON.stringify(result.ideas), source: result.source });
  });
  // A new choice in the bored flow starts a fresh draft and fetches ideas right away.
  useEffect(() => {
    if (!seed || latest.current.seed === String(seed.id)) return;
    const next = { ...empty, seed: String(seed.id), prompt: seed.prompt, people: String(seed.people), environment: seed.environment || '', lovers: seed.lovers ? '1' : '' };
    replace(next); void suggest(next);
  }, [seed?.id]);
  const toggle = (idea: Idea) => {
    if (chosen.some(c => same(c, idea))) set({ chosen: JSON.stringify(chosen.filter(c => !same(c, idea))) });
    else if (chosen.length >= 4) setError('En fazla 4 öneri seçebilirsin.');
    else set({ chosen: JSON.stringify([...chosen, idea]) });
  };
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
  const copy = () => run(async () => { await navigator.clipboard.writeText(form.link); setCopied(true); });

  if (form.link) return <section className="space-y-4">
    <h2 className="text-2xl font-bold">Link hazır</h2>
    <label className="block">Plan linki<input className={field} readOnly value={form.link} onFocus={e => e.target.select()} /></label>
    <a className="glow-button block text-center" href={whatsappUrl(shareText(form.link))} target="_blank" rel="noreferrer">WhatsApp'ta paylaş</a>
    <button className="w-full text-accent py-2" onClick={copy}>{copied ? 'Kopyalandı' : 'Linki kopyala'}</button>
    <p className="text-sm opacity-60">Linki bilen herkes oy verebilir ve adları görür.</p>
    {error && <p role="alert" className="text-red-300">{error}</p>}
    <button className="w-full text-accent py-2" onClick={openPlans}>Cevapları gör</button>
    <button className="w-full py-2" onClick={() => draft.reset()}>Yeni plan başlat</button>
  </section>;

  return <section className="space-y-5">
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); void suggest(); }}>
      <label className="block text-xl font-bold">Ne yapmak istiyorsunuz?<textarea aria-label="Ne yapmak istiyorsunuz?" className={`${field} text-base font-normal`} rows={3} maxLength={500} placeholder="4 kişiyiz, cumartesi, sakin ve ucuz bir şey…" value={form.prompt} onChange={e => set({ prompt: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <label className="min-w-0">Kişi sayısı<input className={field} type="number" min={1} max={30} inputMode="numeric" value={form.people} onChange={e => set({ people: e.target.value })} /></label>
        <label className="min-w-0">Semt veya şehir<input className={field} maxLength={80} placeholder={preferences.city} value={form.area} onChange={e => set({ area: e.target.value })} /></label>
        <label className="min-w-0">Bütçe<select className={field} value={form.budget} onChange={e => set({ budget: e.target.value })}><option value="">Fark etmez</option><option>$</option><option>$$</option><option>$$$</option></select></label>
        <label className="min-w-0">Gün<input className={field} maxLength={40} placeholder="Cumartesi" value={form.day} onChange={e => set({ day: e.target.value })} /></label>
      </div>
      <button className="glow-button w-full disabled:opacity-50" disabled={busy}>{busy ? 'Bekleyin…' : 'Öneri getir'}</button>
    </form>
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {ideas.length > 0 && <>
      <p role="status" className="text-sm opacity-70">{form.source === 'ai' ? 'Yapay zekâ tahmini; gitmeden önce doğrula.' : 'Yapay zekâ kapalı: hazır katalog gösteriliyor, yazdığın metin dikkate alınmadı.'}</p>
      {[...chosen.filter(c => !ideas.some(i => same(i, c))), ...ideas].map(idea => {
        const picked = chosen.some(c => same(c, idea));
        return <article key={JSON.stringify(idea)} data-testid="idea-card" className={`organic-card p-4 space-y-2 ${picked ? 'border-accent' : ''}`}>
          <h3 className="font-bold">{idea.title}</h3><p className="opacity-70">{idea.why}</p><p className="text-sm opacity-60">{idea.area} · {idea.duration} · {idea.budget}</p>
          <button type="button" aria-pressed={picked} className="text-accent py-1" onClick={() => toggle(idea)}>{picked ? 'Seçildi ✓' : 'Seç'}</button>
          <button type="button" className="text-accent py-1 ml-5" onClick={() => onCall(idea.title)}>Çağrı aç</button>
        </article>;
      })}
      <div className="flex gap-2 items-end"><label className="flex-1 min-w-0 text-sm">Not (isteğe bağlı)<input className={field} maxLength={200} placeholder="daha hareketli olsun" value={form.note} onChange={e => set({ note: e.target.value })} /></label><button type="button" className="text-accent py-3" disabled={busy} onClick={() => void suggest()}>Başka öneriler</button></div>
    </>}
    {chosen.length > 0 && <div className="space-y-3">
      <h3 className="font-bold">{chosen.length} öneri seçildi. Ne zaman?</h3>
      <div className="flex gap-2 items-end"><label className="flex-1 min-w-0 text-sm">Aday zaman<input className={field} type="datetime-local" value={form.time} onChange={e => set({ time: e.target.value })} /></label><button type="button" className="text-accent py-3" onClick={addTime}>Zaman ekle</button></div>
      {times.map(at => <p key={at} className="flex justify-between gap-3"><span className={at <= Date.now() ? 'text-red-300' : ''}>{formatTime(at)}{at <= Date.now() ? ' (geçti)' : ''}</span><button type="button" className="text-accent" onClick={() => set({ times: JSON.stringify(times.filter(t => t !== at)) })}>Kaldır</button></p>)}
      <button type="button" className="glow-button w-full disabled:opacity-50" disabled={busy || !times.length || !form.prompt.trim()} onClick={create}>Link oluştur</button>
    </div>}
  </section>;
}
