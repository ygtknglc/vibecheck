import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { requestJSON } from '../lib/http';
import { useStoredState } from '../hooks/useStoredState';
import { Decided } from './linkle/Decision';
import type { Idea, IdeaResult } from '../lib/linkPlan';

const post = (body: object): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** The home screen's free-text box: say what you feel like, get four activities, pick one. */
export function VibeSearch() {
  const [preferences] = useStoredState('preferences', { city: 'İstanbul' });
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<IdeaResult | null>(null);
  const [picked, setPicked] = useState<Idea | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const city = preferences.city.trim().slice(0, 80);
  const clear = () => { setQuery(''); setResult(null); setPicked(null); setError(''); };

  const search = async (event: FormEvent) => {
    event.preventDefault();
    if (query.trim().length < 3) { setError('Ne istediğini birkaç kelimeyle yaz.'); return; }
    setBusy(true); setError(''); setPicked(null); setResult(null);
    try { setResult(await requestJSON<IdeaResult>('/api/ai/search-ideas', post({ q: query.trim(), area: city || 'İstanbul' }), 45000)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Arama yapılamadı.'); }
    finally { setBusy(false); }
  };
  const pick = (idea: Idea) => {
    setPicked(idea);
    // A pick teaches the suggestions, like a final choice on the cards; a failure must not interrupt.
    if (idea.ideaId) void requestJSON('/api/ideas/choose', post({ ideaId: idea.ideaId, area: idea.area, kind: 'final' })).catch(() => {});
  };

  return <section aria-label="Canın ne istiyor?" className="space-y-3">
    <form onSubmit={search} className="flex gap-2">
      <input aria-label="Canın ne istiyor?" placeholder="Canın ne istiyor? Örn: deniz havası" maxLength={150} value={query}
        onChange={e => setQuery(e.target.value)} className="min-w-0 flex-1 rounded-xl bg-white/10 px-4 py-3 border border-white/10" />
      <button type="submit" aria-label="Ara" disabled={busy} className="glow-button shrink-0"><Search size={18} aria-hidden="true" /></button>
    </form>
    {busy && <p role="status" className="text-sm opacity-70">Sana göre fikirler aranıyor…</p>}
    {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    {result && <button type="button" className="text-sm opacity-60 py-1" onClick={picked ? () => setPicked(null) : clear}>{picked ? '← Sonuçlara dön' : 'Temizle'}</button>}
    {result && !picked && <>
      {result.note && <p role="status" className="text-sm opacity-70">{result.note}</p>}
      {!result.ideas.length && <p role="status" className="text-sm opacity-70">Buna uyan bir şey bulamadım. Başka türlü yazar mısın?</p>}
      <ul className="space-y-2">
        {result.ideas.map(idea => <li key={idea.ideaId}>
          <button type="button" onClick={() => pick(idea)} className="organic-card w-full text-left p-4 block">
            <strong className="block">{idea.title}</strong>
            <span className="block text-sm opacity-70">{idea.why}</span>
            <span className="block text-xs opacity-50 mt-1">{idea.duration} · {idea.budget}</span>
          </button>
        </li>)}
      </ul>
    </>}
    {picked && <Decided key={picked.ideaId} idea={picked} city={city} onHome={clear} />}
  </section>;
}
