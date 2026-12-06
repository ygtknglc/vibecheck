import {createPortal} from 'react-dom';
import {CallComposer} from './CallComposer';
import {EmptyState} from './EmptyState';
import {PostSharing} from './PostSharing';
import {PlaceLink} from './MapPicker';
import {CallParticipation} from './CallParticipation';
import { PostControls } from "./PostControls";
import { useFormDraft } from "../sync/SyncProvider";
import { api } from "../sync/api";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Sparkles, Heart, MessageCircle, Share2, Plus, Clock, MapPin, Send, Users, Coffee, Flame, Check, X, Camera, Trophy, Laugh, Filter, Calendar, ChevronRight, Lock, Globe } from 'lucide-react';
import { SocialFeedPost, SpontaneousVibeAd, MemoryItem } from "../types";

interface SocialFeedViewProps {
  seedActivity?:string|null;onSeedConsumed?:()=>void;
  onSendMessageToBuddy?: (buddyName: string, text: string) => void;
  onOpenSquadChat?: (squadId: string) => void;
}

export const SocialFeedView: React.FC<SocialFeedViewProps> = ({ 
  seedActivity,onSeedConsumed,
  onSendMessageToBuddy,
  onOpenSquadChat 
}) => {
  const [posts, setPosts] = useState<SocialFeedPost[]>([]);
  const [activeFilter, setActiveFilter] = useState<"all" | "public" | "friends">("all");
  const [showCreateAdModal, setShowCreateAdModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [pendingActivity,setPendingActivity]=useState<string|null>(null);
  useEffect(()=>{if(seedActivity){setPendingActivity(seedActivity);setShowCreateAdModal(true);onSeedConsumed?.();}},[seedActivity]);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const filterRef=useRef(activeFilter);filterRef.current=activeFilter;
  const pages=useRef(1);
  const [hasMore,setHasMore] = useState(true);
  const refresh = () => window.dispatchEvent(new Event('app-refresh'));
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let cancelled = false;pages.current=1;setPosts([]);setHasMore(false);
    const load = () => api<SocialFeedPost[]>(`/api/social?audience=${activeFilter}`).then(data => { if (!cancelled) { setPosts(data); setHasMore(data.length===30); setLoadError(''); } }).catch(e => { if (!cancelled) setLoadError(e.message); });
    const committed = () => { pages.current=1; void load(); }; window.addEventListener('mutation-committed', committed); window.addEventListener('online', committed); window.addEventListener('app-refresh', committed);
    void load(); const timer = setInterval(() => { if (!document.hidden && pages.current===1) void load(); }, 5000);
    return () => { cancelled = true; clearInterval(timer); window.removeEventListener('mutation-committed', committed); window.removeEventListener('online', committed); window.removeEventListener('app-refresh', committed); };
  }, [activeFilter]);
  const react = async (id: string, type: string) => {
    if (busy) return;
    setBusy(true);
    try { await api<SocialFeedPost[]>(`/api/social/${id}/reaction`, { type });refresh(); }
    catch (e) { showToast(e instanceof Error ? e.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  const handleLike = (id: string) => void react(id, 'like');
  const handleInterested = (ad: SpontaneousVibeAd) => void react(ad.id, 'interested');

  const filteredPosts = posts;

  return (
    <div className="space-y-6 pb-24">
      {loadError && <div role="alert"><p>{loadError}</p><button onClick={() => window.dispatchEvent(new Event("app-refresh"))} className="text-cyan underline">Verileri tekrar yükle</button></div>}
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-[200] max-w-sm w-full px-4"
          >
            <div className="bg-cyan text-navy-950 px-4 py-3 rounded-2xl shadow-2xl font-bold text-xs flex items-center justify-between border-2 border-white/20">
              <span>{toastMessage}</span>
              <button onClick={() => setToastMessage(null)} className="ml-2">
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header & Create Ad Button */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="social-heading">Akış</h2>
          <p className="text-xs text-periwinkle/60">Bir plan paylaş veya birine katıl.</p>
        </div>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setShowCreateAdModal(true)}
          className="glow-button text-sm flex items-center gap-2"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Çağrı Aç</span>
        </motion.button>
      </div>

      <div className="feed-filter" role="group" aria-label="Akış görünürlüğü">{([['all','Tümü'],['friends','Arkadaşlar'],['public','Herkese açık']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={activeFilter===id} onClick={()=>setActiveFilter(id)}>{label}</button>)}</div>

      {/* Feed Posts List */}
      <div className="space-y-5">
        {filteredPosts.map(post => {
          // 1. SPONTANEOUS VIBE AD CARD
          if (post.type === "ad" && post.adData) {
            const ad = post.adData;
            const isUserInterested = ad.interestedUsers.includes("Sen");

            return (
              <motion.article
                key={post.id}
                data-testid="feed-post"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="post-card"
              >
                <div className="flex items-center gap-3">
                  <span className="feed-avatar" aria-hidden="true">{ad.author.slice(0,1).toLocaleUpperCase('tr-TR')}</span>
                  <div className="min-w-0">
                    <p className="font-bold text-white text-sm truncate">{ad.author} · @{post.username}</p>
                    <p className="text-[11px] text-periwinkle/45 flex items-center gap-1">{post.audience==='friends'?<Lock size={11} aria-hidden="true"/>:<Globe size={11} aria-hidden="true"/>}<span>{post.audience==='friends'?'Arkadaşlara özel':'Herkese açık'}, {post.timestamp}</span></p>
                  </div>
                </div>

                <p className="post-text">{ad.activity}</p>

                <ul className="post-facts">
                  <li><MapPin size={15} aria-hidden="true"/>{ad.point?<PlaceLink point={ad.point}/>:<span>{ad.location}</span>}</li>
                  <li><Clock size={15} aria-hidden="true"/><span>{ad.timeframe}</span></li>
                  <li><Users size={15} aria-hidden="true"/><span>{ad.lookingFor}</span></li>
                </ul>

                {ad.interestedUsers.length > 0 && (
                  <p className="text-xs text-periwinkle/60">Katılmak isteyenler: <strong>{ad.interestedUsers.join(", ")}</strong></p>
                )}

                <CallParticipation post={post} refresh={refresh}/>

                <div className="card-actions">
                  <button onClick={() => handleInterested(ad)} className={`card-primary quiet${isUserInterested ? " is-on" : ""}`}>
                    {isUserInterested && <Check size={16} aria-hidden="true"/>}
                    <span>{isUserInterested ? "İlgileniyorsun" : "İlgileniyorum"}</span>
                  </button>
                  <button aria-label={`Beğen, ${post.likes} beğeni`} aria-pressed={post.likedByYou} onClick={() => handleLike(post.id)} className={`card-icon with-count${post.likedByYou ? " text-pink-400" : ""}`}>
                    <Heart size={18} className={post.likedByYou ? "fill-pink-400" : ""} />{post.likes > 0 && <span>{post.likes}</span>}
                  </button>
                  <PostSharing post={post}/>
                  <PostControls post={post} refresh={refresh} />
                </div>
              </motion.article>
            );
          }

          if(post.type==='memory'&&post.memoryData){const mem=post.memoryData;return <article key={post.id} data-testid="feed-post" className="post-card"><div className="flex justify-between gap-3 text-xs text-periwinkle/55"><span>{mem.squadName} · {mem.date}</span><span>Anı</span></div><h3 className="text-xl font-semibold">{mem.title}</h3>{mem.coverImage&&<img src={mem.coverImage} alt={mem.title} className="w-full aspect-video object-cover rounded-lg"/>}{mem.venue&&<p className="text-sm text-periwinkle/60">{mem.venue.startsWith('https://www.google.com/maps/')?<a href={mem.venue} target="_blank" rel="noreferrer" className="text-accent underline">Buluşma yeri ↗</a>:mem.venue}</p>}{mem.recap.notes&&<p className="text-sm whitespace-pre-wrap break-words">{mem.recap.notes}</p>}{mem.photos.length>1&&<div className="flex gap-2 overflow-x-auto">{mem.photos.slice(1).map((url,i)=><img key={i} src={url} alt={`${mem.title}, fotoğraf ${i+2}`} className="h-28 w-36 object-cover rounded-md shrink-0"/>)}</div>}<div className="flex items-center justify-between text-sm"><button aria-label="Anıyı beğen" aria-pressed={post.likedByYou} className={post.likedByYou?'text-accent':'text-periwinkle/60'} onClick={()=>handleLike(post.id)}>{post.likedByYou?'Beğendin':'Beğen'} · {post.likes}</button></div><div className="card-actions"><PostSharing post={post}/><PostControls post={post} refresh={refresh}/></div></article>;}

          return null;
        })}
      </div>
      {!filteredPosts.length && <EmptyState icon={<Flame size={28} strokeWidth={1.5} />} title={activeFilter === 'all' ? 'Akış sessiz' : 'Bu filtrede paylaşım yok'} hint={activeFilter === 'all' ? 'İlk çağrıyı sen aç, arkadaşların katılsın.' : 'Filtreyi değiştir ya da yeni bir çağrı aç.'} />}

      {hasMore && posts.length>0 && <button className="text-cyan w-full py-3" onClick={async()=>{const requestedFilter=activeFilter;try{const rows=await api<SocialFeedPost[]>(`/api/social?before=${posts.at(-1)?.cursor}&audience=${activeFilter}`);if(filterRef.current!==requestedFilter)return;pages.current++;setPosts(prev=>[...prev,...rows.filter(row=>!prev.some(p=>p.id===row.id))]);setHasMore(rows.length===30);}catch(e){setLoadError(e instanceof Error?e.message:'Daha fazla paylaşım yüklenemedi.');}}}>Daha fazla paylaşım yükle</button>}
      {showCreateAdModal&&createPortal(<CallComposer seed={pendingActivity} close={()=>{setShowCreateAdModal(false);setPendingActivity(null);}} published={()=>{setShowCreateAdModal(false);setPendingActivity(null);setActiveFilter('all');refresh();showToast('Çağrın yayında!');}}/>,document.body)}
    </div>
  );
};
