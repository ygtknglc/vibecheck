import { useEffect, useMemo, useState } from 'react';
import { requestJSON } from '../../lib/http';
import { calendarFile, formatTime, mapsUrl, voterKey, type PublicPlanView } from '../../lib/linkPlan';

const safeStorage = { getItem: (k: string) => localStorage.getItem(k), setItem: (k: string, v: string) => localStorage.setItem(k, v) };

export function PublicPlan({ token }: { token: string }) {
  const key = useMemo(() => voterKey(token, safeStorage), [token]);
  const url = `/api/public/plans/${token}`;
  const [plan, setPlan] = useState<PublicPlanView>();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<number[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Refreshing never touches the name or choices the friend is still editing.
  const load = () => requestJSON<PublicPlanView>(url, { headers: { 'X-Voter-Key': key } })
    .then(next => { setPlan(next); setError(''); return next; })
    .catch(e => { setError(e.message); return undefined; });
  useEffect(() => {
    void load().then(next => { if (next?.mine) { setName(next.mine.name); setPicked(next.mine.optionIds); } });
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    const timer = setInterval(refresh, 10000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [token]);

  const send = async (optionIds: number[]) => {
    if (!name.trim()) { setError('Önce adını yaz.'); return; }
    setBusy(true); setError('');
    try {
      const next = await requestJSON<PublicPlanView>(`${url}/response`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Voter-Key': key }, body: JSON.stringify({ name, optionIds }) });
      setPlan(next); setPicked(optionIds); setEditing(false);
    } catch (e) { setError(e instanceof Error ? e.message : 'Gönderilemedi.'); }
    finally { setBusy(false); }
  };
  const toggle = (id: number) => setPicked(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

  const shell = (children: React.ReactNode) => <main className="min-h-screen max-w-md mx-auto p-5 space-y-5">
    <p className="font-bold text-xl">VibeCheck</p>{children}
    {error && <p role="alert" className="text-red-300">{error}</p>}
  </main>;
  if (!plan) return shell(error ? <button className="text-accent" onClick={() => void load()}>Tekrar dene</button> : <p role="status">Plan yükleniyor…</p>);

  if (plan.status === 'final' && plan.final) {
    const activity = plan.activities.find(a => a.id === plan.final!.activityId)!.idea;
    const at = plan.times.find(t => t.id === plan.final!.timeId)!.at;
    const download = () => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([calendarFile(activity, at)], { type: 'text/calendar' }));
      link.download = 'plan.ics'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    return shell(<>
      <h1 className="text-3xl font-bold">Plan kesinleşti</h1>
      <section className="organic-card p-5 space-y-2"><h2 className="text-xl font-bold">{activity.title}</h2><p>{formatTime(at)}</p><p className="opacity-70">{activity.area} · {activity.duration} · {activity.budget}</p></section>
      <button className="glow-button w-full" onClick={download}>Takvime ekle</button>
      <a className="block text-center text-accent py-2" href={mapsUrl(activity)} target="_blank" rel="noreferrer">Haritada ara</a>
    </>);
  }

  const answered = plan.mine && !editing;
  const label = (id: number) => plan.activities.find(a => a.id === id)?.idea.title || formatTime(plan.times.find(t => t.id === id)?.at || 0);
  return shell(<>
    <h1 className="text-3xl font-bold">{plan.ownerName} bir plan öneriyor</h1>
    {answered ? <>
      <p role="status">Cevabın kaydedildi.</p>
      <section className="organic-card p-5 space-y-3">{plan.voters?.map((voter, i) => <div key={i}><p className="font-bold">{voter.name}</p><p className="opacity-70">{voter.optionIds.map(label).join(' · ') || 'Hiçbiri uymuyor'}</p></div>)}</section>
      <button className="glow-button w-full" onClick={() => { setName(plan.mine!.name); setPicked(plan.mine!.optionIds); setEditing(true); }}>Cevabımı değiştir</button>
    </> : <form className="space-y-5" onSubmit={e => { e.preventDefault(); void send(picked); }}>
      <fieldset className="space-y-3"><legend className="font-bold mb-2">Hangileri uyar?</legend>
        {plan.activities.map(({ id, idea }) => <label key={id} className="organic-card p-4 flex gap-3"><input type="checkbox" checked={picked.includes(id)} onChange={() => toggle(id)} /><span><span className="block font-bold">{idea.title}</span><span className="block opacity-70">{idea.why}</span><span className="block text-sm opacity-60">{idea.area} · {idea.duration} · {idea.budget}</span></span></label>)}
      </fieldset>
      <fieldset className="space-y-3"><legend className="font-bold mb-2">Ne zaman gelebilirsin?</legend>
        {plan.times.map(({ id, at }) => <label key={id} className="organic-card p-4 flex gap-3"><input type="checkbox" checked={picked.includes(id)} onChange={() => toggle(id)} />{formatTime(at)}</label>)}
      </fieldset>
      <label className="block">Adın<input className="block w-full bg-white/10 rounded-xl p-3 mt-1" maxLength={40} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>
      <button className="glow-button w-full disabled:opacity-50" disabled={busy || !picked.length}>Gönder</button>
      <button type="button" className="w-full text-accent py-2" disabled={busy} onClick={() => void send([])}>Hiçbiri uymuyor</button>
      <p className="text-sm opacity-60">Bu linki bilen herkes adını ve seçimlerini görebilir.</p>
    </form>}
  </>);
}
