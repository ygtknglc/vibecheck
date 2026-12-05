import { MapPicker } from './MapPicker';
import { useFormDraft } from '../sync/SyncProvider';
import { useState } from 'react';
import type { LocationGem } from '../types';

interface Props { onClose: () => void; onAddLocation?: (gem: LocationGem) => void; locationGems: LocationGem[] }
const field = 'w-full border border-white/15 rounded-md bg-transparent p-3';
const categories = [{id:'all',label:'Tümü'},{id:'Nature',label:'Doğa ve parklar'},{id:'History',label:'Tarih ve kültür'}];
export function SmartRoutePlanner({onClose,onAddLocation,locationGems}:Props) {
  const draft = useFormDraft('route-point',{name:'',lat:'',lng:'',placeName:'',address:'',category:'Nature'});
  const [formOpen,setFormOpen] = useState(!!draft.value.name || !!draft.value.lat || !!draft.value.lng);
  const [category,setCategory] = useState('all');
  const [selected,setSelected] = useState<LocationGem[]>([]);
  const [route,setRoute] = useState<LocationGem[] | null>(null);
  const visible = locationGems.filter(g=>category==='all'||g.category===category);
  const toggle = (gem:LocationGem) => {setRoute(null);setSelected(prev=>prev.some(g=>g.id===gem.id)?prev.filter(g=>g.id!==gem.id):[...prev,gem]);};
  const arrange = () => {
    if(selected.length<2)return;
    const remaining=[...selected];const sorted=[remaining.shift()!];
    while(remaining.length){const last=sorted.at(-1)!;const distance=(g:LocationGem)=>Math.hypot(g.lat-last.lat,(g.lng-last.lng)*Math.cos(last.lat*Math.PI/180));remaining.sort((a,b)=>distance(a)-distance(b));sorted.push(remaining.shift()!);}
    setRoute(sorted);
  };
  const openMap = () => {
    if(!route || route.length<2)return;
    const point=(g:LocationGem)=>`${g.lat},${g.lng}`;
    const url=new URL('https://www.google.com/maps/dir/');url.searchParams.set('api','1');url.searchParams.set('origin',point(route[0]));url.searchParams.set('destination',point(route.at(-1)!));
    if(route.length>2)url.searchParams.set('waypoints',route.slice(1,-1).map(point).join('|'));
    window.open(url.toString(),'_blank','noopener,noreferrer');
  };
  return <section className="space-y-7 pb-8">
    <button onClick={onClose} className="text-sm text-periwinkle/60">← Etkinliklere dön</button>
    <div><h2 className="notebook-heading">Şehri keşfet</h2><p className="text-sm text-periwinkle/60 mt-3">Kaydettiğin yerlerden bir gezi planı oluştur.</p></div>
    <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4" aria-label="Yer kategorileri">{categories.map(c=><button key={c.id} aria-pressed={category===c.id} onClick={()=>setCategory(c.id)} className={`px-3 py-2 text-sm rounded-md ${category===c.id?'bg-white/10 text-periwinkle':'text-periwinkle/55'}`}>{c.label}</button>)}</div>
    <div>
      {!visible.length && <div className="py-6"><h3 className="font-medium">{locationGems.length?'Bu kategoride kayıtlı yer yok.':'Henüz bir yer eklemedin.'}</h3><p className="text-sm text-periwinkle/55 mt-2">Gitmek istediğin yerleri aşağıdan ekleyebilirsin.</p></div>}
      {visible.map(g=><div key={g.id} className="flex items-center gap-4 py-5 border-b border-white/10">{g.image_url && <img src={g.image_url} alt="" className="w-16 h-16 rounded-md object-cover"/>}<div className="flex-1 min-w-0"><h3 className="font-medium break-words">{g.name}</h3><p className="text-xs text-periwinkle/55 mt-1">{g.category==='Nature'?'Doğa ve parklar':'Tarih ve kültür'}</p><p className="text-sm text-periwinkle/65 mt-2 break-words">{g.description}</p></div><button aria-label={`${g.name}: ${selected.some(s=>s.id===g.id)?'rotadan çıkar':'rotaya ekle'}`} aria-pressed={selected.some(s=>s.id===g.id)} onClick={()=>toggle(g)} className="text-sm text-accent shrink-0">{selected.some(s=>s.id===g.id)?'Çıkar':'Rotaya ekle'}</button></div>)}
    </div>
    {onAddLocation && <details className="border-b border-white/10 pb-5" open={formOpen} onToggle={event=>setFormOpen(event.currentTarget.open)}><summary className="cursor-pointer text-sm font-medium">Yeni yer ekle</summary><form className="space-y-4 pt-4" onSubmit={e=>{e.preventDefault();if(!draft.value.lat||!draft.value.lng)return;const data=new FormData(e.currentTarget);onAddLocation({id:Date.now(),name:String(data.get('name')),description:'Kendi eklediğin nokta',image_url:'',category:data.get('category') as 'Nature'|'History',lat:Number(data.get('lat')),lng:Number(data.get('lng'))});draft.reset();}}>
      <label className="block text-sm">Yer adı<input name="name" required maxLength={100} value={draft.value.name} onChange={e=>draft.update({...draft.value,name:e.target.value})} className={`${field} mt-2`}/></label>
      <MapPicker value={draft.value.lat?{lat:Number(draft.value.lat),lng:Number(draft.value.lng),name:draft.value.placeName,address:draft.value.address}:null} onChange={point=>draft.update({...draft.value,lat:String(point.lat),lng:String(point.lng),placeName:point.name||'',address:point.address||''})}/>
      <input type="hidden" name="lat" value={draft.value.lat}/><input type="hidden" name="lng" value={draft.value.lng}/>
      <label className="block text-sm">Kategori<select name="category" value={draft.value.category} onChange={e=>draft.update({...draft.value,category:e.target.value})} className={`${field} mt-2 bg-navy-900`}><option value="Nature">Doğa ve parklar</option><option value="History">Tarih ve kültür</option></select></label><button disabled={!draft.value.lat||!draft.value.lng} className="glow-button text-sm disabled:opacity-40">Yeri kaydet</button>
    </form></details>}
    {selected.length>0 && <section className="border-t border-white/15 pt-5 space-y-4"><div className="flex flex-wrap justify-between items-center gap-3"><h3 className="font-medium">Rotan · {selected.length} yer</h3><button disabled={selected.length<2} onClick={arrange} className="glow-button text-sm disabled:opacity-40">Durakları sırala</button></div>{selected.length<2 && <p className="text-sm text-periwinkle/55">Rota için en az iki yer seç.</p>}{route && <><p className="text-xs text-periwinkle/60">İlk seçtiğin yerden kuş uçuşu yakınlığa göre sıralandı. Yol ve süre bilgilerini haritada görebilirsin.</p><ol className="divide-y divide-white/10">{route.map((g,i)=><li key={g.id} className="py-4 flex gap-4"><span className="text-periwinkle/45 tabular-nums">{String(i+1).padStart(2,'0')}</span><span>{g.name}</span></li>)}</ol><button onClick={openMap} className="text-accent text-sm">Google Maps’te aç ↗</button></>}</section>}
  </section>;
}
