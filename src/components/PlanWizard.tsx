import {useState,type ReactNode} from 'react';
import {X,Check,ChevronDown,Send,Search,Wand2,Sparkles} from 'lucide-react';
import {IdeaMiniDeck} from './IdeaMiniDeck';
import {PlaceList,quickIdeas,usePlaceSuggestions} from './PlaceSuggestions';
import {useFormDraft} from '../sync/SyncProvider';
import {MapPicker,type MapPoint} from './MapPicker';
import {PlaceShortcuts} from './PlaceShortcuts';
import {TimeChoices} from './TimeChoices';
import {validSlots,type PlanSlot} from '../lib/chatPlanning';
import type {Group} from './SquadsWorkspace';

const quick=quickIdeas;
const waits=[['5','5 dk'],['30','30 dk'],['120','2 saat'],['360','6 saat']];

function Row({open,done,label,summary,onToggle,children}:{open:boolean;done:boolean;label:string;summary:string;onToggle:()=>void;children:ReactNode}){
 return <section className="wz-row" data-open={open} data-done={done}>
  <button type="button" className="wz-row-head" aria-expanded={open} onClick={onToggle}>
   <span className="wz-check" aria-hidden="true">{done?<Check size={14} strokeWidth={3}/>:null}</span>
   <span className="wz-row-text"><span className="wz-row-label">{label}</span>{summary&&!open&&<span className="wz-row-summary">{summary}</span>}</span>
   <ChevronDown size={18} className="wz-chevron" aria-hidden="true"/>
  </button>
  {open&&<div className="wz-row-body">{children}</div>}
 </section>;
}

