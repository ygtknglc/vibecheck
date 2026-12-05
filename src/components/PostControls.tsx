import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { api } from '../sync/api';
import { useFormDraft } from '../sync/SyncProvider';
import type { SocialFeedPost } from '../types';
const dateInput=(value:number)=>new Date(value-new Date(value).getTimezoneOffset()*60000).toISOString().slice(0,16);
export function PostControls({post,refresh}:{post:SocialFeedPost;refresh():void}){
  const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  const ad=post.adData||{activity:post.memoryData?.title||'',tag:post.memoryData?.category||'',location:post.memoryData?.venue||'',timeframe:post.memoryData?.date||'',lookingFor:''};const edit=useFormDraft(`edit-post-${post.id}`,{activity:ad.activity,tag:ad.tag,location:ad.location,timeframe:ad.timeframe,lookingFor:ad.lookingFor,expires:dateInput(post.expiresAt||Date.now()+86400000),audience:post.audience||"public",revision:String(post.revision||0)});
  const act=async(url:string,body:object,key?:string)=>{setBusy(true);setError('');setMessage('');try{await api(url,body,key);refresh();setMessage('İşlem kaydedildi.');return true;}catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');return false;}finally{setBusy(false);}};

  return <details className="card-more text-sm"><summary aria-label="Paylaşım seçenekleri" title="Paylaşım seçenekleri" className="card-icon"><MoreHorizontal size={19}/></summary><div className="card-menu space-y-4">
    {error&&<p role="alert" className="text-amber-200">{error}</p>}{message&&<p role="status">{message}</p>}
    <p className="text-xs opacity-60">Paylaşım bitişi: {post.expiresAt?new Date(post.expiresAt).toLocaleString('tr-TR'):'Belirtilmedi'}</p>
    {post.owned?<>
      {post.type==='ad'&&<details><summary className="cursor-pointer">Paylaşımı düzenle</summary><form className="space-y-2 mt-2" onSubmit={e=>{e.preventDefault();void act(`/api/social/${post.id}/manage`,{action:'edit',expectedRevision:Number(edit.value.revision),...edit.value,expiresAt:new Date(edit.value.expires).getTime()});}}>
        {(['activity','tag','location','timeframe','lookingFor'] as const).map(key=><label key={key} className="block">{({activity:'Etkinlik',tag:'Kategori',location:'Konum',timeframe:'Buluşma zamanı',lookingFor:'Aranan kişi'})[key]}<input required maxLength={key==='activity'?1000:100} value={edit.value[key]} onChange={e=>edit.update({...edit.value,[key]:e.target.value})} className="w-full bg-white/10 rounded-xl p-2"/></label>)}
        <label className="block">Görünürlük<select value={edit.value.audience||post.audience||"public"} onChange={e=>edit.update({...edit.value,audience:e.target.value as "friends"|"public"})} className="bg-navy-900 p-2"><option value="friends">Arkadaşlarım</option><option value="public">Herkese açık</option></select></label>
        <label className="block">Yayından kalkış<input type="datetime-local" required value={edit.value.expires} onChange={e=>edit.update({...edit.value,expires:e.target.value})} className="w-full bg-white/10 rounded-xl p-2"/></label><button disabled={busy} className="text-cyan">Kaydet</button><button type="button" className="ml-4 underline" onClick={()=>edit.update({...edit.value,...ad,expires:dateInput(post.expiresAt!),revision:String(post.revision)})}>Güncel sürümü al</button>
      </form></details>}
      <button disabled={busy} className="text-red-200" onClick={()=>void act(`/api/social/${post.id}/manage`,{action:'delete',expectedRevision:post.revision})}>Paylaşımı kaldır (arşivden geri alınabilir)</button>
    </>:<div className="space-y-3"><button disabled={busy} className="text-red-200" onClick={()=>void act('/api/social/block',{userId:post.authorId,blocked:true})}>Bu kullanıcıyı sosyal akışta engelle</button><form onSubmit={e=>{e.preventDefault();void act(`/api/social/${post.id}/report`,{reason:new FormData(e.currentTarget).get('reason')}).then(ok=>{if(ok)setMessage('İçerik bildirimin inceleme için kaydedildi.');});}} className="flex gap-2"><input name="reason" required maxLength={500} placeholder="İçerik bildirim nedeni" aria-label="İçerik bildirim nedeni" className="w-full bg-white/10 rounded-xl p-2"/><button disabled={busy}>Bildir</button></form></div>}

  </div></details>;
}
export function SocialArchive({refresh}:{refresh():void}){
  const [posts,setPosts]=useState<SocialFeedPost[]>([]);const [error,setError]=useState('');
  const load=async()=>{try{const mine=await api<SocialFeedPost[]>('/api/social/mine');setPosts(mine);setError('');}catch(e){setError(e instanceof Error?e.message:'Arşiv yüklenemedi.');}};
  const act=async(url:string,body:object)=>{try{await api(url,body);await load();refresh();}catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');}};
  return <details className="organic-card p-4" onToggle={e=>{if(e.currentTarget.open)void load();}}><summary className="font-bold cursor-pointer">Paylaşımlarım</summary><div className="space-y-3 mt-3">{error&&<p role="alert">{error}</p>}{posts.map(post=><div key={post.id} className="bg-white/5 p-3 rounded-xl"><p>{post.adData?.activity||post.memoryData?.title}</p><p className="text-xs opacity-60">{post.deletedAt?'Kaldırıldı':(post.expiresAt||0)<Date.now()?'Süresi doldu':'Yayında'}</p>{post.moderationRemoved&&<p className="text-amber-200">İnceleme sonucunda kaldırıldı.</p>}{post.deletedAt&&!post.moderationRemoved&&<button className="text-cyan" onClick={()=>void act(`/api/social/${post.id}/manage`,{action:'restore',expectedRevision:post.revision})}>Paylaşımı geri al</button>}<PostControls post={post} refresh={()=>{void load();refresh();}}/></div>)}</div></details>;
}
