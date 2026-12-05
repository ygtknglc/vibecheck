import {useEffect,useState} from 'react';
import {Star,Clock} from 'lucide-react';
import {api} from '../sync/api';
import type {MapPoint} from './MapPicker';
type Data={recent:MapPoint[];favorites:MapPoint[]};
export function PlaceShortcuts({value,onChange}:{value:MapPoint|null;onChange:(point:MapPoint)=>void}){
 const [data,setData]=useState<Data>({recent:[],favorites:[]});const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;void api<Data>('/api/place-shortcuts').then(d=>{if(active)setData(d);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[]);
 const favorite=!!value&&data.favorites.some(p=>Math.abs(p.lat-value.lat)<0.00001&&Math.abs(p.lng-value.lng)<0.00001);
 return <div className="place-shortcuts space-y-3">{([['favorites','Favoriler'],['recent','Son kullanılanlar']] as const).map(([key,label])=><div key={key}><p className="text-xs opacity-60 flex gap-2 items-center">{key==='favorites'?<Star size={13}/>:<Clock size={13}/>} {label}</p><div className="flex flex-wrap gap-2 mt-2">{data[key].map(p=><button type="button" key={`${p.lat}-${p.lng}`} onClick={()=>onChange(p)} className="text-xs rounded-full px-3 py-2 border border-white/15">{p.name||`${p.lat.toFixed(3)}, ${p.lng.toFixed(3)}`}</button>)}{!data[key].length&&<span className="text-xs opacity-40">{key==='favorites'?'Sevdiğin yerleri yıldızla.':'Kaydettiğin buluşma yerleri burada görünür.'}</span>}</div></div>)}{value&&<button type="button" disabled={busy} aria-pressed={favorite} className="text-sm text-accent" onClick={async()=>{setBusy(true);setError('');try{setData(await api<Data>('/api/place-shortcuts/favorite',{point:value,favorite:!favorite}));}catch(e){setError(e instanceof Error?e.message:'Kaydedilemedi.');}finally{setBusy(false);}}}>{favorite?'★ Favorilerden çıkar':'☆ Favorilere ekle'}</button>}{error&&<p role="alert" className="text-xs text-amber-200">{error}</p>}</div>;
}
