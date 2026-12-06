import {useEffect,useState} from 'react';
import {MapPin} from 'lucide-react';
import {requestJSON} from '../lib/http';
import {useStoredState} from '../hooks/useStoredState';
import type {MapPoint} from './MapPicker';

export const quickIdeas=[['☕','Kahve'],['🍽️','Yemek'],['🎬','Film'],['🚶','Yürüyüş'],['🎲','Oyun gecesi'],['🎳','Bowling'],['🌅','Gün batımı'],['🍻','Bir şeyler içelim']];
export type Found={places:MapPoint[];label:string;spot:MapPoint};
type Reply={label:string;places:{name:string;address:string;lat:number;lon:number}[];spot:{name:string;lat:number;lon:number}};

/** Places that fit an idea. The first one (or the area centre) is what gets used if nobody picks. */
export function usePlaceSuggestions(title:string){
 const [prefs]=useStoredState('preferences',{city:'İstanbul'});const city=(prefs.city||'İstanbul').trim().slice(0,80)||'İstanbul';
 const [found,setFound]=useState<Found|null>(null);const [looking,setLooking]=useState(false);
 useEffect(()=>{const q=title.trim();if(!q){setFound(null);setLooking(false);return;}let live=true;setLooking(true);
  const t=setTimeout(()=>{void requestJSON<Reply>(`/api/ai/place-suggestions?${new URLSearchParams({q,area:city,city})}`,{},9000)
   .then(r=>{if(live)setFound({label:r.label,places:r.places.map(p=>({lat:p.lat,lng:p.lon,name:p.name,address:p.address})),spot:{lat:r.spot.lat,lng:r.spot.lon,name:r.spot.name,address:''}});})
   .catch(()=>{if(live)setFound({label:'',places:[],spot:{lat:41.0082,lng:28.9784,name:city,address:''}});})
   .finally(()=>{if(live)setLooking(false);});},350);
  return()=>{live=false;clearTimeout(t);};},[title,city]);
 return {found,looking,auto:found?(found.places[0]||found.spot):null};
}

export function PlaceList({found,looking,chosen,auto,onPick}:{found:Found|null;looking:boolean;chosen:MapPoint|null;auto:MapPoint|null;onPick:(p:MapPoint)=>void}){
 const same=(p:MapPoint)=>!!chosen&&Math.abs(p.lat-chosen.lat)<.00001&&Math.abs(p.lng-chosen.lng)<.00001;
 if(looking)return <p role="status" className="wz-note">Sana yakın yerlere bakıyorum…</p>;
 if(!found)return null;
 return <div className="wz-places" role="group" aria-label="Önerilen yerler">
  {found.places.map(p=><button type="button" key={`${p.lat}-${p.lng}`} className="wz-place" aria-pressed={same(p)||(!chosen&&p===auto)} onClick={()=>onPick(p)}><MapPin size={16} aria-hidden="true"/><span><strong>{p.name}</strong>{p.address&&<small>{p.address}</small>}</span></button>)}
  {!found.places.length&&<p className="wz-note">Yakında öneri bulamadım. {found.spot.name} için bir buluşma noktası seçeceğiz, istersen haritadan değiştir.</p>}
 </div>;
}
