import {notificationDestination,type GroupDestination} from '../lib/groupDestination';
import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { api } from '../sync/api';
type Item = { source?:string;kind:string;id:number;title:string;created_at:number;read_at:number|null;squad_id:string|null };
export function NotificationCenter({ openGroup }: { openGroup(id:string,target:GroupDestination):void }) {
  const [open,setOpen] = useState(false); const [items,setItems] = useState<Item[]>([]); const [unread,setUnread] = useState(0); const [error,setError] = useState('');
  const load = async () => { try { const data = await api<{items:Item[];unread:number}>('/api/notifications'); setItems(data.items); setUnread(data.unread); setError(''); } catch(e) { setError(e instanceof Error ? e.message : 'Bildirimler yüklenemedi.'); } };
  useEffect(() => { void load(); const timer = setInterval(() => { if (!document.hidden) void load(); },15000); const refresh = () => void load(); window.addEventListener('mutation-committed',refresh);window.addEventListener('app-refresh',refresh); return () => { clearInterval(timer); window.removeEventListener('mutation-committed',refresh);window.removeEventListener('app-refresh',refresh); }; },[]);
  return <div className="relative">
    <button aria-label={`Bildirimler, ${unread} okunmamış`} aria-expanded={open} onClick={() => { setOpen(!open); void load(); }} className="w-10 h-10 rounded-full bg-white/5 relative grid place-items-center"><Bell className="w-5 h-5" />{unread>0 && <span className="absolute -top-1 -right-1 rounded-full bg-cyan text-navy-900 text-xs px-1">{unread>99?'99+':unread}</span>}</button>
    {open && <section aria-label="Bildirimler" className="fixed right-4 top-[4.25rem] z-[195] w-[min(calc(100vw-2rem),380px)] bg-navy-900 border border-white/20 rounded-2xl p-4 shadow-2xl max-h-[70vh] overflow-auto space-y-3">
      <div className="flex justify-between"><h2 className="font-bold">Bildirimler</h2><button aria-label="Bildirimleri kapat" onClick={() => setOpen(false)}>✕</button></div>
      {error && <p role="alert">{error}</p>}{!items.length && <p>Henüz bildirim yok.</p>}
      {unread>0 && <button className="text-cyan text-sm" onClick={async () => { try { await api('/api/notifications/read',{all:true}); await load(); } catch(e) { setError(e instanceof Error?e.message:'İşlem tamamlanamadı.'); } }}>Tümünü okundu işaretle</button>}
      {items.map(item => <button key={item.id} className={`w-full text-left p-3 rounded-xl ${item.read_at?'bg-white/5':'bg-cyan/10'}`} onClick={async () => {
        try { await api('/api/notifications/read',{id:item.id}); await load(); if(item.squad_id){openGroup(item.squad_id,notificationDestination(item));setOpen(false);}else if(item.kind==='friend'||item.kind==='message'){window.dispatchEvent(new CustomEvent('open-connections',{detail:{tab:item.kind==='message'?'messages':'people'}}));setOpen(false);}else if(item.kind==='event'||item.kind==='participation'){window.dispatchEvent(new Event(item.kind==='event'?'open-events':'open-feed'));setOpen(false);} } catch(e){setError(e instanceof Error?e.message:'Bildirim açılamadı.');}
      }}><span className="block text-sm">{item.title}</span><span className="text-xs opacity-60">{new Date(item.created_at).toLocaleString('tr-TR')}</span></button>)}
      <p className="text-xs opacity-50">Yaklaşan plan hatırlatmaları uygulama açıkken kontrol edilir.</p>
    </section>}
  </div>;
}
