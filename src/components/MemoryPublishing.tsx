import {useState} from 'react';
import {api} from '../sync/api';
import {useSyncManager} from '../sync/SyncProvider';
export function MemoryPublishing({memoryId}:{memoryId:string}){
 const manager=useSyncManager();const [confirm,setConfirm]=useState(false);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 const publish=async()=>{setBusy(true);setMessage('');try{const document=manager.get('memories',[]);await document.save();if(document.getSnapshot().dirty||document.getSnapshot().status!=='saved')throw new Error('Önce albümün kaydedilmesini veya kayıt çakışmasının çözülmesini bekle.');await api('/api/social/memories',{memoryId});setMessage('Anın Akış’ta paylaşıldı. Aynı albümü tekrar paylaşırsan mevcut gönderi güncellenir.');setConfirm(false);window.dispatchEvent(new Event('app-refresh'));}catch(e){setMessage(e instanceof Error?e.message:'Anı paylaşılamadı.');}finally{setBusy(false);}};
 return <section className="border border-white/15 rounded-lg p-4 text-sm space-y-3"><button disabled={busy} className="text-accent font-medium" onClick={()=>setConfirm(v=>!v)}>Akışta paylaş</button>{confirm&&<><p>Albümün başlığı, grup adı, yer bilgisi, notları ve fotoğrafları uygulamadaki diğer kullanıcılara görünecek. Katılımcı listesi paylaşılmaz.</p><button disabled={busy} onClick={()=>void publish()} className="glow-button text-sm">{busy?'Paylaşılıyor…':'Onayla ve paylaş'}</button><button disabled={busy} className="ml-3" onClick={()=>setConfirm(false)}>Vazgeç</button></>}{message&&<p role="status" className="text-periwinkle/70">{message}</p>}</section>;
}
