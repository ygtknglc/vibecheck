import {PhotoRequests} from './PhotoRequests';
import {MemoryPublishing} from './MemoryPublishing';
import {api} from '../sync/api';
import {useSyncManager} from '../sync/SyncProvider';
import { uploadPhoto } from "../lib/upload";
import { useFormDraft } from "../sync/SyncProvider";
import { useStoredState } from "../hooks/useStoredState";
import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Camera, Calendar, MapPin, Sparkles, Heart, Share2, 
  Plus, X, Trophy, Laugh, Star, Users, Check, Film
} from "lucide-react";
import { MemoryItem } from "../types";

export const MemoriesView: React.FC<{requestedMemoryId?:string|null;onRequestHandled?:()=>void}> = ({requestedMemoryId,onRequestHandled}) => {
  const manager=useSyncManager();
  const [deletePhotoConfirm,setDeletePhotoConfirm]=useState(false);
  const [deletingPhoto,setDeletingPhoto]=useState(false);
  const albumDraft = useFormDraft('memory-create', { title: '', squad: '', venue: '', date: '', notes: '' });
  const [albumOpen,setAlbumOpen] = useState<boolean|null>(null);
  const showAlbumForm=albumOpen ?? !!albumDraft.value.title;
  const [memories, setMemories] = useStoredState<MemoryItem[]>("memories", []);
  const [selectedMemory, setSelectedMemory] = useState<MemoryItem | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [uploadProgress,setUploadProgress] = useState<number|null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => { setSelectedMemory(previous => previous ? memories.find(memory => memory.id === previous.id) || null : null); }, [memories]);

  useEffect(()=>{if(requestedMemoryId){const found=memories.find(m=>m.id===requestedMemoryId);if(found){setSelectedMemory(found);onRequestHandled?.();}}},[requestedMemoryId,memories,onRequestHandled]);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
  };

  type UploadItem={id:string;file:File;status:'pending'|'uploading'|'saved'|'error';error?:string};
  const [uploadQueue,setUploadQueue]=useState<UploadItem[]>([]);const [queueMemory,setQueueMemory]=useState('');
  const handleAddPhoto = () => {
    if(!selectedMemory||uploadProgress!==null)return;const input=document.createElement('input');input.type='file';input.multiple=true;input.accept='image/jpeg,image/png,image/webp';
    input.onchange=()=>{const files=Array.from(input.files||[]);if(!files.length)return;if(files.length>20){showToast('Bir seferde en fazla 20 fotoğraf seç.');return;}if(files.some(f=>f.size>10*1024*1024||!['image/jpeg','image/png','image/webp'].includes(f.type))){showToast('Her fotoğraf JPEG, PNG veya WebP ve en fazla 10 MB olmalı.');return;}setQueueMemory(selectedMemory.id);setUploadQueue(files.map(file=>({id:crypto.randomUUID(),file,status:'pending'})));};input.click();
  };
  const uploadPhotos=async()=>{
    if(uploadProgress!==null)return;setUploadProgress(0);const memoryId=queueMemory;const pending=uploadQueue.filter(item=>item.status!=='saved');
    for(const item of pending){
      setUploadQueue(prev=>prev.map(p=>p.id===item.id?{...p,status:'uploading',error:undefined}:p));let url='';
      try{
        url=URL.createObjectURL(item.file);const image=new Image();image.src=url;await image.decode();if(Math.max(image.width,image.height)>30000)throw new Error('Fotoğraf boyutları çok büyük.');
        const canvas=document.createElement('canvas');const ratio=Math.min(1,2000/Math.max(image.width,image.height));canvas.width=Math.round(image.width*ratio);canvas.height=Math.round(image.height*ratio);const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Fotoğraf işlenemedi.');ctx.drawImage(image,0,0,canvas.width,canvas.height);
        const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Fotoğraf işlenemedi.')),'image/jpeg',.85));const uploaded=await uploadPhoto(blob,setUploadProgress);
        setMemories(prev=>prev.map(m=>m.id===memoryId?{...m,coverImage:m.coverImage||uploaded.url,photos:[...new Set([...m.photos,uploaded.url])]}:m));
        setUploadQueue(prev=>prev.map(p=>p.id===item.id?{...p,status:'saved'}:p));
      }catch(e){setUploadQueue(prev=>prev.map(p=>p.id===item.id?{...p,status:'error',error:e instanceof Error?e.message:'Yüklenemedi.'}:p));}
      finally{if(url)URL.revokeObjectURL(url);}
    }
    setUploadProgress(null);
  };

  return (
    <div className="space-y-6 pb-20">
      <PhotoRequests openMemory={id=>{const memory=memories.find(m=>m.id===id);if(memory)setSelectedMemory(memory);}}/>
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ y: -50, opacity: 0 }}
            animate={{ y: 20, opacity: 1 }}
            exit={{ y: -50, opacity: 0 }}
            className="fixed top-2 left-0 right-0 z-[250] flex justify-center pointer-events-none"
          >
            <div className="bg-navy-900/95 backdrop-blur-xl border border-cyan/40 px-5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 pointer-events-auto">
              <Check className="w-4 h-4 text-cyan" />
              <p className="text-xs font-bold text-white">{toastMessage}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-semibold text-white">Anılar</h2>
          <p className="text-xs text-periwinkle/60">Geçmiş buluşmaların ve fotoğrafların</p>
        </div>


      </div>

      <div className="memories-invite"><div className="memory-doodles" aria-hidden="true"><span><Camera size={30}/></span><span><Heart size={25}/></span><i>✦</i></div><div><p className="memory-handwriting">İyi ki çekmişiz!</p><p className="text-sm opacity-70 mb-4">Bulanık da olsa, kahkahası kalsın. O günden bir kare ekle.</p><button className="glow-button text-sm" aria-expanded={showAlbumForm} onClick={()=>setAlbumOpen(!showAlbumForm)}>{showAlbumForm?'Formu kapat':'Albüm oluştur'}</button></div></div>
      {showAlbumForm && <form className="organic-card p-5 space-y-3" onSubmit={e => {
        e.preventDefault(); const form = e.currentTarget; const data = new FormData(form);
        const memory: MemoryItem = { id: crypto.randomUUID(), squadId: '', squadName: String(data.get('squad')), title: String(data.get('title')), venue: String(data.get('venue')), date: String(data.get('date')), coverImage: '', photos: [], attendees: [], category: 'Buluşma', recap: { mvp: '', funniestMoment: '', vibeScore: '', notes: String(data.get('notes') || '') } };
        setMemories(prev => [memory, ...prev]); albumDraft.reset(); setAlbumOpen(false);
      }}>
        <h3 className="font-bold">Yeni anı albümü</h3>
        <input name="title" value={albumDraft.value.title} onChange={e => albumDraft.update({ ...albumDraft.value, title: e.target.value })} aria-label="Anı başlığı" placeholder="Anı başlığı" maxLength={100} required className="w-full rounded-xl p-3 bg-white/10" />
        <input name="squad" value={albumDraft.value.squad} onChange={e => albumDraft.update({ ...albumDraft.value, squad: e.target.value })} aria-label="Grup adı" placeholder="Grup adı" maxLength={80} required className="w-full rounded-xl p-3 bg-white/10" />
        <input name="venue" value={albumDraft.value.venue} onChange={e => albumDraft.update({ ...albumDraft.value, venue: e.target.value })} aria-label="Buluşma yeri" placeholder="Buluşma yeri" maxLength={150} required className="w-full rounded-xl p-3 bg-white/10" />
        <input name="date" value={albumDraft.value.date} onChange={e => albumDraft.update({ ...albumDraft.value, date: e.target.value })} aria-label="Buluşma tarihi" type="date" required className="w-full rounded-xl p-3 bg-white/10" />
        <textarea name="notes" value={albumDraft.value.notes} onChange={e => albumDraft.update({ ...albumDraft.value, notes: e.target.value })} aria-label="Anı notu" placeholder="Nasıl geçti?" maxLength={1000} className="w-full rounded-xl p-3 bg-white/10" />
        <button className="text-cyan">Albümü oluştur</button>
      </form>}
      {!memories.length && <p>Henüz anı albümün yok. Albüm oluşturup kendi fotoğraflarını ekleyebilirsin.</p>}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
        {memories.map(mem=><button key={mem.id} className="memory-tile text-left space-y-3" onClick={()=>{setSelectedMemory(mem);setActivePhotoIdx(0);}}>
          <div className="aspect-[4/3] bg-white/5 rounded-lg overflow-hidden">{mem.coverImage?<img src={mem.coverImage} alt={mem.title} className="w-full h-full object-cover"/>:<div className="memory-photo-empty"><Camera size={30}/><span>Bu günün ilk karesi senden olsun</span></div>}</div>
          <div className="flex justify-between text-xs text-periwinkle/55 gap-3"><span>{mem.squadName}</span><span>{mem.date}</span></div><h3 className="font-semibold text-lg">{mem.title}</h3><p className="text-sm text-periwinkle/60">{[mem.venue.startsWith('https://www.google.com/maps/')?'Haritada seçilen buluşma yeri':mem.venue,`${mem.photos.length} fotoğraf`].filter(Boolean).join(' · ')}</p>
        </button>)}
      </div>

      {/* FULL MEMORY & RECAP MODAL */}
      <AnimatePresence>
        {selectedMemory && (
          <motion.div data-app-dialog role="dialog" aria-modal="true" aria-label="Anı albümü" tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[150] bg-navy-950/85 backdrop-blur-2xl flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="w-full max-w-xl bg-navy-900 border border-white/15 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-white/10 flex items-center justify-between bg-white/5">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan bg-cyan/15 px-2 py-0.5 rounded-full border border-cyan/25">
                    {selectedMemory.squadName}
                  </span>
                  <h3 className="text-xl font-black text-white mt-1 leading-snug">{selectedMemory.title}</h3>
                  <div className="flex items-center gap-3 text-xs text-periwinkle/60 mt-0.5">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-cyan" />
                      {selectedMemory.date}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-accent" />
                      {selectedMemory.venue}
                    </span>
                  </div>
                </div>

                <button
                  data-dialog-close aria-label="Pencereyi kapat" onClick={() => {setSelectedMemory(null);setDeletePhotoConfirm(false);}}
                  className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-periwinkle"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-6 no-scrollbar">
                <MemoryPublishing key={selectedMemory.id} memoryId={selectedMemory.id}/>
                {/* 1. PHOTO GALLERY (Main Spotlight + Thumbnails) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-periwinkle/70 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-cyan" />
                      Fotoğraf Havuzu ({selectedMemory.photos.length})
                    </h4>
                    <button
                      disabled={uploadProgress!==null}
                      onClick={handleAddPhoto}
                      className="py-1 px-3 rounded-full bg-cyan/15 hover:bg-cyan/25 text-cyan border border-cyan/30 text-xs font-bold flex items-center gap-1 transition-all"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" />
                      <span>Fotoğraf Ekle</span>
                    </button>
                  </div>

                  {queueMemory===selectedMemory.id&&uploadQueue.length>0&&<section aria-label="Fotoğraf yükleme listesi" className="photo-upload-queue"><h5>{uploadQueue.length} fotoğraf seçildi · {uploadQueue.filter(p=>p.status==='saved').length} yüklendi</h5><ul>{uploadQueue.map(item=><li key={item.id}><span>{item.file.name}</span><small>{item.status==='saved'?'Yüklendi':item.status==='uploading'?'Yükleniyor…':item.status==='error'?item.error:'Hazır'}</small></li>)}</ul>{uploadQueue.some(p=>p.status!=='saved')&&<button disabled={uploadProgress!==null} className="text-accent" onClick={()=>void uploadPhotos()}>{uploadQueue.some(p=>p.status==='error')?'Başarısız fotoğrafları tekrar yükle':'Seçilen fotoğrafları yükle'}</button>}<button disabled={uploadProgress!==null} className="text-xs opacity-50" onClick={()=>setUploadQueue([])}>Listeyi kapat</button></section>}
                  {uploadProgress!==null&&<div role="status"><label>Fotoğraf yükleniyor: %{uploadProgress}<progress value={uploadProgress} max={100} className="w-full"/></label></div>}
                  {selectedMemory.photos.length>0&&<button disabled={deletingPhoto||uploadProgress!==null} className="text-xs text-red-200" onClick={()=>setDeletePhotoConfirm(true)}>Seçili fotoğrafı sil</button>}
                  {deletePhotoConfirm&&<div className="border border-red-300/20 rounded-lg p-3 text-sm space-y-3"><p>Fotoğraf bu hesaptaki tüm albümlerden ve Akış paylaşımlarından kalıcı olarak silinecek. Depolama kotası boşalacak. Bu işlem geri alınamaz.</p><button disabled={deletingPhoto} className="text-red-200 mr-4" onClick={async()=>{setDeletingPhoto(true);try{const removed=selectedMemory.photos[activePhotoIdx];const document=manager.get('memories',[]);await document.save();if(document.getSnapshot().dirty||document.getSnapshot().status!=='saved')throw new Error('Önce albüm kaydının tamamlanmasını bekle.');if(removed.startsWith('/api/media/')){await api(`${removed}/delete`,{});await document.refresh();}else{await api('/api/media/embedded/delete',{memoryId:selectedMemory.id,photo:removed});await document.refresh();}setActivePhotoIdx(0);setDeletePhotoConfirm(false);}catch(e){showToast(e instanceof Error?e.message:'Fotoğraf silinemedi.');}finally{setDeletingPhoto(false);}}}>{deletingPhoto?'Siliniyor…':'Kalıcı olarak sil'}</button><button disabled={deletingPhoto} onClick={()=>setDeletePhotoConfirm(false)}>Vazgeç</button></div>}
                  {/* Main Selected Photo in Polaroid Card Style */}
                  <div className="p-3 bg-white/5 rounded-3xl border border-white/10 shadow-lg">
                    <div className="aspect-[16/10] rounded-2xl overflow-hidden bg-navy-950 relative shadow-inner">
                      <img 
                        src={selectedMemory.photos[activePhotoIdx] || selectedMemory.coverImage || `https://api.dicebear.com/7.x/shapes/svg?seed=${selectedMemory.id}`} 
                        alt="Seçili anı fotoğrafı" 
                        className="w-full h-full object-cover" 
                      />
                      <div className="absolute bottom-2 right-2 bg-navy-950/80 backdrop-blur-md px-2 py-0.5 rounded-full text-[10px] font-bold text-periwinkle/70">
                        {selectedMemory.photos.length?activePhotoIdx + 1:0} / {selectedMemory.photos.length}
                      </div>
                    </div>
                  </div>

                  {/* Thumbnails row */}
                  <div className="flex gap-2 overflow-x-auto no-scrollbar py-1">
                    {selectedMemory.photos.map((photo, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                          activePhotoIdx === idx ? "border-cyan scale-105 shadow-md shadow-cyan/30" : "border-white/10 opacity-60 hover:opacity-100"
                        }`}
                      >
                        <img src={photo} alt="Anı fotoğrafı küçük görünümü" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>

              </div>

              {/* Modal Footer Actions */}
              <div className="p-4 bg-white/5 border-t border-white/10 flex items-center justify-between gap-3">
                <button
                  data-dialog-close aria-label="Pencereyi kapat" onClick={() => {setSelectedMemory(null);setDeletePhotoConfirm(false);}}
                  className="py-3 px-5 rounded-2xl bg-white/5 hover:bg-white/10 text-periwinkle text-xs font-bold"
                >
                  Kapat
                </button>


              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
