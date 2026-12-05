import {createPortal} from 'react-dom';
import {CallComposer} from './CallComposer';
import {PostSharing} from './PostSharing';
import {PlaceLink} from './MapPicker';
import {CallParticipation} from './CallParticipation';
import { PostControls } from "./PostControls";
import { useFormDraft } from "../sync/SyncProvider";
import { api } from "../sync/api";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Sparkles, Heart, MessageCircle, Share2, Plus, Clock, MapPin, 
  Send, Users, Coffee, Flame, Check, X, Camera, Trophy, Laugh,
  Filter, Calendar, ChevronRight
} from "lucide-react";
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
      <p className="text-xs opacity-60">Nereye, ne zaman gideceğini paylaş. Arkadaşlarınla veya yeni insanlarla buluş.</p>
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

      <label className="feed-visibility-filter"><Filter size={16} aria-hidden="true"/><span>Görünürlük</span><select aria-label="Akış görünürlüğü" value={activeFilter} onChange={e=>setActiveFilter(e.target.value as 'all'|'public'|'friends')}><option value="all">Tüm paylaşımlar</option><option value="friends">Arkadaşlara özel</option><option value="public">Herkese açık</option></select></label>

      {/* Feed Posts List */}
      <div className="space-y-5">
        {filteredPosts.map(post => {
          // 1. SPONTANEOUS VIBE AD CARD
          if (post.type === "ad" && post.adData) {
            const ad = post.adData;
            const isUserInterested = ad.interestedUsers.includes("Sen");

            return (
              <motion.div
                key={post.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                className="py-6 border-b border-white/10 space-y-4"
              >
                {/* Author & Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="feed-avatar" aria-hidden="true">{ad.author.slice(0,1).toLocaleUpperCase('tr-TR')}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{ad.author} · @{post.username}</span>

                      </div>
                      <span className="text-[10px] text-periwinkle/40">{post.timestamp}</span>
                    </div>
                  </div>


                </div>

                {/* Activity Text */}
                <p className="text-base text-periwinkle leading-relaxed">
                  {ad.activity}
                </p>

                {/* Location & Time info */}
                <div className="flex flex-wrap items-center gap-3 text-xs text-periwinkle/70">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-accent" />
                    <span>{ad.location}</span>
                  </div>
                  <span>•</span>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan" />
                    <span>{ad.timeframe}</span>
                  </div>
                  <span>•</span>
                  <div className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-purple-400" />
                    <span>{ad.lookingFor}</span>
                  </div>
                </div>

                {/* Attendees / Interested Avatars */}
                {ad.interestedUsers.length > 0 && (
                  <div className="flex items-center gap-2 pt-2 border-t border-white/5 text-xs text-periwinkle/60">
                    <span>Katılmak isteyenler:</span>
                    <span className="text-[11px] font-bold text-cyan">
                      {ad.interestedUsers.join(", ")}
                    </span>
                  </div>
                )}

                <p className="text-xs opacity-50">{post.audience==='friends'?'Arkadaşlara özel':'Herkese açık'}</p>
                <PostSharing post={post}/>
                {ad.point&&<PlaceLink point={ad.point}/>}
                <CallParticipation post={post} refresh={refresh}/>
                <PostControls post={post} refresh={refresh} />
                {/* Actions: "Ben de Gelirim! / Mesaj At" & Like */}
                <div className="flex items-center justify-between pt-2">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => handleLike(post.id)}
                      className={`flex items-center gap-1 text-xs font-bold transition-colors ${
                        post.likedByYou ? "text-pink-500" : "text-periwinkle/60 hover:text-white"
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${post.likedByYou ? "fill-pink-500" : ""}`} />
                      <span>{post.likes}</span>
                    </button>

                  </div>

                  <motion.button
                    whileHover={{ opacity: .85 }}
                    whileTap={{ opacity: .7 }}
                    onClick={() => handleInterested(ad)}
                    className={`py-2 px-3 rounded-md text-sm font-medium flex items-center gap-2 transition-colors ${
                      isUserInterested
                        ? "bg-white/5 text-periwinkle border border-white/15"
                        : "bg-accent text-navy-900"
                    }`}
                  >
                    {isUserInterested ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Send className="w-3.5 h-3.5" />}
                    <span>{isUserInterested ? "İlgileniyorsun" : "İlgileniyorum"}</span>
                  </motion.button>
                </div>
              </motion.div>
            );
          }

          if(post.type==='memory'&&post.memoryData){const mem=post.memoryData;return <article key={post.id} className="py-6 border-b border-white/10 space-y-4"><div className="flex justify-between gap-3 text-xs text-periwinkle/55"><span>{mem.squadName} · {mem.date}</span><span>Anı</span></div><h3 className="text-xl font-semibold">{mem.title}</h3>{mem.coverImage&&<img src={mem.coverImage} alt={mem.title} className="w-full aspect-video object-cover rounded-lg"/>}{mem.venue&&<p className="text-sm text-periwinkle/60">{mem.venue.startsWith('https://www.google.com/maps/')?<a href={mem.venue} target="_blank" rel="noreferrer" className="text-accent underline">Buluşma yeri ↗</a>:mem.venue}</p>}{mem.recap.notes&&<p className="text-sm whitespace-pre-wrap break-words">{mem.recap.notes}</p>}{mem.photos.length>1&&<div className="flex gap-2 overflow-x-auto">{mem.photos.slice(1).map((url,i)=><img key={i} src={url} alt={`${mem.title}, fotoğraf ${i+2}`} className="h-28 w-36 object-cover rounded-md shrink-0"/>)}</div>}<div className="flex items-center justify-between text-sm"><button aria-label="Anıyı beğen" aria-pressed={post.likedByYou} className={post.likedByYou?'text-accent':'text-periwinkle/60'} onClick={()=>handleLike(post.id)}>{post.likedByYou?'Beğendin':'Beğen'} · {post.likes}</button></div><PostSharing post={post}/><PostControls post={post} refresh={refresh}/></article>;}

          return null;
        })}
      </div>


      {hasMore && posts.length>0 && <button className="text-cyan w-full py-3" onClick={async()=>{const requestedFilter=activeFilter;try{const rows=await api<SocialFeedPost[]>(`/api/social?before=${posts.at(-1)?.cursor}&audience=${activeFilter}`);if(filterRef.current!==requestedFilter)return;pages.current++;setPosts(prev=>[...prev,...rows.filter(row=>!prev.some(p=>p.id===row.id))]);setHasMore(rows.length===30);}catch(e){setLoadError(e instanceof Error?e.message:'Daha fazla paylaşım yüklenemedi.');}}}>Daha fazla paylaşım yükle</button>}
      {showCreateAdModal&&createPortal(<CallComposer seed={pendingActivity} close={()=>{setShowCreateAdModal(false);setPendingActivity(null);}} published={()=>{setShowCreateAdModal(false);setPendingActivity(null);setActiveFilter('all');refresh();showToast('Çağrın yayında!');}}/>,document.body)}
    </div>
  );
};