export function PlanWizard({group,userId,busy,act,close,error}:{group:Group;userId?:number;busy:boolean;act:(body:object,key?:string)=>Promise<unknown>;close:()=>void;error:string}){
 const initial=group.state.availability[String(userId)]?.[0];const place=group.state.meetingLocation||group.state.ideas.find(i=>i.location)?.location;
 const draft=useFormDraft(`chat-plan-${group.id}-${group.state.planId}`,{title:group.state.ideas[0]?.title||'',start:initial?String(initial.start):'',end:initial?String(initial.end):'',lat:place?String(place.lat):'',lng:place?String(place.lng):'',name:place?.name||'',address:place?.address||'',minutes:'30'});
 const value=draft.value;
 const slots:PlanSlot[]=value.start?[{start:Number(value.start),end:Number(value.end)}]:[];
 const {found,looking,auto}=usePlaceSuggestions(value.title);
 const chosenPoint:MapPoint|null=value.lat?{lat:Number(value.lat),lng:Number(value.lng),name:value.name,address:value.address}:null;
 const point=chosenPoint||auto;
 const hasTitle=!!value.title.trim(),hasTime=validSlots(slots),hasPlace=!!point&&!!point.name?.trim();
 const firstOpen=!hasTitle?'what':!hasTime?'when':'where';
 const [open,setChosen]=useState(firstOpen);const [ideasOpen,setIdeasOpen]=useState(false);
 const toggle=(id:string)=>setChosen(open===id?'':id);
 const advance=(next:string)=>setChosen(next);
 const ready=hasTitle&&hasTime&&hasPlace&&!looking;
 const when=hasTime?new Date(slots[0].start).toLocaleString('tr-TR',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 const setPlace=(p:MapPoint)=>draft.update({...value,lat:String(p.lat),lng:String(p.lng),name:p.name||'',address:p.address||''});
 const clearPlace=()=>draft.update({...value,lat:'',lng:'',name:'',address:''});
 const submit=()=>void act({action:'publish-plan',expectedRevision:group.revision,title:value.title.trim(),intervals:slots,location:point,collectMinutes:Number(value.minutes)},draft.key).then(()=>{draft.reset();close();}).catch(()=>{});
 return <div data-app-dialog role="dialog" aria-modal="true" aria-label="Plan oluşturma" tabIndex={-1} className="plan-dialog">
  <section className="plan-dialog-sheet plan-wizard">
   <header className="plan-dialog-header"><div><h2 className="wz-title">Yeni plan</h2><p className="wz-sub">Üç şey söyle, gerisini arkadaşların halleder.</p></div><button data-dialog-close aria-label="Plan panelini kapat" disabled={busy} onClick={close}><X size={20}/></button></header>
   <div className="plan-dialog-body wz-body">
    {error&&<p role="alert" className="text-sm text-amber-200">{error}</p>}
    <Row open={open==='what'} done={hasTitle} label="Bir şey mi arıyorsun?" summary={value.title} onToggle={()=>toggle('what')}>
     <label className="wz-search"><Search size={18} aria-hidden="true"/><input autoFocus aria-label="Etkinlik fikri" placeholder="Kahve, film, yürüyüş…" maxLength={150} value={value.title} onChange={e=>draft.update({...value,title:e.target.value})} onKeyDown={e=>{if(e.key==='Enter'&&value.title.trim()){e.preventDefault();advance(hasTime?'where':'when');}}}/></label>
     <button type="button" className="wz-suggest" aria-expanded={ideasOpen} onClick={()=>setIdeasOpen(!ideasOpen)}><Sparkles size={17} aria-hidden="true"/>{ideasOpen?'Önerileri gizle':'Öneri yap'}</button>
     {ideasOpen&&<IdeaMiniDeck groupSize={group.members.length} onPick={idea=>{draft.update({...value,title:idea.title});setIdeasOpen(false);advance(hasTime?'where':'when');}}/>}
     <div className="wz-chips" role="group" aria-label="Hızlı fikirler">{quick.filter(([,label])=>!value.title.trim()||label.toLocaleLowerCase('tr').includes(value.title.trim().toLocaleLowerCase('tr'))||value.title===label).map(([emoji,label])=><button type="button" key={label} className="wz-chip" aria-pressed={value.title===label} onClick={()=>{draft.update({...value,title:label});advance(hasTime?'where':'when');}}><span aria-hidden="true">{emoji}</span>{label}</button>)}</div>
     {hasTitle&&<button type="button" className="wz-next" onClick={()=>advance(hasTime?'where':'when')}>“{value.title.trim().slice(0,24)}” olsun</button>}
    </Row>
    <Row open={open==='when'} done={hasTime} label="Ne zaman?" summary={when} onToggle={()=>toggle('when')}>
     <TimeChoices value={slots} onChange={rows=>{draft.update({...value,start:String(rows[0].start),end:String(rows[0].end)});}}/>
     {hasTime&&<button type="button" className="wz-next" onClick={()=>advance(hasPlace?'':'where')}>Tamam</button>}
    </Row>
    <Row open={open==='where'} done={hasPlace} label="Nerede buluşalım?" summary={point?.name?`${point.name}${chosenPoint?'':' · öneri'}`:''} onToggle={()=>toggle('where')}>
     <PlaceList found={found} looking={looking} chosen={chosenPoint} auto={auto} onPick={setPlace}/>
     {chosenPoint&&<button type="button" className="wz-auto" onClick={clearPlace}><Wand2 size={16} aria-hidden="true"/>Sen seç</button>}
     <details className="wz-map"><summary>Haritadan kendim seçeyim</summary><MapPicker value={chosenPoint} onChange={setPlace}/><PlaceShortcuts value={chosenPoint} onChange={setPlace}/></details>
     <button type="button" className="wz-next" onClick={()=>advance('')}>Tamam</button>
    </Row>
    <div className="wz-wait"><span id="wz-wait-label">Arkadaşlara fikir vermeleri için süre</span><div className="collection-pills" role="group" aria-labelledby="wz-wait-label">{waits.map(([id,label])=><button type="button" key={id} aria-pressed={value.minutes===id} onClick={()=>draft.update({...value,minutes:id})}>{label}</button>)}</div></div>
   </div>
   <footer className="wizard-footer wz-footer">
    <button type="button" disabled={busy||!ready} className="glow-button wz-send" onClick={submit}><Send size={17}/>{busy?'Gönderiliyor…':'Sohbete gönder'}</button>
    {!ready&&<p className="wz-hint" role="status">{!hasTitle?'Önce ne yapmak istediğini yaz.':!hasTime?'Bir zaman seç.':'Yer önerileri hazırlanıyor…'}</p>}
   </footer>
  </section>
 </div>;
}
