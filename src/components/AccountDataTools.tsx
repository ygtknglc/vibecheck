import { useState } from 'react';
import { useSyncManager } from '../sync/SyncProvider';

type Photo={id:string;mime:string;bytes:number;url:string};
export function AccountDataTools({userId}:{userId:number}) {
  const manager=useSyncManager();
  const [password,setPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const [deleting,setDeleting]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [photos,setPhotos]=useState<Photo[]>([]);
  const submit=async(action:'export'|'delete')=>{
    setBusy(true);setError('');setNotice('');
    try {
      if(action==='export'&&!await manager.flush())throw new Error('Kaydedilmemiş değişiklikleri önce kayıt panelinden çözün.');
      const response=await fetch(`/api/account/${action}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password,...(action==='delete'?{confirmation}:{})})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'İşlem tamamlanamadı.');
      setPassword('');
      if(action==='export'){
        const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
        const link=document.createElement('a');link.href=url;link.download='vibecheck-verilerim.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        setPhotos(data.photos||[]);setNotice('Veri dosyan indirildi. Fotoğraflarını aşağıdaki bağlantılardan ayrıca indirebilirsin.');
      } else {
        try {for(const storage of [localStorage,sessionStorage]){
          const prefixes=[`vibe-form:${userId}:`,`vibe-draft:${userId}:`,`vibe-mutations:${userId}:`,`vibe-sync:${userId}`];
          for(let i=storage.length-1;i>=0;i--){const key=storage.key(i);if(key&&prefixes.some(prefix=>key.startsWith(prefix)))storage.removeItem(key);}
        }
        } catch { /* Server deletion has committed even if browser storage is unavailable. */ }
        window.location.reload();
      }
    } catch(e){setError(e instanceof Error?e.message:'İşlem tamamlanamadı.');}finally{setBusy(false);}
  };
  return <details><summary className="font-bold cursor-pointer">Verilerim ve hesap silme</summary><div className="mt-4 space-y-4">
    <p className="text-sm opacity-70">Hesap bilgilerini, kayıtlarını, paylaşımlarını ve sana ait mesaj kayıtlarını JSON olarak indirebilirsin. Fotoğraflar ayrı indirilir. Gönderilmemiş form taslakları bu dosyaya dahil değildir.</p>
    <label className="block text-sm">İşlemi doğrulamak için mevcut şifren<input aria-label="Veri işlemleri için mevcut şifre" type="password" autoComplete="current-password" maxLength={128} value={password} onChange={e=>setPassword(e.target.value)} className="w-full bg-white/10 p-3 rounded-xl mt-2"/></label>
    <p className="text-xs opacity-60">Bu alandaki şifre taslak olarak cihazda saklanmaz.</p>
    {error&&<p role="alert" className="text-amber-200">{error}</p>}{notice&&<p role="status" className="text-cyan">{notice}</p>}
    <button disabled={busy||password.length<10} className="text-cyan disabled:opacity-40" onClick={()=>void submit('export')}>Verilerimi indir</button>
    {!!photos.length&&<details><summary>Fotoğraflarımı indir ({photos.length})</summary><ul className="text-sm space-y-2 mt-3">{photos.map((p,i)=><li key={p.id}><a href={p.url} download={`vibecheck-fotograf-${i+1}`} className="text-cyan underline">Fotoğraf {i+1} · {Math.ceil(p.bytes/1024)} KB</a></li>)}</ul></details>}
    {!deleting?<button className="block text-red-200" onClick={()=>setDeleting(true)}>Hesabımı silmek istiyorum</button>:<div className="border border-red-300/30 p-4 rounded-xl space-y-3">
      <p>Hesabın, kişisel kayıtların, fotoğrafların ve paylaşımların silinir; oturumların kapatılır. Gönderdiğin mesajların içeriği kaldırılır. Ortak geçmişte kimliksiz kayıtlar ve diğer kişilerin kendi yazdıkları kalabilir. Grup sahipliği kalan bir üyeye geçer; aktif plan yeniden kontrol için açılır.</p>
      <p className="text-sm">Bu işlem geri alınamaz. Önce verilerini ve fotoğraflarını indir. Eski yedekler anında değişmez; yedek saklama ve geri yükleme politikasına tabidir.</p>
      <label className="block text-sm">Onaylamak için HESABIMI SİL yaz<input aria-label="Hesap silme onayı" autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)} className="w-full bg-white/10 p-3 rounded-xl mt-2"/></label>
      <div className="flex gap-4"><button disabled={busy||password.length<10||confirmation!=='HESABIMI SİL'} className="text-red-200 disabled:opacity-40" onClick={()=>void submit('delete')}>Hesabımı kalıcı olarak sil</button><button disabled={busy} onClick={()=>{setDeleting(false);setConfirmation('');}}>Vazgeç</button></div>
    </div>}
  </div></details>;
}
