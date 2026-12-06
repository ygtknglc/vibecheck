import {useEffect,useRef,useState} from 'react';
import {animate,motion,useMotionValue,useTransform} from 'motion/react';
import {Check,Dices,X} from 'lucide-react';
import {api} from '../sync/api';
import type {ActivityIdea} from './ActivityDiscovery';

/** A small swipe card for picking an idea inside a sheet: right or "Bu olsun" picks, left or "Geç" shows the next one. */
export function IdeaMiniDeck({groupSize=2,onPick,stay=false}:{groupSize?:number;stay?:boolean;onPick:(idea:ActivityIdea)=>void}){
 const [ideas,setIdeas]=useState<ActivityIdea[]>([]);const [at,setAt]=useState(0);const [busy,setBusy]=useState(true);const [error,setError]=useState('');const seq=useRef(0);
 const load=async()=>{const id=++seq.current;setBusy(true);setError('');
  try{const company=groupSize>2?'crowd':'duo';const rows=await api<ActivityIdea[]>(`/api/activity-ideas?environment=Any&duration=any&company=${company}&people=${company==='crowd'?Math.max(3,Math.min(12,groupSize)):2}&limit=many`);if(id===seq.current){setIdeas(rows.slice().sort(()=>Math.random()-.5));setAt(0);}}
  catch(e){if(id===seq.current)setError(e instanceof Error?e.message:'Öneriler yüklenemedi.');}
  finally{if(id===seq.current)setBusy(false);}};
 useEffect(()=>{void load();return()=>{seq.current++;};},[]);
 const idea=ideas[at];
 if(busy&&!idea)return <p role="status" className="wz-note">Sana göre fikirler hazırlanıyor…</p>;
 if(error)return <p role="alert" className="text-sm text-amber-200">{error}</p>;
 if(!idea)return <div className="mini-deck"><p className="wz-note">Hepsine baktın.</p><button type="button" className="wz-auto" onClick={()=>void load()}><Dices size={16} aria-hidden="true"/>Yeniden karıştır</button></div>;
 return <div className="mini-deck" role="group" aria-label="Fikir önerileri">
  <Card key={idea.id} idea={idea} left={ideas.length-at-1} onPick={()=>{onPick(idea);if(stay)setAt(at+1);}} onSkip={()=>setAt(at+1)}/>
 </div>;
}

function Card({idea,left,onPick,onSkip}:{idea:ActivityIdea;left:number;onPick:()=>void;onSkip:()=>void}){
 const x=useMotionValue(0);const rotate=useTransform(x,[-200,200],[-8,8]);const yes=useTransform(x,[20,100],[0,1]);const no=useTransform(x,[-100,-20],[1,0]);const gone=useRef(false);
 const fling=(pick:boolean)=>{if(gone.current)return;gone.current=true;void animate(x,pick?420:-420,{duration:.2,ease:'easeIn'}).then(pick?onPick:onSkip);};
 return <>
  <motion.article className="mini-card" style={{x,rotate,touchAction:'pan-y'}} drag="x" dragMomentum={false}
   onDragEnd={(_,i)=>{if(i.offset.x>80)fling(true);else if(i.offset.x<-80)fling(false);else void animate(x,0,{type:'spring',stiffness:420,damping:30});}}>
   <motion.span aria-hidden="true" style={{opacity:yes}} className="mini-stamp yes">Bu olsun</motion.span>
   <motion.span aria-hidden="true" style={{opacity:no}} className="mini-stamp no">Geç</motion.span>
   <h3>{idea.title}</h3>
   <p>{idea.description}</p>
   <div className="mini-meta"><span>{idea.duration}</span><span>{idea.budgetTier}</span><span>{idea.environment==='Outdoor'?'Dışarıda':idea.environment==='Indoor'?'İçeride':'Her yerde'}</span></div>
  </motion.article>
  <div className="mini-actions">
   <button type="button" className="mini-skip" onClick={()=>fling(false)}><X size={18} aria-hidden="true"/>Geç</button>
   <button type="button" className="mini-pick" onClick={()=>fling(true)}><Check size={18} aria-hidden="true"/>Bu olsun</button>
  </div>
  {left>0&&<p className="mini-left">{left} öneri daha var</p>}
 </>;
}
