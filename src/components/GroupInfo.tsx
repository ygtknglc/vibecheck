import {PhotoCropper} from './PhotoCropper';
import {useState} from 'react';
import {createPortal} from 'react-dom';
import {X,Camera,Link,ArrowUpRight} from 'lucide-react';
import {api} from '../sync/api';
import {uploadPhoto} from '../lib/upload';
import {shareText} from '../lib/sharing';
import {GroupAvatar} from './GroupAvatar';
import {GroupManagement} from './GroupManagement';
import {PlanHistory} from './PlanHistory';
import {OrganizerProfile} from './OrganizerProfile';
import type {Group} from './SquadsWorkspace';

export function GroupInfo({group,userId,close,update}:{group:Group;userId?:number;close:()=>void;update:(value:Group|null)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[progress,setProgress]=useState(0),[days,setDays]=useState(7),[person,setPerson]=useState<number|null>(null);
 const [cropFile,setCropFile]=useState<File|null>(null);
 const owner=group.ownerId===userId;
 const run=async(fn:()=>Promise<void>)=>{if(busy)return;setBusy(true);setError('');setNotice('');try{await fn();}catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');}finally{setBusy(false);}};
 return createPortal(<div data-app-dialog role="dialog" aria-modal="true" aria-label="Grup bilgileri" tabIndex={-1} className="group-info-backdrop" onClick={e=>{if(e.target===e.currentTarget&&!busy)close();}}><section className="group-info-sheet"><header><h2>Grup bilgileri</h2><button data-dialog-close aria-label="Grup bilgilerini kapat" onClick={close}><X size={20}/></button></header><div className="group-info-body">
  <div className="group-info-identity"><GroupAvatar group={group} large/><h3>{group.name}</h3><p>{group.description||'Birlikte yapılacak güzel şeyler için.'}</p><span>{group.members.length} üye</span></div>
  {error&&<p role="alert" className="text-sm text-amber-200">{error}</p>}{notice&&<p role="status" className="text-sm text-accent">{notice}</p>}
  <div className="group-photo-actions"><label className={`group-photo-picker ${busy?'is-busy':''}`}><Camera size={16}/>Fotoğrafı değiştir<input aria-label="Grup fotoğrafı seç" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)setError('20 MB altında JPEG, PNG veya WebP seç.');else setCropFile(file);}}}/></label>{group.photoUrl&&<button disabled={busy} onClick={()=>void run(async()=>{update(await api<Group>(`/api/squads/${group.id}/photo`,{mediaId:null,expectedRevision:group.revision}));})}>Fotoğrafı kaldır</button>}</div>
  {cropFile&&<PhotoCropper file={cropFile} busy={busy} cancel={()=>setCropFile(null)} save={blob=>run(async()=>{setProgress(0);const uploaded=await uploadPhoto(blob,setProgress);update(await api<Group>(`/api/squads/${group.id}/photo`,{mediaId:uploaded.id,expectedRevision:group.revision}));setCropFile(null);setNotice('Grup fotoğrafı güncellendi.');})}/>}
  <button disabled={busy} className="group-mute-button" aria-pressed={!!group.muted} onClick={()=>void run(async()=>{update(await api<Group>(`/api/squads/${group.id}/mute`,{muted:!group.muted}));})}>{group.muted?'Grup bildirimlerini aç':'Grup bildirimlerini sessize al'}</button><p className="text-xs opacity-50">Sessize alma yalnızca senin bu gruptan alacağın yeni bildirimleri durdurur.</p>
  {busy&&<p role="status" className="text-xs opacity-60">İşlem sürüyor{progress>0?` · %${progress}`:'…'}</p>}
  <p className="text-xs opacity-50">Fotoğraf tüm grup üyelerine görünür. Kadrajı kaydetmeden önce ayarlayabilirsin.</p>
  <section className="group-info-members"><h3>Üyeler</h3>{group.members.map(member=><button key={member.id} className="member-profile-button" onClick={()=>setPerson(member.id)}><span>{member.name}<small>{member.id===group.ownerId?'Grup sahibi':'Üye'}{member.id===userId?' · Sen':''}</small></span><ArrowUpRight size={16}/></button>)}</section>
  <section className="group-invite"><h3>Birini gruba çağır</h3>{owner?<><p className="text-xs opacity-60">Bağlantıya sahip kişiler gruba katılabilir.</p><button disabled={busy} className="glow-button" onClick={()=>void run(async()=>{const invitation=await api<{token:string}>(`/api/squads/${group.id}/invite`,{});const url=new URL(window.location.origin);url.searchParams.set('join',invitation.token);await shareText(group.name,url.toString());setNotice('Paylaşım açıldı veya bağlantı kopyalandı.');})}><Link size={16}/>Davet bağlantısını paylaş</button><details><summary>Davet ayarları</summary><label className="block mt-3 text-sm">Yeni davetin süresi<select aria-label="Davet süresi" value={days} onChange={e=>setDays(Number(e.target.value))} className="w-full bg-navy-800 p-3 mt-2 rounded-xl"><option value={1}>1 gün</option><option value={7}>7 gün</option><option value={30}>30 gün</option></select></label><p className="text-xs opacity-60 my-3">Geçerlilik: {group.inviteExpires?new Date(group.inviteExpires).toLocaleString('tr-TR'):'Belirtilmedi'}</p><button disabled={busy} className="text-accent text-sm" onClick={()=>void run(async()=>{await api(`/api/squads/${group.id}/invite`,{rotate:true,days});update(await api<Group>(`/api/squads/${group.id}`));setNotice('Eski bağlantı iptal edildi. Yeni bağlantıyı paylaşabilirsin.');})}>Eski bağlantıyı iptal et ve yenile</button></details></>:<p className="text-sm opacity-60">Davet bağlantısını grup sahibinden isteyebilirsin.</p>}</section>
  <PlanHistory group={group}/><GroupManagement group={group} userId={userId} update={update}/>
 </div></section>{person!==null&&<OrganizerProfile id={person} close={()=>setPerson(null)} label="Üye profili"/>}</div>,document.body);
}
