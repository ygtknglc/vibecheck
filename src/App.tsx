import type {GroupDestination} from './lib/groupDestination';
import {ProfileOverview} from './components/ProfileOverview';
import { PlanCreator } from './components/linkle/PlanCreator';
import { MyPlans } from './components/linkle/MyPlans';
import { planSeed, type PlanSeed } from './lib/linkPlan';
import {ConnectionsCenter} from './components/ConnectionsCenter';
import {EventsCatalog} from './components/EventsCatalog';
import { MapPicker, PlaceLink } from './components/MapPicker';
import { NotificationCenter } from "./components/NotificationCenter";
import { api, apiDelete } from "./sync/api";
import { useFormDraft, useSyncManager } from "./sync/SyncProvider";
import { shareText } from "./lib/sharing";
import { LocationPicker } from "./components/LocationPicker";
import { useStoredState } from "./hooks/useStoredState";
import { useState, useEffect, lazy, Suspense } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Home, Users, Sparkles, MapPin, Search, Share2,
  Heart, ArrowRight, Settings, Coffee, Users2, X,
  Smile, Globe, Bookmark, Calendar, Music, Gamepad2,
  Mic2, BookOpen, Check, Flame, Camera, Ticket,
  Send
} from "lucide-react";
import { VibeAd, FeedItem, Buddy, FriendRequest, SavedItem, CommunityEvent, LocationGem, ChatMessage } from "./types";

import { SquadsManager } from "./components/SquadsWorkspace";
const MemoriesView=lazy(()=>import("./components/MemoriesView").then(module=>({default:module.MemoriesView})));
const SmartRoutePlanner=lazy(()=>import("./components/SmartRoutePlanner").then(module=>({default:module.SmartRoutePlanner})));
const SocialFeedView=lazy(()=>import("./components/SocialFeedView").then(module=>({default:module.SocialFeedView})));
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

const AccountSettings=lazy(()=>import("./components/AccountSettings").then(module=>({default:module.AccountSettings})));

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type Tab = "squads" | "feed" | "events" | "memories" | "profile";
type Step = "budget" | "ideas" | "myplans" | "start" | "group" | "environment";

