import { useEffect, useState } from 'react';
import { requestJSON } from '../../lib/http';
import { formatTime, shareText, whatsappUrl, type OwnerPlan } from '../../lib/linkPlan';

const statusText = { open: 'Oylama açık', final: 'Kesinleşti', closed: 'Kapalı' };

export function MyPlans() {
  const [plans, setPlans] = useState<OwnerPlan[]>();
  const [error, setError] = useState('');
  const load = () => requestJSON<OwnerPlan[]>('/api/link-plans').then(setPlans);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') load().catch(e => setError(e.message)); };
    refresh();
    const timer = setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  // Revision checks make a repeated click safe; a 409 shows the message and reloads the results.
  const act = async (url: string, method: string, body?: object) => {
    setError('');
    try { await requestJSON(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }); }
    catch (e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
    await load().catch(e => setError(e.message));
  };

  return <section className="space-y-4">
    {error && <p role="alert" className="text-red-300">{error}</p>}
    {!plans ? <p role="status">Planlar yükleniyor…</p> : !plans.length ? <p>Henüz planın yok. “Yeni plan” ile başla.</p>
      : plans.map(plan => <PlanCard key={plan.id} plan={plan} act={act} />)}
  </section>;
}

function PlanCard({ plan, act }: { plan: OwnerPlan; act: (url: string, method: string, body?: object) => Promise<void> }) {
  const [activity, setActivity] = useState<number>();
  const [time, setTime] = useState<number>();
  const [busy, setBusy] = useState(false);
  const count = (id: number) => plan.voters.filter(v => v.optionIds.includes(id)).length;
  const names = (id: number) => plan.voters.filter(v => v.optionIds.includes(id)).map(v => v.name).join(', ');
  const top = (options: { id: number }[]) => options.reduce((best, o) => count(o.id) > count(best.id) ? o : best).id;
  const activityId = activity ?? top(plan.activities), timeId = time ?? top(plan.times);
  const url = `/api/link-plans/${plan.id}`;
  const run = async (path: string, method: string, body?: object) => { setBusy(true); await act(path, method, body); setBusy(false); };
  const expired = plan.expiresAt <= Date.now();
  const link = `${window.location.origin}/p/${plan.token}`;
  const none = plan.voters.filter(v => !v.optionIds.length).map(v => v.name).join(', ');

  const option = (id: number, label: string, group: string, selected: boolean, choose: () => void) => <label key={id} className="flex gap-3 py-2">
    {plan.status === 'open' && !expired && <input type="radio" name={`${group}-${plan.id}`} checked={selected} onChange={choose} />}
    <span className="min-w-0"><span className="block">{plan.final && (plan.final.activityId === id || plan.final.timeId === id) ? '✓ ' : ''}{label} <b>({count(id)})</b></span><span className="block text-sm opacity-60">{names(id)}</span></span>
  </label>;

  return <article className="organic-card p-4 space-y-3">
    <h3 className="font-bold break-words">{plan.prompt}</h3>
    <p className="text-sm text-accent">{expired ? 'Süresi doldu' : statusText[plan.status]} · {plan.voters.length} cevap</p>
    <div>{plan.activities.map(a => option(a.id, a.idea.title, 'activity', a.id === activityId, () => setActivity(a.id)))}</div>
    <div>{plan.times.map(t => option(t.id, formatTime(t.at), 'time', t.id === timeId, () => setTime(t.id)))}</div>
    {none && <p className="text-sm opacity-60">Hiçbiri uymuyor: {none}</p>}
    {!expired && <div className="flex flex-wrap gap-4 items-center">
      {plan.status === 'open' && <button className="glow-button" disabled={busy} onClick={() => run(`${url}/finalize`, 'POST', { activityId, timeId, revision: plan.revision })}>Kesinleştir</button>}
      {plan.status !== 'open' && <button className="text-accent py-2" disabled={busy} onClick={() => run(`${url}/reopen`, 'POST', { revision: plan.revision })}>Yeniden aç</button>}
      {plan.status !== 'closed' && <><a className="text-accent py-2" href={whatsappUrl(shareText(link))} target="_blank" rel="noreferrer">Paylaş</a>
        <button className="text-accent py-2" disabled={busy} onClick={() => run(`${url}/close`, 'POST', { revision: plan.revision })}>Linki kapat</button></>}
    </div>}
    <button className="text-red-300 py-1" disabled={busy} onClick={() => { if (confirm('Plan ve cevaplar kalıcı olarak silinsin mi?')) void run(url, 'DELETE'); }}>Sil</button>
  </article>;
}
