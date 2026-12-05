import { PlaceLink } from './MapPicker';
import { useState } from 'react';
import { api } from '../sync/api';
import type { Group } from './SquadsWorkspace';
const statuses: Record<string,string> = { locked:'Kesinleşti',draft:'Düzenleniyor',completed:'Tamamlandı',cancelled:'İptal edildi' };
export function PlanHistory({ group }: { group: Group }) {
  const [error,setError] = useState(''); const [busy,setBusy] = useState(false);
  return <details className="organic-card p-5 space-y-4">
    <summary className="font-bold cursor-pointer">Plan geçmişi ({group.plans?.length || 0})</summary>
    {error && <p role="alert">{error}</p>}
    {!group.plans?.length && <p className="mt-3">Henüz kesinleştirilmiş bir plan yok.</p>}
    {group.plans?.map(plan => <article key={plan.id} className="mt-3 p-4 rounded-xl bg-white/5 space-y-2">
      <h3 className="font-bold">{plan.title}</h3><p>{statuses[plan.status] || plan.status}</p>
      {plan.location&&<PlaceLink point={plan.location}/>}<p className="text-sm opacity-70">{new Date(plan.start).toLocaleString('tr-TR')} – {new Date(plan.end).toLocaleString('tr-TR')}</p>
      {plan.status==='completed' && <button disabled={busy} className="text-cyan" onClick={async () => {
        setBusy(true); setError('');
        try { await api(`/api/squads/${group.id}/plans/${plan.id}/memory`, {}); window.dispatchEvent(new Event('open-memories')); }
        catch(e) { setError(e instanceof Error ? e.message : 'Albüm oluşturulamadı.'); }
        finally { setBusy(false); }
      }}>Anı albümüne dönüştür / albümü aç</button>}
    </article>)}
  </details>;
}
