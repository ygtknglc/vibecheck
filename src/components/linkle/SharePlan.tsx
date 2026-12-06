import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarPlus, ChevronLeft, ChevronRight, Copy, Home, Link2, Megaphone, Send, Users, X } from 'lucide-react';
import { api } from '../../sync/api';
import { eventMessage } from '../../lib/eventMessage';
import type { Idea } from '../../lib/linkPlan';

type Place = { name: string; address: string; lat: number; lon: number };
type Target = { id: string | number; name: string };
const pad = (n: number) => String(n).padStart(2, '0');

/** What to do with a decided plan: publish it, send it to someone, or just go home. */
export function SharePlan({ idea, place, close, home }: { idea: Idea; place?: Place; close: () => void; home: () => void }) {
  const tomorrow = new Date(Date.now() + 86400000);
  const [day, setDay] = useState(`${tomorrow.getFullYear()}-${pad(tomorrow.getMonth() + 1)}-${pad(tomorrow.getDate())}`);
  const [time, setTime] = useState('19:00');
  const [picking, setPicking] = useState<'friend' | 'group' | null>(null);
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [done, setDone] = useState<string[]>([]);
  const [voteLink, setVoteLink] = useState('');
  const location = (place?.name || idea.area).slice(0, 100);
  const point = place && { lat: place.lat, lng: place.lon, name: place.name, address: place.address };

  const run = async (work: (at: number) => Promise<void>) => {
    const at = new Date(`${day}T${time}`).getTime();
    setError(''); setNotice('');
    if (!(at > Date.now())) { setError('Gelecek bir tarih ve saat seç.'); return; }
    setBusy(true);
    try { await work(at); } catch (e) { setError(e instanceof Error ? e.message : 'Paylaşılamadı.'); }
    finally { setBusy(false); }
  };
  const addEvent = () => run(async at => {
    await api('/api/community-events', { title: idea.title, description: idea.why, startAt: at, location, price: idea.budget, category: 'Buluşma', point: point || null });
    setDone(d => [...d, 'event']); setNotice('Etkinliklere eklendi.');
  });
  const addPost = () => run(async at => {
    await api('/api/social', { activity: idea.title, tag: 'Buluşma', location, timeframe: new Date(at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), lookingFor: 'Arkadaşlarım', audience: 'friends', expiresAt: at + 7200000, ...(point ? { point } : {}) });
    setDone(d => [...d, 'post']); setNotice('Akışta arkadaşlarınla paylaşıldı.');
  });
  // Friends outside the app vote on the day: the chosen time and the two days after it.
  const addVote = () => run(async at => {
    const { token } = await api<{ token: string }>('/api/link-plans', { prompt: idea.title, activities: [idea], times: [at, at + 86400000, at + 2 * 86400000] });
    setVoteLink(`${window.location.origin}/p/${token}`); setDone(d => [...d, 'vote']); setNotice('Oylama linki hazır. Arkadaşların uygulamaya girmeden gün seçebilir.');
  });
  const copy = async () => { try { await navigator.clipboard.writeText(voteLink); setNotice('Link kopyalandı.'); } catch { setNotice('Linki seçip kopyalayabilirsin.'); } };
  const pick = async (kind: 'friend' | 'group') => {
    setPicking(kind); setTargets(null); setError(''); setNotice('');
    try {
      const rows = await api<(Target & { relation?: string })[]>(kind === 'friend' ? '/api/friends' : '/api/squads');
      setTargets(kind === 'friend' ? rows.filter(row => row.relation === 'friends') : rows);
    } catch (e) { setError(e instanceof Error ? e.message : 'Liste yüklenemedi.'); setTargets([]); }
  };
  const send = (target: Target) => run(async at => {
    const text = eventMessage(idea.title, at, location, place);
    if (picking === 'group') await api(`/api/squads/${target.id}/action`, { action: 'message', text });
    else await api(`/api/messages/${target.id}`, { text });
    setPicking(null); setNotice(`${target.name} sohbetine gönderildi.`);
  });

  const row = (Icon: typeof Send, label: string, hint: string, onClick: () => void, used = false) =>
    <button type="button" aria-label={label} className="share-target" disabled={busy || used} onClick={onClick}><span className="flex items-center gap-3"><Icon size={19} aria-hidden="true" /><span><strong>{label}</strong><small>{used ? 'Paylaşıldı' : hint}</small></span></span><ChevronRight size={16} aria-hidden="true" /></button>;

  return createPortal(<div data-app-dialog role="dialog" aria-modal="true" aria-label="Planı paylaş" tabIndex={-1} className="plan-dialog"><section className="plan-dialog-sheet share-sheet">
    <header className="plan-dialog-header"><h2>{picking === 'friend' ? 'Kime gönderelim?' : picking === 'group' ? 'Hangi gruba?' : 'Şimdi ne yapalım?'}</h2><button type="button" data-dialog-close aria-label="Paylaşım penceresini kapat" onClick={close}><X size={20} /></button></header>
    <div className="plan-dialog-body">
      <p className="share-post-preview">{idea.title} · {location}</p>
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
      {notice && <p role="status" className="text-sm text-accent">{notice}</p>}
      {!picking && <>
        <div className="share-when"><label>Tarih<input type="date" value={day} onChange={e => setDay(e.target.value)} /></label><label>Saat<input type="time" value={time} onChange={e => setTime(e.target.value)} /></label></div>
        {row(CalendarPlus, 'Etkinliklere ekle', 'Herkes görebilir', () => void addEvent(), done.includes('event'))}
        {row(Megaphone, 'Akışta paylaş', 'Arkadaşların görür', () => void addPost(), done.includes('post'))}
        {row(Link2, 'Oylama linki oluştur', 'Giriş yapmadan gün seçsinler', () => void addVote(), done.includes('vote'))}
        {voteLink && <div className="vote-link"><code data-testid="vote-link">{voteLink}</code><button type="button" aria-label="Linki kopyala" onClick={() => void copy()}><Copy size={16} aria-hidden="true" /></button></div>}
        {row(Send, 'Arkadaşa gönder', 'Özel mesaj olarak', () => void pick('friend'))}
        {row(Users, 'Gruba gönder', 'Grup sohbetine', () => void pick('group'))}
        <button type="button" className="card-primary w-full flex items-center justify-center gap-2" onClick={home}><Home size={17} aria-hidden="true" />Ana ekrana dön</button>
      </>}
      {picking && <>
        <button type="button" className="text-sm opacity-60 flex items-center gap-1" onClick={() => setPicking(null)}><ChevronLeft size={16} aria-hidden="true" />Geri</button>
        {!targets && <p role="status" className="text-sm opacity-50">Yükleniyor…</p>}
        {targets && !targets.length && !error && <p className="text-sm opacity-60">{picking === 'friend' ? 'Henüz bir arkadaşın yok.' : 'Henüz bir grubun yok.'}</p>}
        {targets?.map(target => <button type="button" className="share-target" key={target.id} disabled={busy} onClick={() => void send(target)}><span><strong>{target.name}</strong></span><Send size={16} aria-hidden="true" /></button>)}
      </>}
    </div>
  </section></div>, document.body);
}