export default function App() {
  const [ideaSeed,setIdeaSeed]=useState<PlanSeed&{id:number}>();
  const [callSeed,setCallSeed]=useState<string|null>(null);
  const [eventsMode,setEventsMode]=useState<"catalog"|"legacy">("catalog");
  const [requestedMemoryId,setRequestedMemoryId]=useState<string|null>(null);
  const openMemory=(id:string)=>{setRequestedMemoryId(id);setActiveTab("memories");};
  const syncManager = useSyncManager();
  const eventDraft = useFormDraft('event-create', { title: '', date: '', time: '', location: '', price: '',lat:'',lng:'',placeName:'',placeAddress:'' });
  const [eventFormOpen,setEventFormOpen] = useState<boolean|null>(null);
  const [editingEventId,setEditingEventId] = useState<number|null>(null);
  const [eventDeleteId,setEventDeleteId] = useState<number|null>(null);
  const [showArchivedEvents,setShowArchivedEvents] = useState(false);
  const showEventForm=eventFormOpen ?? !!eventDraft.value.title;
  const [settingsOpen,setSettingsOpen]=useState(false);
  useEffect(()=>{const close=()=>setSettingsOpen(false);window.addEventListener("open-connections",close);return()=>window.removeEventListener("open-connections",close);},[]);
  const [account, setAccount] = useState<{ name: string; email: string; username?:string } | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("squads");
  const [socialTab, setSocialTab] = useState<"feed" | "buddies">("feed");
  const [step, setStep] = useState<Step>("start");
  const [groupSize, setGroupSize] = useState<string>("Solo");
  const [environment, setEnvironment] = useState<string>("Any");
  const [ads, setAds] = useState<VibeAd[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [buddies, setBuddies] = useState<Buddy[]>([]);
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [preferences, setPreferences] = useStoredState("preferences", { city: "İstanbul" });
  const [realSquads, setRealSquads] = useState<{ id: string; name: string; emoji: string; members: unknown[] }[]>([]);
  const [events, setEvents] = useStoredState<CommunityEvent[]>("events", []);
  const [eventSearch, setEventSearch] = useState("");
  const [isPlanning, setIsPlanning] = useState(false);
  const [planningStep, setPlanningStep] = useState<"categories" | "selection" | "route">("categories");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [routeBasket, setRouteBasket] = useState<LocationGem[]>([]);
  const [locationGems, setLocationGems] = useStoredState<LocationGem[]>("locations", []);
  const [isPostingAd, setIsPostingAd] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => { const refresh = () => { void api<{user:{name:string;email:string}}>('/api/auth/me').then(data=>setAccount(data.user)); }; window.addEventListener('profile-updated',refresh); return()=>window.removeEventListener('profile-updated',refresh); }, []);

  useEffect(()=>{const events=()=>{setActiveTab('events');setEventsMode('catalog');};const feed=()=>setActiveTab('feed');window.addEventListener('open-events',events);window.addEventListener('open-feed',feed);return()=>{window.removeEventListener('open-events',events);window.removeEventListener('open-feed',feed);};},[]);
  useEffect(() => {
    const open = () => setActiveTab('memories'); window.addEventListener('open-memories',open);
    return () => window.removeEventListener('open-memories',open);
  }, []);

  useEffect(() => {
    const onError = (event: Event) => setToast((event as CustomEvent<string>).detail);
    window.addEventListener("storage-error", onError);
    return () => window.removeEventListener("storage-error", onError);
  }, []);

  // Squad Chat & Event to Squad Sharing state
  const [groupDestination,setGroupDestination]=useState<{groupId:string;target:GroupDestination;nonce:number}|null>(null);
  const [selectedSquadIdForChat, setSelectedSquadIdForChat] = useState<string | null>(null);
  const [squadChatMessages, setSquadChatMessages] = useStoredState<Record<string, ChatMessage[]>>("chat", {
    "sq-1": [
      {
        id: "m1",
        sender: "Alex",
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex",
        text: "Bu hafta sonu kesin toplanıyoruz değil mi gençler? Evde patladım!",
        timestamp: "18:24"
      },
      {
        id: "m2",
        sender: "Sarah",
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah",
        text: "Aynen yaa! Kim plan başlatıyor? Hadi hemen organize olalım ",
        timestamp: "18:26"
      },
      {
        id: "m3",
        sender: "Alex",
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex",
        text: "Hafta sonu planı başlatan var! Kimler geliyor?",
        timestamp: "18:27",
        isPlanCard: true
      }
    ]
  });
  const [eventToSendToSquad, setEventToSendToSquad] = useState<CommunityEvent | null>(null);
  const [showSendModal, setShowSendModal] = useState(false);

  const handleAddChatMessage = (squadId: string, message: ChatMessage) => {
    setSquadChatMessages(prev => ({
      ...prev,
      [squadId]: [...(prev[squadId] || []), message]
    }));
  };

  const handleSendEventToSquad = async (squadId: string, squadName: string) => {
    if (!eventToSendToSquad) return;
    try {
      await api(`/api/squads/${squadId}/action`, { action: 'message', text: `${eventToSendToSquad.title} — ${eventToSendToSquad.date} ${eventToSendToSquad.time} — ${eventToSendToSquad.location}${eventToSendToSquad.point ? `\n${eventToSendToSquad.point.name||'Buluşma yeri'}${eventToSendToSquad.point.address?` — ${eventToSendToSquad.point.address}`:''}\nhttps://www.google.com/maps/search/?api=1&query=${eventToSendToSquad.point.lat},${eventToSendToSquad.point.lng}` : ''}` });
      setSelectedSquadIdForChat(squadId); setActiveTab('squads'); setStep('start'); setShowSendModal(false);
      setToast(`${squadName} grubuna gönderildi.`);
    } catch (error) { setToast(error instanceof Error ? error.message : 'Gönderilemedi.'); }
  };

  useEffect(() => {
    if (!showSendModal) return;
    fetch('/api/squads').then(async response => {
      const data = await response.json(); if (!response.ok) throw new Error(data.error); setRealSquads(data);
    }).catch(error => setToast(error.message));
  }, [showSendModal]);

  useEffect(() => {
    fetch("/api/auth/me").then(r => r.json()).then(data => setAccount(data.user)).catch(() => {});
    fetchAds();
    fetchFeed();
    fetchBuddies();
    fetchRequests();
    fetchSavedItems();
    

  }, []);

  useEffect(() => {
    const committed = (event: Event) => {
      const operation = (event as CustomEvent).detail;
      if (operation?.url?.startsWith('/api/saved')) void fetchSavedItems();
      if (eventToSendToSquad && operation?.body?.text === `${eventToSendToSquad.title} — ${eventToSendToSquad.date} ${eventToSendToSquad.time} — ${eventToSendToSquad.location}${eventToSendToSquad.point ? `\n${eventToSendToSquad.point.name||'Buluşma yeri'}${eventToSendToSquad.point.address?` — ${eventToSendToSquad.point.address}`:''}\nhttps://www.google.com/maps/search/?api=1&query=${eventToSendToSquad.point.lat},${eventToSendToSquad.point.lng}` : ''}`) setShowSendModal(false);
    };
    window.addEventListener('mutation-committed', committed);
    return () => window.removeEventListener('mutation-committed', committed);
  }, [eventToSendToSquad]);

  const fetchSavedItems = async () => {
    try {
      const data = await api<SavedItem[]>("/api/saved");
      setSavedItems(data);
    } catch (e) { console.error(e); setToast("Veriler yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."); }
  };

  const fetchAds = async () => {
    try {
      const data = await api<VibeAd[]>("/api/ads");
      setAds(data);
    } catch (e) { console.error(e); setToast("Veriler yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."); }
  };

  const fetchFeed = async () => {
    try {
      const data = await api<FeedItem[]>("/api/feed");
      setFeed(data);
    } catch (e) { console.error(e); setToast("Veriler yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."); }
  };

  const fetchBuddies = async () => {
    try {
      const data = await api<Buddy[]>("/api/buddies");
      setBuddies(data);
    } catch (e) { console.error(e); setToast("Veriler yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."); }
  };

  const fetchRequests = async () => {
    try {
      const data = await api<FriendRequest[]>("/api/requests");
      setRequests(data);
    } catch (e) { console.error(e); setToast("Veriler yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."); }
  };

  const handleStart = () => {
    setGroupSize("");
    setEnvironment("");
    setStep("group");
  };

  const handleGroupSelect = async (size: string) => {
    setGroupSize(size);
    // Brief delay to show selection highlight
    await new Promise(resolve => setTimeout(resolve, 400)); 
    setStep("environment");
  };

  const handleEnvironmentSelect = async (env: string) => {
    setEnvironment(env);
    await new Promise(resolve => setTimeout(resolve, 400));
    setStep("budget");
  };

  const handleBudgetSelect = (budget?: "$" | "$$" | "$$$") => {
    setIdeaSeed({ id: Date.now(), ...planSeed(groupSize, environment, budget) });
    setStep("ideas");
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories(prev => 
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const addToBasket = (gem: LocationGem) => {
    if (!routeBasket.find(g => g.id === gem.id)) {
      setRouteBasket([...routeBasket, gem]);
    }
  };

  const removeFromBasket = (gemId: number) => {
    setRouteBasket(routeBasket.filter(g => g.id !== gemId));
  };

  const generateSmartRoute = () => {
    // Mock sorting logic: sort by ID to simulate a "path"
    const sorted = [...routeBasket].sort((a, b) => a.id - b.id);
    setRouteBasket(sorted);
    setPlanningStep("route");
  };

  const postAd = async (activity: string, lookingFor: string) => {
    try {
      await api('/api/ads', { activity, looking_for: lookingFor });
      fetchAds();
      setIsPostingAd(false);
    } catch (e) { console.error(e); setToast("Veriler yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin."); }
  };

  return (
    <div className="min-h-screen relative pb-24">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 20, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="fixed top-0 left-0 right-0 z-[200] flex justify-center pointer-events-none"
          >
            <div className="bg-navy-900/90 backdrop-blur-xl border border-accent/30 px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 pointer-events-auto">
              <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
                <Check className="w-4 h-4 text-accent" />
              </div>
              <p className="text-sm font-bold text-periwinkle">{toast}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="vibe-bg" />
      <header className="app-header flex justify-between items-center z-[60] relative">
        <h1 className="text-xl font-extrabold tracking-tight">VibeCheck<span className="text-accent ml-1">.</span></h1>
        <div className="flex items-center gap-3">
          <NotificationCenter openGroup={(id,target) => { setGroupDestination({groupId:id,target,nonce:Date.now()}); setSelectedSquadIdForChat(id); setActiveTab('squads'); setStep('start'); }} />
          <ConnectionsCenter />
          <button aria-label="Ayarlar" aria-haspopup="dialog" onClick={()=>setSettingsOpen(true)} className="grid place-items-center"><Settings size={19}/></button>
        </div>
      </header>

      {settingsOpen&&<div data-app-dialog role="dialog" aria-modal="true" aria-label="Ayarlar" tabIndex={-1} className="settings-backdrop"><section className="settings-sheet"><header><h2>Ayarlar</h2><button data-dialog-close aria-label="Ayarları kapat" onClick={()=>setSettingsOpen(false)}><X size={20}/></button></header><div className="settings-body"><Suspense fallback={<p>Yükleniyor…</p>}>              <div className="space-y-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-periwinkle/40 px-2">Tercihler</h3>
                <LocationPicker value={preferences.city} onChange={city => setPreferences({ ...preferences, city })} />

              </div>

              <AccountSettings />
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-widest text-periwinkle/40 px-2">Hesap</h3>
                <div className="w-full p-4 organic-card flex items-center justify-between group">
                  <div className="flex items-center gap-3">
                    <Globe className="w-5 h-5 text-periwinkle/40" />
                    <span className="font-bold">Arayüz dili</span>
                  </div>
                  <span className="text-sm text-periwinkle/40">Türkçe</span>
                </div>
                <button onClick={async () => {
                  try {
                    if (!await syncManager.flush()) throw new Error('Kaydedilmemiş değişiklikler var. Üstteki kayıt durumundan tekrar deneyin veya sürüm çakışmasını çözün.');
                    const response = await fetch('/api/auth/logout', { method: 'POST' });
                    if (!response.ok) throw new Error('Çıkış yapılamadı.');
                    window.location.reload();
                  } catch (error) { setToast(error instanceof Error ? error.message : 'Çıkış yapılamadı.'); }
                }} className="w-full p-4 organic-card flex items-center justify-between text-red-400 border-red-400/10">
                  <div className="flex items-center gap-3">
                    <X className="w-5 h-5" />
                    <span className="font-bold">Çıkış yap</span>
                  </div>
                </button>
              </div>
</Suspense></div></section></div>}
      <main className="px-4 sm:px-6 max-w-3xl mx-auto z-10 relative"><Suspense fallback={<p role="status" className="p-8 text-center">Ekran yükleniyor…</p>}>
        <AnimatePresence mode="wait">
          {activeTab === "squads" && (
            <motion.div
              key="squads"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-8"
            >
              {step === "start" && (
                <div className="space-y-6">
                  {/* Multi-Group Hub & Meetup Experience */}
                  <SquadsManager 
                    buddies={buddies} 
                    onOpenSoloBored={handleStart}
                    destination={groupDestination} selectedSquadId={selectedSquadIdForChat}
                    onClearSelectedSquadId={() => setSelectedSquadIdForChat(null)}
                    squadChatMessages={squadChatMessages}
                    onAddChatMessage={handleAddChatMessage}
                  />
                </div>
              )}

              {step === "ideas" && <div className="space-y-5">
                <PlanCreator seed={ideaSeed} onRestart={handleStart} onBack={()=>setStep("group")} onHome={()=>setStep("start")}/>
              </div>}
              {step === "myplans" && <div className="space-y-5"><button className="text-sm opacity-60" onClick={()=>setStep("start")}>← Ana sayfa</button><h2 className="notebook-heading">Planlarım</h2><MyPlans/></div>}
              {step === "group" && (
                <div className="space-y-8 py-8">
                  <h2 className="text-3xl font-bold text-center">Kimler geliyor?</h2>
                  <div className="grid grid-cols-1 gap-4">
                    {[
                      { id: "Solo", label: "Solo", sub: "Sadece ben", icon: <Smile className="w-8 h-8" /> },
                      { id: "Duo", label: "Duo", sub: "Bir arkadaşla ikili plan", icon: <Users className="w-8 h-8" /> },
                      { id: "Lovers", label: "Lovers", sub: "Özel bir date havası", icon: <Heart className="w-8 h-8" /> },
                      { id: "Group", label: "Grup", sub: "Dört veya daha fazla kişi", icon: <Users2 className="w-8 h-8" /> }
                    ].map((size) => (
                      <motion.button
                        key={size.id}
                        whileHover={{ opacity: 0.85 }}
                        whileTap={{ opacity: 0.7 }}
                        onClick={() => handleGroupSelect(size.id)}
                        className={cn(
                          "organic-card p-6 text-left transition-all flex justify-between items-center group border-2 relative overflow-hidden",
                          groupSize === size.id 
                            ? "border-accent"
                            : "border-white/5"
                        )}
                      >
                                                <div className="flex items-center gap-4 relative z-10">
                          <div className="w-16 h-16 rounded-2xl bg-navy-900 flex items-center justify-center border border-white/5">
                            {size.icon}
                          </div>
                          <div>
                            <div className="text-xl font-bold">{size.label}</div>
                            <div className="text-sm text-periwinkle/60">{size.sub}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 relative z-10">
                                                    <ArrowRight className="w-6 h-6 transition-colors text-periwinkle/20 group-hover:text-accent" />
                        </div>
                      </motion.button>
                    ))}
                  </div>
                  <button 
                    onClick={() => setStep("start")} 
                    className="w-full text-periwinkle/40 text-xs font-bold uppercase tracking-widest hover:text-periwinkle transition-colors text-center pt-2"
                  >
                    ← Ana sayfa
                  </button>
                  <button onClick={() => setStep("myplans")} className="w-full text-accent py-2">Planlarım</button>
                </div>
              )}

              {step === "budget" && (
                <div className="space-y-8 py-8">
                  <h2 className="text-3xl font-bold text-center">Bütçen nasıl?</h2>
                  <div className="grid grid-cols-1 gap-4">
                    {([
                      { value: "$", mark: "$", label: "Az harcayalım", sub: "Ücretsiz ya da ucuz" },
                      { value: "$$", mark: "$$", label: "Orta", sub: "Biraz harcanabilir" },
                      { value: "$$$", mark: "$$$", label: "Rahat", sub: "Güzel bir şeye değer" },
                      { value: undefined, mark: "?", label: "Fark etmez", sub: "Hepsini göster" },
                    ] as const).map(option => (
                      <motion.button
                        key={option.label}
                        whileHover={{ opacity: 0.85 }}
                        whileTap={{ opacity: 0.7 }}
                        onClick={() => handleBudgetSelect(option.value)}
                        className="organic-card p-6 text-left flex justify-between items-center group border-2 border-white/5"
                      >
                        <div className="flex items-center gap-4">
                          <div aria-hidden="true" className="w-16 h-16 rounded-2xl bg-navy-900 flex items-center justify-center border border-white/5 text-xl font-bold text-accent">{option.mark}</div>
                          <div>
                            <div className="text-xl font-bold">{option.label}</div>
                            <div className="text-sm text-periwinkle/60">{option.sub}</div>
                          </div>
                        </div>
                        <ArrowRight className="w-6 h-6 text-periwinkle/20 group-hover:text-periwinkle" />
                      </motion.button>
                    ))}
                  </div>
                  <button onClick={() => setStep("environment")} className="w-full text-periwinkle/40 text-xs font-bold uppercase tracking-widest hover:text-periwinkle text-center pt-2">← Ortama dön</button>
                </div>
              )}

              {step === "environment" && (
                <div className="space-y-8 py-8">
                  <h2 className="text-3xl font-bold text-center">Nasıl bir ortam istersin?</h2>
                  <div className="grid grid-cols-1 gap-4">
                    {[
                      { id: "Indoor", label: "İç mekân", sub: "Kapalı bir yerde vakit geçir", icon: <Home className="w-8 h-8" /> },
                      { id: "Outdoor", label: "Açık hava", sub: "Dışarıda bir şeyler yap", icon: <Globe className="w-8 h-8" /> },
                      { id: "Any", label: "Sürpriz yap", sub: "Her şeye varım!", icon: <Sparkles className="w-8 h-8" /> }
                    ].map((env) => (
                      <motion.button
                        key={env.id}
                        whileHover={{ opacity: 0.85 }}
                        whileTap={{ opacity: 0.7 }}
                        onClick={() => handleEnvironmentSelect(env.id)}
                        className={cn(
                          "organic-card p-6 text-left transition-all flex justify-between items-center group border-2 relative overflow-hidden",
                          environment === env.id 
                            ? "border-accent"
                            : "border-white/5"
                        )}
                      >
                        <div className="flex items-center gap-4 relative z-10">
                          <div className="w-16 h-16 rounded-2xl bg-navy-900 flex items-center justify-center border border-white/5">
                            {env.icon}
                          </div>
                          <div>
                            <div className="text-xl font-bold">{env.label}</div>
                            <div className="text-sm text-periwinkle/60">{env.sub}</div>
                          </div>
                        </div>
                        <ArrowRight className="w-6 h-6 text-periwinkle/20 group-hover:text-periwinkle transition-colors relative z-10" />
                      </motion.button>
                    ))}
                  </div>
                  <button onClick={() => setStep("start")} className="w-full text-periwinkle/60 text-sm hover:text-periwinkle transition-colors">Ana sayfaya dön</button>
                </div>
              )}

            </motion.div>
          )}

          {activeTab === "feed" && (
            <motion.div
              key="feed"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="py-4"
            >
              <SocialFeedView seedActivity={callSeed} onSeedConsumed={()=>setCallSeed(null)}
                onSendMessageToBuddy={(buddy, text) => {
                  setToast("Birebir mesajlaşma henüz bağlı değil. Grup sohbetini kullanabilirsiniz.");
                  setTimeout(() => setToast(null), 3500);
                }}
                onOpenSquadChat={(squadId) => {
                  setSelectedSquadIdForChat(squadId);
                  setActiveTab("squads");
                }}
              />
            </motion.div>
          )}

          {activeTab === "events" && (
            <motion.div
              key="events"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6 py-4"
            >
              {eventsMode=== "catalog" ? <EventsCatalog onLegacy={()=>setEventsMode("legacy")} onMemory={openMemory}/> : <>
              <button className="text-accent" onClick={()=>setEventsMode("catalog")}>← Etkinliklere dön</button>
              {isPlanning ? (
                <SmartRoutePlanner 
                  onClose={() => setIsPlanning(false)} 
                  onAddLocation={gem => setLocationGems(prev => [...prev, gem])}
                  locationGems={locationGems} 
                />
              ) : (
                <>
                  <div className="flex justify-between items-center gap-3"><h2 className="notebook-heading">Etkinlikler</h2><button className="glow-button text-sm" aria-expanded={showEventForm} onClick={()=>setEventFormOpen(!showEventForm)}>{showEventForm?'Formu kapat':'Etkinlik ekle'}</button></div>
                  {showEventForm && <form className="organic-card p-5 space-y-3" onSubmit={e => {
                    e.preventDefault(); const form = e.currentTarget; const values = Object.fromEntries(new FormData(form));
                    if(editingEventId!==null&&!events.some(event=>event.id===editingEventId&&!event.archivedAt)){setToast('Etkinlik başka bir yerde kaldırıldı. Listeden güncel halini aç.');return;}
                    const updated={title:String(values.title),date:String(values.date),time:String(values.time),location:String(values.location),price:String(values.price||'Belirtilmedi'),point:eventDraft.value.lat?{lat:Number(eventDraft.value.lat),lng:Number(eventDraft.value.lng),name:eventDraft.value.placeName,address:eventDraft.value.placeAddress}:undefined};
                    setEvents(prev=>editingEventId!==null?prev.map(event=>event.id===editingEventId?{...event,...updated}:event):[{...updated,id:Date.now(),category:'Buluşma',icon_type:'coffee'},...prev]);eventDraft.reset();setEditingEventId(null);setEventFormOpen(false);

                  }}>
                    <h3 className="font-bold">{editingEventId!==null?'Etkinliği düzenle':'Etkinlik listem'}</h3><p className="text-xs opacity-60">Kendi etkinliklerini ekle, grubuna gönder.</p>
                    <input name="title" value={eventDraft.value.title} onChange={e => eventDraft.update({ ...eventDraft.value, title: e.target.value })} aria-label="Etkinlik adı" placeholder="Etkinlik adı" required maxLength={100} className="w-full rounded-xl p-3 bg-white/10" />
                    <input name="date" value={eventDraft.value.date} onChange={e => eventDraft.update({ ...eventDraft.value, date: e.target.value })} aria-label="Etkinlik tarihi" type="date" required className="w-full rounded-xl p-3 bg-white/10" />
                    <input name="time" value={eventDraft.value.time} onChange={e => eventDraft.update({ ...eventDraft.value, time: e.target.value })} aria-label="Etkinlik saati" type="time" required className="w-full rounded-xl p-3 bg-white/10" />
                    <input name="location" value={eventDraft.value.location} onChange={e => eventDraft.update({ ...eventDraft.value, location: e.target.value })} aria-label="Etkinlik yeri" placeholder="Etkinlik yeri" required maxLength={150} className="w-full rounded-xl p-3 bg-white/10" />
                    <MapPicker value={eventDraft.value.lat?{lat:Number(eventDraft.value.lat),lng:Number(eventDraft.value.lng),name:eventDraft.value.placeName,address:eventDraft.value.placeAddress}:null} onChange={point=>eventDraft.update({...eventDraft.value,lat:String(point.lat),lng:String(point.lng),placeName:point.name||'',placeAddress:point.address||''})}/>
                    <input name="price" value={eventDraft.value.price} onChange={e => eventDraft.update({ ...eventDraft.value, price: e.target.value })} aria-label="Etkinlik ücreti" placeholder="Ücret (isteğe bağlı)" maxLength={40} className="w-full rounded-xl p-3 bg-white/10" />
                    <button className="text-cyan">{editingEventId!==null?'Değişiklikleri kaydet':'Etkinliği kaydet'}</button>{editingEventId!==null&&<button type="button" className="ml-4 text-sm" onClick={()=>{setEditingEventId(null);eventDraft.reset();setEventFormOpen(false);}}>Düzenlemeyi bırak</button>}
                  </form>}
                  <button onClick={() => setIsPlanning(true)} className="solo-entry"><span>Şehri keşfet</span><span className="solo-description">Kaydettiğin yerleri seç, bir gezi rotası oluştur</span><span aria-hidden="true" className="solo-arrow">→</span></button>

                  <div className="flex justify-between items-center pt-2">
                    <div>
                      <h2 className="text-2xl font-semibold text-white">{showArchivedEvents?'Arşivlenen etkinlikler':'Etkinliklerim'}</h2><button className="text-sm text-accent" onClick={()=>setShowArchivedEvents(v=>!v)}>{showArchivedEvents?'Aktif etkinliklere dön':'Arşivi aç'}</button>
                      <p className="text-xs text-periwinkle/60">Kaydettiğin etkinlikler ve kişisel planların</p>
                    </div>

                  </div>

                  <div className="relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-periwinkle/30" />
                    <input 
                      type="text"
                      placeholder="Etkinlik ara..."
                      value={eventSearch}
                      onChange={(e) => setEventSearch(e.target.value)}
                      className="w-full bg-navy-800/80 border border-white/10 rounded-2xl py-3.5 pl-11 pr-5 text-sm text-white placeholder-periwinkle/40 focus:outline-none focus:border-cyan transition-colors"
                    />
                  </div>

                  <div className="space-y-4 pb-20">
                    {events.filter(e => !!e.archivedAt===showArchivedEvents && e.title.toLocaleLowerCase('tr-TR').includes(eventSearch.toLocaleLowerCase('tr-TR'))).length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                        <div className="w-24 h-24 rounded-full bg-navy-800 flex items-center justify-center border border-white/5">
                          <Calendar className="w-10 h-10 text-periwinkle/20" />
                        </div>
                        <div>
                          <h3 className="font-bold text-periwinkle/60">Etkinlik bulunamadı</h3>
                          <p className="text-xs text-periwinkle/40">Farklı bir arama yapmayı deneyin</p>
                        </div>
                      </div>
                    ) : (
                      events
                        .filter(e => !!e.archivedAt===showArchivedEvents && e.title.toLocaleLowerCase('tr-TR').includes(eventSearch.toLocaleLowerCase('tr-TR')))
                        .map((event) => (
                          <motion.div 
                            key={event.id}
                            whileHover={{ scale: 1.01 }}
                            whileTap={{ scale: 0.99 }}
                            className="organic-card p-5 flex gap-4 group cursor-pointer border border-white/10 hover:border-cyan/30 transition-all"
                          >
                            <div className="w-14 h-14 rounded-2xl bg-navy-900 flex items-center justify-center border border-white/5 group-hover:border-cyan/30 transition-colors shrink-0">
                              {event.icon_type === "game" && <Gamepad2 className="w-7 h-7 text-cyan" />}
                              {event.icon_type === "music" && <Music className="w-7 h-7 text-cyan" />}
                              {event.icon_type === "workshop" && <BookOpen className="w-7 h-7 text-cyan" />}
                              {event.icon_type === "mic" && <Mic2 className="w-7 h-7 text-cyan" />}
                              {event.icon_type === "coffee" && <Coffee className="w-7 h-7 text-cyan" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex justify-between items-start">
                                <h3 className="font-bold text-base text-white truncate group-hover:text-cyan transition-colors">{event.title}</h3>
                                <span className="text-[10px] px-2 py-0.5 rounded-md bg-cyan/15 text-cyan font-bold border border-cyan/30">
                                  {event.price}
                                </span>
                              </div>
                              <div className="flex flex-col gap-1 mt-1 text-xs text-periwinkle/60">
                                <div className="flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-cyan" /> {event.date} • {event.time}
                                </div>
                                {event.point&&<PlaceLink point={event.point}/>}
                                <div className="flex items-center gap-1.5 text-periwinkle/40">
                                  <MapPin className="w-3.5 h-3.5 text-accent" /> {event.location}
                                </div>
                              </div>
                              <div className="flex flex-wrap justify-between items-center mt-3 pt-2 border-t border-white/5 gap-2">
                                <span className="text-xs font-medium text-periwinkle/40">{event.category}</span>
                                <div className="flex flex-wrap items-center gap-2">
                                  {!event.archivedAt&&<><button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEventToSendToSquad(event);
                                      setShowSendModal(true);
                                    }}
                                    className="px-3 py-1.5 rounded-full bg-accent/20 hover:bg-accent hover:text-navy-950 text-accent text-xs font-bold transition-all border border-accent/30 flex items-center gap-1.5 shadow-sm"
                                  >
                                    <Send className="w-3 h-3" />
                                    <span>Gruba gönder</span>
                                  </button>

                                  <button className="px-3 text-sm text-periwinkle/70" onClick={()=>{setEditingEventId(event.id);eventDraft.update({title:event.title,date:event.date,time:event.time,location:event.location,price:event.price,lat:event.point?String(event.point.lat):'',lng:event.point?String(event.point.lng):'',placeName:event.point?.name||'',placeAddress:event.point?.address||''});setEventFormOpen(true);window.scrollTo({top:0,behavior:'smooth'});}}>Düzenle</button><button className="px-3 text-sm text-red-200" onClick={()=>setEventDeleteId(event.id)}>Sil</button></>}
                                  {!!event.archivedAt&&<button className="text-accent text-sm" onClick={()=>setEvents(prev=>prev.map(value=>value.id===event.id?{...value,archivedAt:undefined}:value))}>Geri yükle</button>}
                                  {eventDeleteId===event.id&&<div className="w-full text-sm border-t border-white/10 pt-2"><p>Etkinlik arşive taşınacak. Daha sonra geri yükleyebilirsin.</p><button className="text-red-200 mr-4" onClick={()=>{setEvents(prev=>prev.map(value=>value.id===event.id?{...value,archivedAt:Date.now()}:value));setEventDeleteId(null);}}>Etkinliği sil</button><button onClick={()=>setEventDeleteId(null)}>Vazgeç</button></div>}
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        ))
                    )}
                  </div>
                </>
              )}</>}
            </motion.div>
          )}

          {activeTab === "memories" && (
            <motion.div
              key="memories"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="py-2"
            >
              <MemoriesView requestedMemoryId={requestedMemoryId} onRequestHandled={()=>setRequestedMemoryId(null)}/>
            </motion.div>
          )}

          {activeTab === "profile" && (
            <motion.div
              key="profile"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-8 py-4"
            >
              <ProfileOverview account={account} openSettings={()=>setSettingsOpen(true)} openMemory={openMemory} openMemories={()=>setActiveTab('memories')}/>

              {savedItems.length>0&&<div className="space-y-6">
                <h3 className="text-xs font-bold uppercase tracking-widest text-periwinkle/40 px-2">Kaydedilen etkinlik ve mekânlar</h3>
                <div className="space-y-4">
                  {savedItems.length === 0 ? (
                    <div className="p-8 organic-card text-center text-periwinkle/40 text-sm italic">
                      Henüz kaydettiğin bir yer veya etkinlik yok.
                    </div>
                  ) : (
                    savedItems.map((item) => (
                      <div key={item.id} className="organic-card p-4 flex gap-4 group">
                        <div className="w-16 h-16 rounded-2xl bg-navy-900 flex-shrink-0 overflow-hidden border border-white/5">
                          <img src={item.image_url} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" alt={item.name} referrerPolicy="no-referrer" />
                        </div>
                        <div className="flex-1 min-w-0 flex flex-col justify-center">
                          <div className="flex justify-between items-start">
                            <h4 className="font-bold truncate">{item.name}</h4>
                            <button aria-label={`${item.name} kaydını kaldır`} onClick={async () => {
                              try { await apiDelete(`/api/saved/${item.id}`); await fetchSavedItems(); }
                              catch { setToast('Kayıt kaldırılamadı.'); }
                            }}><Bookmark className="w-4 h-4 text-accent fill-accent" /></button>
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-periwinkle/60">{item.category}</span>
                            <span className="text-[10px] text-periwinkle/40 uppercase tracking-widest">{item.type}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>}

            </motion.div>
          )}
        </AnimatePresence>
      </Suspense></main>

      {/* Invite Friends Overlay */}
      <AnimatePresence>
        {showInvite && (
          <motion.div data-app-dialog role="dialog" aria-modal="true" aria-label="Arkadaşlarını davet et" tabIndex={-1} 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-navy-900/80 backdrop-blur-xl flex items-center justify-center p-6"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              className="organic-card w-full max-w-sm p-8 space-y-6"
            >
              <div className="flex justify-between items-center">
                <h3 className="text-2xl font-bold">Arkadaşlarını davet et</h3>
                <button data-dialog-close aria-label="Daveti kapat" onClick={() => setShowInvite(false)} className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-periwinkle/60 text-sm">Uygulama bağlantısını paylaş. Grubuna katılım için grup ekranındaki davet bağlantısını kullan.</p>
              <div className="space-y-3">
                {["WhatsApp", "Instagram", "Copy Link"].map((method) => (
                  <button key={method} onClick={async () => {
                    try {
                      if (method === 'WhatsApp') window.open(`https://wa.me/?text=${encodeURIComponent(window.location.origin)}`, '_blank', 'noopener,noreferrer');
                      else if (method === 'Copy Link') { await navigator.clipboard.writeText(window.location.origin); setToast('Uygulama bağlantısı kopyalandı.'); }
                      else await shareText('VibeCheck', window.location.origin);
                    } catch { setToast('Paylaşım tamamlanamadı.'); }
                  }} className="w-full p-4 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between hover:bg-white/10 transition-all group">
                    <span className="font-bold">{method}</span>
                    <Share2 className="w-4 h-4 text-periwinkle/20 group-hover:text-periwinkle transition-colors" />
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SEND EVENT TO SQUAD CHAT MODAL (Item 2) */}
      <AnimatePresence>
        {showSendModal && eventToSendToSquad && (
          <motion.div data-app-dialog role="dialog" aria-modal="true" aria-label="Etkinliği gruba gönder" tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[170] bg-navy-950/80 backdrop-blur-xl flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="w-full max-w-md bg-navy-900 border border-white/15 rounded-[2.5rem] shadow-2xl overflow-hidden p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-cyan">Sohbete gönder</span>
                  <h3 className="text-lg font-black text-white">Hangi Gruba Gönderilsin?</h3>
                </div>
                <button 
                  data-dialog-close aria-label="Grup seçimini kapat" onClick={() => setShowSendModal(false)}
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-periwinkle"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Event preview snippet */}
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-cyan/20 border border-cyan/30 flex items-center justify-center text-cyan shrink-0">
                  <Ticket className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-bold text-white truncate">{eventToSendToSquad.title}</h4>
                  <p className="text-[11px] text-periwinkle/60">{eventToSendToSquad.date} • {eventToSendToSquad.location}</p>
                </div>
              </div>

              <details className="text-sm"><summary className="cursor-pointer text-accent">Buluşma yerini haritadan seç / değiştir</summary><div className="mt-3"><MapPicker value={eventToSendToSquad.point} onChange={point=>setEventToSendToSquad({...eventToSendToSquad,point})}/></div></details>
              {!realSquads.length && <p>Önce ana sayfadan bir grup oluşturun.</p>}
              {/* Squads selection list */}
              <div className="space-y-2">
                {realSquads.map(sq => (
                  <button
                    key={sq.id}
                    onClick={() => {
                      handleSendEventToSquad(sq.id, sq.name);

                    }}
                    className="w-full p-3 rounded-2xl bg-white/5 hover:bg-cyan/15 border border-white/5 hover:border-cyan/40 transition-all flex items-center justify-between text-left group"
                  >
                    <div className="flex items-center gap-3">
                      
                      <div>
                        <div className="font-bold text-xs text-white group-hover:text-cyan transition-colors">{sq.name}</div>
                        <div className="text-[10px] text-periwinkle/40">{sq.members.length} Üye</div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-cyan flex items-center gap-1">
                      <span>Gönder</span>
                      <Send className="w-3 h-3" />
                    </span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <nav aria-label="Ana gezinme" className="app-nav fixed bottom-0 left-0 right-0 border-t border-white/10 px-4 py-3 flex justify-evenly items-center z-50">
        <NavButton 
          active={activeTab === "squads"} 
          onClick={() => { setActiveTab("squads"); setStep("start"); }} 
          icon={<Home className="w-5 h-5" />} 
          label="Ana sayfa" 
        />
        <NavButton 
          active={activeTab === "feed"} 
          onClick={() => setActiveTab("feed")} 
          icon={<Flame className="w-5 h-5" />} 
          label="Akış" 
        />
        <NavButton 
          active={activeTab === "events"} 
          onClick={() => { setActiveTab("events"); setEventsMode("catalog"); setIsPlanning(false); }} 
          icon={<Calendar className="w-5 h-5" />} 
          label="Etkinlikler" 
        />
        <NavButton 
          active={activeTab === "memories"} 
          onClick={() => setActiveTab("memories")} 
          icon={<Camera className="w-5 h-5" />} 
          label="Anılar" 
        />
        <NavButton 
          active={activeTab === "profile"} 
          onClick={() => setActiveTab("profile")} 
          icon={<Smile className="w-5 h-5" />} 
          label="Profil" 
        />
      </nav>
    </div>
  );
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button 
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      aria-label={label}
      title={label}
      className={cn(
        "nav-icon-button flex items-center justify-center transition-all",
        active ? "text-accent" : "text-periwinkle/60"
      )}
    >
      <div aria-hidden="true" className={cn(
        "nav-icon transition-all duration-300",
        active && "opacity-100"
      )}>
        {icon}
      </div>

    </button>
  );
}
