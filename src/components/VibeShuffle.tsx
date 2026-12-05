import {useRef,useState} from 'react';
import {Dices,ArrowUpRight,Check,Sparkles} from 'lucide-react';
import {api} from '../sync/api';
import type {ActivityIdea} from './ActivityDiscovery';

export function VibeShuffle(){
  const [mode,setMode]=useState('Any');
  const [idea,setIdea]=useState<ActivityIdea|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  const generation=useRef(0);
  const roll=async()=>{
    const request=++generation.current;setBusy(true);setError('');setSaved(false);
    try{
      const ideas=await api<ActivityIdea[]>(`/api/activity-ideas?environment=${mode}&duration=any&budgetTier=${encodeURIComponent('$')}&company=duo&people=2`);
      if(request!==generation.current)return;
      const options=ideas.filter(i=>i.id!==idea?.id);
      const pool=options.length?options:ideas;
      setIdea(pool.length?pool[Math.floor(Math.random()*pool.length)]:null);
      if(!pool.length)setError('Bu modda fikir kalmadı. Başka bir mod deneyebilirsin.');
    }catch(e){if(request===generation.current)setError(e instanceof Error?e.message:'Zar takıldı. Bir daha deneyelim.');}
    finally{if(request===generation.current)setBusy(false);}
  };
  return <section className="vibe-shuffle" aria-label="Vibe zarı">
    <div className="shuffle-heading"><span><Sparkles size={14} aria-hidden="true"/> KÜÇÜK BİR SÜRPRİZ</span><span className="shuffle-ticket" aria-hidden="true">HADİ BAKALIM ↗</span></div>
    <div className="shuffle-main"><div><h3>{idea?idea.title:'Bugünün planını zar seçsin.'}</h3><p>{idea?`${idea.duration} · ${idea.cost}`:'Aynı şeyleri yapmaya kısa bir ara.'}</p></div><button className={`dice-button ${busy?'is-rolling':''}`} aria-label="Vibe zarını at" disabled={busy} onClick={()=>void roll()}><Dices size={29} aria-hidden="true"/></button></div>
    <div className="vibe-modes" aria-label="Etkinlik modu">{[['Any','✦ Sürpriz'],['Outdoor','↗ Dışarı çık'],['Indoor','⌂ Evde takıl']].map(([value,label])=><button key={value} disabled={busy} aria-pressed={mode===value} onClick={()=>{generation.current++;setMode(value);setIdea(null);setSaved(false);setError('');}}>{label}</button>)}</div>
    {error&&<p role="alert" className="shuffle-feedback">{error}</p>}
    {idea&&<div className="shuffle-result"><p>{idea.description}</p><button disabled={busy||saved} onClick={async()=>{setBusy(true);setError('');try{await api('/api/outings',{ideaId:idea.id});setSaved(true);}catch(e){setError(e instanceof Error?e.message:'Planına eklenemedi.');}finally{setBusy(false);}}}>{saved?<><Check size={15}/>Planına eklendi</>:<>Bunu yapacağım<ArrowUpRight size={15}/></>}</button>{saved&&<p role="status">Planın kaydedildi. Etkinlik fikirleri ekranında bulabilir, bitirince anıya dönüştürebilirsin.</p>}</div>}
  </section>;
}
