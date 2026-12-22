import type {ChatPlanning,PlaceOption} from '../lib/chatPlanning';
import { VibeSearch } from './VibeSearch';
import {PlanWizard} from './PlanWizard';
import {PlanContribution} from './PlanContribution';
import {ChatPlanCard} from './ChatPlanCard';
import type {GroupDestination} from '../lib/groupDestination';
import {GroupInfo} from './GroupInfo';
import {GroupAvatar} from './GroupAvatar';
import {createPortal} from 'react-dom';
import {Dices,MessageCircle,Plus,Search,X} from 'lucide-react';
import {EmptyState} from './EmptyState';
import {FriendRow,NewChat,useFriendChats} from './FriendChats';
import {previewText} from '../lib/eventMessage';
import { GroupChat } from './GroupChat';
import { PlaceLink, type MapPoint } from './MapPicker';
import { api } from "../sync/api";
import { useFormDraft } from "../sync/SyncProvider";
import { useEffect, useRef, useState } from 'react';
import type { Buddy, ChatMessage } from '../types';

type Member = { id: number; name: string };
type Slot = { start: number; end: number };
export type Group = {muted?:boolean;photoUrl?:string|null; hasOlderMessages?:boolean; unread?:number;lastActivity?:number;lastMessage?:{id:string;text:string;sender:string;timestamp:string;seq?:number}; plans?: { id:string;title:string;start:number;end:number;status:string;location?:MapPoint }[]; inviteExpires?:number; id: string; name: string; emoji: string; description: string; ownerId: number; members: Member[]; revision: number; state: {
  guided?:ChatPlanning;placeOptions?:PlaceOption[];
  quickPolls?: {id:string;title:string;authorId:number;responses:Record<string,'going'|'declined'>;plannedPlanId?:string}[];
  declinedIdeas?:number[];voteOutcome?:'all-declined';
  phase?: 'ideas'|'voting'|'time';
  meetingLocation?:MapPoint|null;
  planId?:string;
  votingDeadline?:number;
  planningMemberIds?:number[];
  confirmations?:Record<string,'going'|'declined'>;
  authorWins?:Record<string,number>;
  lastSelection?:{planId:string;authorId:number};
  ideas: { id: string; title: string; authorId: number; votes: number[]; location?: MapPoint }[];
  availability: Record<string, Slot[]>;
  messages: { seq?:number; id: string; senderId: number; sender: string; text: string; timestamp: string }[];
  locked: { version?:string; id?:string; title: string; start: number; end: number; location?: MapPoint } | null;
} };
export { api } from "../sync/api";
const inputClass = 'w-full rounded-xl bg-white/10 p-3 border border-white/10';
const activityText = (time:number) => new Date(time).toDateString()===new Date().toDateString()?new Date(time).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'}):new Date(time).toLocaleDateString('tr-TR',{day:'numeric',month:'short'});
const dateText = (value: number) => new Date(value).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
export function SquadsManager({ onOpenSoloBored, selectedSquadId, onClearSelectedSquadId,destination }: {
  destination?:{groupId:string;target:GroupDestination;nonce:number}|null; buddies?: Buddy[]; onOpenSoloBored?: () => void; selectedSquadId?: string | null; onClearSelectedSquadId?: () => void;
  squadChatMessages?: Record<string, ChatMessage[]>; onAddChatMessage?: (squadId: string, message: ChatMessage) => void;
}) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [selected, setSelected] = useState<string | null>(selectedSquadId || null);
  const [user, setUser] = useState<Member | null>(null);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [infoOpen,setInfoOpen]=useState(false);
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [searchOpen,setSearchOpen]=useState(false);
  const friends=useFriendChats();
  const [picking,setPicking]=useState(false);const [invited,setInvited]=useState<number[]>([]);
  const [nextOpen,setNextOpen]=useState(false);
  const [search, setSearch] = useState('');
  const handledDestination=useRef<number|null>(null);const [highlightPoll,setHighlightPoll]=useState<string|null>(null);
  const [contribution,setContribution]=useState<'idea'|'place'|'time'|null>(null);const [highlightPlan,setHighlightPlan]=useState(false);
  const [planOpen,setPlanOpen] = useState(false);
  useEffect(()=>{setContribution(null);setHighlightPlan(false);setPlanOpen(false);setInfoOpen(false);},[selected]);
  const [now, setNow] = useState(Date.now());
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const merge = (incoming: Group[]) => setGroups(current => [...incoming].sort((a,b)=>(b.lastActivity||0)-(a.lastActivity||0)).map(next => {
    const previous = current.find(g => g.id === next.id);
    return previous && previous.revision > next.revision ? previous : next;
  }));
  useEffect(() => {
    mounted.current = true;
    const load = async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        const [rows, account] = await Promise.all([api<Group[]>('/api/squads'), api<{ user: Member }>('/api/auth/me')]);
        if (mounted.current) { merge(rows); setUser(account.user); setLoadError(''); }
      } catch (e) { if (mounted.current) setLoadError(e instanceof Error ? e.message : 'Gruplar yüklenemedi.'); }
      finally { inFlight.current = false; if (mounted.current) setLoading(false); }
    };
    const join = new URLSearchParams(window.location.search).get('join');
    if (join) {
      api<Group>('/api/squads/join', { token: join }).then(g => {
        if (mounted.current) { setSelected(g.id); setNotice('Gruba katıldın.'); }
        const url = new URL(window.location.href); url.searchParams.delete('join'); history.replaceState(null, '', url);
      }).catch(e => { if (mounted.current) setError(e.message); }).finally(load);
    } else load();
    const committed = () => void load();
    window.addEventListener('mutation-committed', committed); window.addEventListener('online', committed); window.addEventListener('app-refresh', committed);
    const timer = setInterval(() => { if (!document.hidden) void load(); }, 30000);
    return () => { mounted.current = false; clearInterval(timer); window.removeEventListener('mutation-committed', committed); window.removeEventListener('online', committed); window.removeEventListener('app-refresh', committed); };
  }, []);
  useEffect(() => { if (selectedSquadId) setSelected(selectedSquadId); }, [selectedSquadId]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const createDraft = useFormDraft('group-create', { name: '', description: '' });
  const messageDraft = useFormDraft(`group-${selected || 'none'}-message`, { text: '' });
  const [creating, setCreating] = useState<boolean | null>(null);
  const showCreate = creating ?? (!!createDraft.value.name || !!createDraft.value.description);
  const nextGroup = groups.filter(g => g.state.locked && g.state.locked.end > now).sort((a,b) => a.state.locked!.start-b.state.locked!.start)[0];
  const group = groups.find(g => g.id === selected);
  useEffect(()=>{
    if(!destination||!group||group.id!==destination.groupId||handledDestination.current===destination.nonce)return;
    handledDestination.current=destination.nonce;const target=destination.target;
    if(target.kind==='poll'){if(group.state.quickPolls?.some(p=>p.id===target.id)){setPlanOpen(false);setHighlightPoll(target.id!);}else setNotice('Bu anket artık mevcut değil. Güncel sohbeti görüntülüyorsun.');}
    else if(target.kind==='message'){setPlanOpen(false);}
    else if((target.kind==='idea'&&!group.state.ideas.some(i=>i.id===target.id))||(target.kind==='plan'&&((target.id&&target.id!==group.state.planId)||(target.version&&target.version!==group.state.locked?.version)))){setNotice('Bu bildirim önceki bir plana ait. Grup bilgilerinden plan geçmişini görebilirsin.');}
    else {setPlanOpen(false);setHighlightPlan(true);requestAnimationFrame(()=>document.getElementById('chat-plan-card')?.scrollIntoView({block:'center',behavior:'smooth'}));}
  },[destination,group?.id,group?.revision]);

  const act = async (body: object, formKey?: string) => {
    if (busy) return;
    if (!group) return;
    setBusy(true); setError('');
    try {
      const payload=(body as any).action==='message'?body:{...body,planId:group.state.planId};
      const updated = await api<Group>(`/api/squads/${group.id}/action`, payload, formKey);
      setGroups(prev => prev.map(g => g.id === updated.id && g.revision <= updated.revision ? updated : g));
      return updated;
    } catch (e) { setError(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); throw e; }
    finally { setBusy(false); }
  };
  const feedback = <>{loadError && <div role="alert" className="rounded-xl bg-amber-500/10 p-3"><p>{loadError}</p><button onClick={() => window.dispatchEvent(new Event('app-refresh'))} className="text-cyan underline">Verileri tekrar yükle</button></div>}{error && <p role="alert" className="rounded-xl bg-red-500/15 p-4 text-red-200">{error}</p>}{notice && <p role="status" className="rounded-xl bg-cyan/10 p-3">{notice}</p>}</>;
  if (!group) return <div className="notebook groups-hub">
    {feedback}
    <button onClick={onOpenSoloBored} className="bored-hero"><span className="bored-sticker" aria-hidden="true"><Dices size={24}/></span><span className="min-w-0"><span className="bored-title">Yapacak bir şey bulamadım</span><span className="bored-description">Zarı at · Solo, duo ya da ekip</span></span><span aria-hidden="true" className="bored-arrow">→</span></button>
    <VibeSearch/>
    {nextGroup && <><button className="next-plan-compact" onClick={()=>setNextOpen(true)}><span className="text-xs opacity-60">Sıradaki buluşma</span><strong>{nextGroup.state.locked!.title}</strong><span className="text-xs">{dateText(nextGroup.state.locked!.start)} →</span></button>{nextOpen&&<div data-app-dialog role="dialog" aria-modal="true" aria-label="Sıradaki buluşma" tabIndex={-1} className="fixed inset-0 z-[150] bg-black/70 p-5 flex items-center justify-center"><div className="bg-navy-900 rounded-xl p-6 w-full max-w-md space-y-4"><button data-dialog-close aria-label="Pencereyi kapat" className="float-right" onClick={()=>setNextOpen(false)}><X/></button><p>{nextGroup.name}</p><h3 className="text-xl">{nextGroup.state.locked!.title}</h3><p>{dateText(nextGroup.state.locked!.start)}</p><p>{nextGroup.members.length} kişi</p>{nextGroup.state.locked!.location&&<PlaceLink point={nextGroup.state.locked!.location!}/>}<button className="glow-button" onClick={()=>{setNextOpen(false);setSelected(nextGroup.id);}}>Grup sohbetini aç</button></div></div>}</>}

    <section className="home-chats">
      <div className="chat-heading"><h2 className="social-heading">Sohbetler</h2><button aria-label="Sohbet ara" aria-expanded={searchOpen} onClick={()=>{setSearchOpen(!searchOpen);setSearch('');}} className="chat-tool"><Search size={18}/></button><button aria-label={showCreate?'Formu kapat':'Yeni sohbet'} aria-expanded={showCreate||picking} onClick={()=>showCreate?setCreating(false):setPicking(true)} className="chat-tool">{showCreate?<X size={18}/>:<Plus size={18}/>}</button></div>
      {picking&&createPortal(<NewChat friends={friends.friends} close={()=>setPicking(false)} newGroup={()=>{setInvited([]);setCreating(true);}}/>,document.body)}
      {searchOpen&&<input autoFocus aria-label="Sohbet adı" className="w-full border border-white/10 rounded-xl px-3 py-2" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Grup veya arkadaş ara…"/>}
    {showCreate && <form className="organic-card p-5 space-y-4" onSubmit={async e => {
      e.preventDefault(); const form = e.currentTarget;
      setBusy(true); setError('');
      try { const created = await api<Group>('/api/squads', {...Object.fromEntries(new FormData(form)), memberIds: invited.filter(id=>friends.friends.some(f=>f.id===id))}, createDraft.key); setGroups(prev => [created, ...prev]); setSelected(created.id); }
      catch (e) { setError(e instanceof Error ? e.message : 'Grup oluşturulamadı.'); }
      finally { setBusy(false); }
    }}>
      <h3 className="font-bold">Yeni grup</h3>
      <label className="block">Grup adı<input name="name" value={createDraft.value.name} onChange={e => createDraft.update({ ...createDraft.value, name: e.target.value })} required maxLength={80} className={inputClass} /></label>
      <label className="block">Açıklama<input name="description" value={createDraft.value.description} onChange={e => createDraft.update({ ...createDraft.value, description: e.target.value })} maxLength={300} className={inputClass} /></label>
      {friends.friends.length>0&&<fieldset className="friend-pick"><legend>Arkadaşlarını ekle</legend>{friends.friends.map(f=><label key={f.id}><input type="checkbox" aria-label={f.name} checked={invited.includes(f.id)} onChange={e=>setInvited(prev=>e.target.checked?[...prev,f.id]:prev.filter(id=>id!==f.id))}/><span className="feed-avatar" aria-hidden="true">{f.name.slice(0,1).toLocaleUpperCase('tr')}</span><span className="truncate">{f.name}</span></label>)}</fieldset>}
      <button disabled={busy || loading} className="glow-button w-full disabled:opacity-40">Grup oluştur</button>
    </form>}
    {loading && <p>Gruplar yükleniyor…</p>}
    {friends.error && <p role="alert" className="text-amber-200 text-sm">{friends.error}</p>}
    {!loading && !groups.length && !friends.chats.length && <EmptyState icon={<MessageCircle size={28} strokeWidth={1.5} />} title="Sohbetin boş" hint="Sağ üstteki + ile bir arkadaş ekle ya da grup kur." />}
    {/* Groups and friends in one list, most recent first. */}
    <div>{(()=>{
      const wanted=(name:string)=>name.toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr'));
      const rows=[...groups.filter(g=>wanted(g.name)).map(g=>({at:g.lastActivity||0,node:<button key={g.id} onClick={() => { setSelected(g.id); }} className="group-row" title={g.description || g.name}>
      <GroupAvatar group={g}/>
      <div className="flex-1 min-w-0"><div className="font-medium text-[15px] leading-5 truncate">{g.name}</div><p className="text-xs text-periwinkle/55 mt-1 truncate">{g.lastMessage ? `${g.lastMessage.sender}: ${previewText(g.lastMessage.text)}` : `${g.members.length} kişi · ${g.description||'Henüz mesaj yok'}`}</p></div><div className="shrink-0 text-right"><p className="text-[11px] text-periwinkle/40">{g.lastActivity?activityText(g.lastActivity):''}</p>{!!g.unread&&<span aria-label={`${g.unread} okunmamış mesaj`} className="unread-count">{g.unread}</span>}</div>
    </button>})),...friends.chats.filter(c=>wanted(c.name)).map(c=>({at:c.at,node:<FriendRow key={`friend-${c.id}`} chat={c} time={c.at?activityText(c.at):''}/>}))].sort((a,b)=>b.at-a.at);
      if(!rows.length&&(groups.length||friends.chats.length))return <p className="py-5 text-sm text-periwinkle/60">Bu adla bir sohbet bulunamadı.</p>;
      return rows.map(row=>row.node);
    })()}</div>
    </section>
  </div>;
  const hasPlan=!!group.state.locked||!!group.state.guided||group.state.ideas.length>0;
  const openPlanner=()=>{if(group.state.guided&&!group.state.locked){setContribution('idea');return;}if(group.state.locked){setContribution('idea');return;}setPlanOpen(true);};
  return <div className="group-workspace">
    <div className="group-heading"><button aria-label="Gruplara dön" onClick={()=>{setSelected(null);setNotice('');onClearSelectedSquadId?.();}} className="text-accent">←</button><button className="group-title-button" aria-label={`${group.name} grup bilgileri`} aria-haspopup="dialog" onClick={()=>setInfoOpen(true)}><GroupAvatar group={group}/><span><h2 className="group-title">{group.name}</h2><span className="text-xs opacity-55">{group.members.length} üye · Grup bilgileri</span></span></button></div>
    {feedback}
    <GroupChat highlightPoll={highlightPoll} active={!planOpen&&!contribution} key={group.id} group={group} userId={user?.id} busy={busy} openPlanner={openPlanner} planCard={hasPlan?<ChatPlanCard key={group.state.planId} group={group} userId={user?.id} busy={busy} act={act} highlight={highlightPlan} suggest={setContribution} edit={()=>setPlanOpen(true)}/>:null} planPoll={pollId=>act({action:'poll-to-plan',pollId,expectedRevision:group.revision}).then(()=>setPlanOpen(true))} openPollPlan={()=>{if(group.state.guided){setHighlightPlan(true);document.getElementById('chat-plan-card')?.scrollIntoView({block:'center'});}else setPlanOpen(true);}} votePoll={(pollId,response)=>act({action:'quick-poll-vote',pollId,response})} text={messageDraft.value.text} setText={text=>messageDraft.update({text})} send={()=>act({action:'message',text:messageDraft.value.text},messageDraft.key)} read={messageId=>setGroups(prev=>prev.map(g=>g.id===group.id?{...g,unread:g.state.messages.slice(g.state.messages.findIndex(m=>m.id===messageId)+1).filter(m=>m.senderId!==user?.id).length}:g))}/>
    {planOpen&&createPortal(<PlanWizard group={group} userId={user?.id} busy={busy} act={act} close={()=>{setPlanOpen(false);setError('');}} error={error}/>,document.body)}
    {contribution&&createPortal(<PlanContribution editLegacy={()=>{setContribution(null);setPlanOpen(true);}} mode={contribution} group={group} userId={user?.id} busy={busy} act={act} close={()=>{setContribution(null);setError('');}} error={error}/>,document.body)}
    {infoOpen&&<GroupInfo group={group} userId={user?.id} close={()=>setInfoOpen(false)} update={value=>{if(value)setGroups(prev=>prev.map(g=>g.id===value.id?value:g));else{setInfoOpen(false);setGroups(prev=>prev.filter(g=>g.id!==group.id));setSelected(null);onClearSelectedSquadId?.();}}}/>}
  </div>;
}
