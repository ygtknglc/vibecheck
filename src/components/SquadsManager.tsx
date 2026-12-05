import { useStoredState } from "../hooks/useStoredState";
import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Users, Plus, Search, Sparkles, MessageCircle, Calendar, 
  ChevronRight, Lock, Flame, Check, X, UserPlus, Heart, Dices,
  BarChart3
} from "lucide-react";
import { Squad, Buddy, ChatMessage } from "../types";
import { GroupMeetupPlanner } from "./GroupMeetupPlanner";
import { SquadStatsView } from "./SquadStatsView";

interface SquadsManagerProps {
  buddies: Buddy[];
  onOpenSoloBored?: () => void;
  selectedSquadId?: string | null;
  onClearSelectedSquadId?: () => void;
  squadChatMessages?: Record<string, ChatMessage[]>;
  onAddChatMessage?: (squadId: string, message: ChatMessage) => void;
}

const INITIAL_SQUADS: Squad[] = [
  {
    id: "sq-1",
    name: "Hafta Sonu Tayfası",
    emoji: "🔥",
    description: "Hafta sonu plansız kalmayanlar kulübü",
    members: ["Sen", "Alex", "Sarah", "Leo", "Luna"],
    lastMessage: "Sarah: 'Hemen planı başlatalım!'",
    lastMessageTime: "18:26",
    hasActivePlan: true,
    activePlanTitle: "Hafta Sonu Buluşması 🎯"
  },
  {
    id: "sq-2",
    name: "Lise Tayfa",
    emoji: "🎓",
    description: "Eski dostlar, bitmeyen muhabbet",
    members: ["Sen", "Berk", "Can", "Deniz", "Ece"],
    lastMessage: "Berk: 'Bu cuma kim müsait?'",
    lastMessageTime: "Dün",
    hasActivePlan: false
  },
  {
    id: "sq-3",
    name: "Halı Saha Ekibi",
    emoji: "⚽",
    description: "Cuma akşamı maç kadrosu",
    members: ["Sen", "Alex", "Mert", "Arda", "Kaan", "Leo"],
    lastMessage: "Mert: '2 kişi daha lazım beyler'",
    lastMessageTime: "Salı",
    hasActivePlan: true,
    activePlanTitle: "Cuma 21:00 Maç ⚽"
  },
  {
    id: "sq-4",
    name: "Cuma Kahve & Chill",
    emoji: "☕",
    description: "Haftanın yorgunluğunu atanlar",
    members: ["Sen", "Sarah", "Luna", "Zoe"],
    lastMessage: "Luna: 'Moda'da yeni mekan açılmış!'",
    lastMessageTime: "2 gün önce",
    hasActivePlan: false
  }
];

const EMOJI_OPTIONS = ["🔥", "🎓", "⚽", "☕", "🎮", "🍕", "🎨", "🏖️", "🎬", "🚀", "🍣", "🎸"];

export const SquadsManager: React.FC<SquadsManagerProps> = ({ 
  buddies, 
  onOpenSoloBored,
  selectedSquadId,
  onClearSelectedSquadId,
  squadChatMessages,
  onAddChatMessage
}) => {
  const [squads, setSquads] = useStoredState<Squad[]>("squads", INITIAL_SQUADS);
  const [selectedSquad, setSelectedSquad] = useState<Squad | null>(() => {
    if (selectedSquadId) {
      return INITIAL_SQUADS.find(s => s.id === selectedSquadId) || null;
    }
    return null;
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [statsSquad, setStatsSquad] = useState<Squad | null>(null);

  React.useEffect(() => {
    if (selectedSquadId) {
      const match = squads.find(s => s.id === selectedSquadId);
      if (match) setSelectedSquad(match);
    }
  }, [selectedSquadId, squads]);

  // New squad form state
  const [newSquadName, setNewSquadName] = useState("");
  const [newSquadEmoji, setNewSquadEmoji] = useState("🔥");
  const [newSquadDesc, setNewSquadDesc] = useState("");
  const [selectedBuddies, setSelectedBuddies] = useState<string[]>(["Alex", "Sarah"]);
  const [buddySearch, setBuddySearch] = useState("");

  const filteredSquads = squads.filter(sq => 
    sq.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    sq.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // All available buddies to invite
  const availableBuddies = [
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex" },
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah" },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo" },
    { name: "Luna", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Luna" },
    { name: "Zoe", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Zoe" },
    { name: "Berk", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Berk" },
    { name: "Can", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Can" },
    { name: "Deniz", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Deniz" },
  ].filter(b => b.name.toLowerCase().includes(buddySearch.toLowerCase()));

  const handleCreateSquad = () => {
    if (!newSquadName.trim()) return;
    const newSquad: Squad = {
      id: `sq-${Date.now()}`,
      name: newSquadName.trim(),
      emoji: newSquadEmoji,
      description: newSquadDesc.trim() || "Birlikte eğlenen ekip",
      members: ["Sen", ...selectedBuddies],
      lastMessage: "Sen: 'Yeni grup kuruldu! Hadi buluşalım!'",
      lastMessageTime: "Şimdi",
      hasActivePlan: false
    };

    setSquads([newSquad, ...squads]);
    setSelectedSquad(newSquad);
    setShowCreateModal(false);
    // Reset form
    setNewSquadName("");
    setNewSquadDesc("");
    setNewSquadEmoji("🔥");
    setSelectedBuddies(["Alex", "Sarah"]);
  };

  const toggleBuddySelect = (name: string) => {
    setSelectedBuddies(prev => 
      prev.includes(name) ? prev.filter(n => n !== name) : [...prev, name]
    );
  };

  // If a squad is selected, open that squad's planner/chat!
  if (selectedSquad) {
    return (
      <div className="space-y-4">
        {/* Squad Top Navigation Bar */}
        <div className="flex items-center justify-between px-1">
          <button
            onClick={() => {
              setSelectedSquad(null);
              if (onClearSelectedSquadId) onClearSelectedSquadId();
            }}
            className="flex items-center gap-2 py-2 px-3.5 rounded-full bg-white/5 hover:bg-white/10 text-periwinkle text-xs font-bold transition-all border border-white/5"
          >
            <span>← Tüm Gruplarım ({squads.length})</span>
          </button>
          
          <div className="flex items-center gap-2">
            <span className="text-xl">{selectedSquad.emoji}</span>
            <span className="text-xs font-black text-white">{selectedSquad.name}</span>
          </div>
        </div>

        {/* Selected Squad Planner & WhatsApp-style Chat */}
        <GroupMeetupPlanner key={selectedSquad.id}
          squad={selectedSquad} 
          onBack={() => {
            setSelectedSquad(null);
            if (onClearSelectedSquadId) onClearSelectedSquadId();
          }} 
          onOpenSoloBored={onOpenSoloBored}
          initialChatMessages={squadChatMessages?.[selectedSquad.id]}
          onAddChatMessage={onAddChatMessage}
        />
      </div>
    );
  }

  // Otherwise, show the Squads List Hub
  return (
    <div className="space-y-5">
      {/* MINIMALIST SINGLE-LINE SOLO ACTIVITY BANNER (Item 4) */}
      <motion.button
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        onClick={onOpenSoloBored}
        className="w-full py-2.5 px-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-periwinkle/80 hover:text-white flex items-center justify-between transition-all group text-xs shadow-sm"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 rounded-lg bg-cyan/15 flex items-center justify-center text-cyan group-hover:rotate-12 transition-transform">
            <Dices className="w-3.5 h-3.5 text-cyan" />
          </div>
          <span className="font-semibold text-periwinkle/90">
            Sıkıldın mı?
          </span>
        </div>
        <div className="flex items-center gap-1 text-[11px] font-bold text-cyan">
          <span>Keşfet ➔</span>
        </div>
      </motion.button>

      {/* Header & New Squad Button */}
      <div className="flex items-center justify-between">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-cyan bg-cyan/10 px-2 py-0.5 rounded-full border border-cyan/20">
            Vibe Squads
          </span>
          <h2 className="text-3xl font-black text-white mt-1 tracking-tight">Gruplarım 🔥</h2>
          <p className="text-xs text-periwinkle/60">Farklı arkadaş gruplarınla buluşma planla</p>
        </div>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setShowCreateModal(true)}
          className="py-2.5 px-4 rounded-full bg-gradient-to-r from-cyan via-accent to-periwinkle text-navy-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_20px_rgba(34,211,238,0.35)]"
        >
          <Plus className="w-4 h-4 stroke-[3]" />
          <span>Yeni Grup Kur</span>
        </motion.button>
      </div>

      {/* Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-periwinkle/40 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Gruplarda veya arkadaşlarında ara..."
          className="w-full py-3.5 pl-11 pr-4 rounded-2xl bg-white/5 border border-white/10 text-white placeholder-periwinkle/40 text-sm focus:outline-none focus:border-cyan transition-colors"
        />
      </div>

      {/* Squad Cards List */}
      <div className="space-y-3">
        {filteredSquads.map((squad) => (
          <motion.div
            key={squad.id}
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => setSelectedSquad(squad)}
            className="organic-card p-4 bg-gradient-to-r from-navy-800/90 to-navy-900/80 border border-white/10 hover:border-cyan/40 transition-all cursor-pointer shadow-lg flex items-center justify-between gap-4 group"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              {/* Squad Emoji & Badge */}
              <div className="relative shrink-0">
                <div className="w-14 h-14 rounded-2xl bg-navy-900 border border-white/10 flex items-center justify-center text-2xl group-hover:scale-105 transition-transform shadow-inner">
                  {squad.emoji}
                </div>
                {squad.hasActivePlan && (
                  <div className="absolute -top-1 -right-1 w-4 h-4 bg-cyan rounded-full border-2 border-navy-900 flex items-center justify-center animate-pulse">
                    <Sparkles className="w-2.5 h-2.5 text-navy-950" />
                  </div>
                )}
              </div>

              {/* Squad Details */}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-white truncate group-hover:text-cyan transition-colors">
                    {squad.name}
                  </h3>
                  {squad.hasActivePlan && (
                    <span className="text-[9px] font-black uppercase tracking-wider text-cyan bg-cyan/15 px-2 py-0.5 rounded-full border border-cyan/30 shrink-0">
                      Aktif Plan 🎯
                    </span>
                  )}
                </div>

                <p className="text-xs text-periwinkle/50 truncate mt-0.5">
                  {squad.lastMessage || squad.description}
                </p>

                {/* Member Avatars */}
                <div className="flex items-center gap-2 mt-2">
                  <div className="flex -space-x-2">
                    {squad.members.slice(0, 4).map((member) => (
                      <img
                        key={member}
                        src={`https://api.dicebear.com/7.x/bottts/svg?seed=${member}`}
                        alt={member}
                        className="w-5 h-5 rounded-full border border-navy-900 bg-navy-800"
                      />
                    ))}
                    {squad.members.length > 4 && (
                      <div className="w-5 h-5 rounded-full bg-navy-900 border border-navy-800 text-[8px] font-bold text-periwinkle/60 flex items-center justify-center">
                        +{squad.members.length - 4}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-periwinkle/40 font-bold">
                    {squad.members.length} Kişi
                  </span>
                </div>
              </div>
            </div>

            {/* Right Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setStatsSquad(squad);
                }}
                className="py-1.5 px-3 rounded-xl bg-cyan/10 hover:bg-cyan/20 border border-cyan/25 text-cyan text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                title="Vibe Özeti & İstatistikler"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Vibe Özeti</span>
              </button>

              <div className="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-periwinkle/40 group-hover:text-cyan group-hover:bg-cyan/10 transition-all">
                <ChevronRight className="w-4 h-4" />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* CREATE NEW SQUAD MODAL */}
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[150] bg-navy-950/80 backdrop-blur-xl flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="w-full max-w-lg bg-navy-900 border border-white/15 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            >
              {/* Header */}
              <div className="p-5 border-b border-white/10 flex items-center justify-between bg-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-cyan/20 flex items-center justify-center text-cyan">
                    <UserPlus className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white">Yeni Vibe Grubu Kur</h3>
                    <p className="text-xs text-periwinkle/50">Arkadaşlarını topla, ortak buluşma planla</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-periwinkle"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Form Content */}
              <div className="p-6 space-y-5 overflow-y-auto no-scrollbar">
                {/* Squad Name & Emoji */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-periwinkle/70 uppercase tracking-wider">
                    Grup Adı & İkonu
                  </label>
                  <div className="flex gap-2.5">
                    <div className="w-14 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center text-2xl shrink-0">
                      {newSquadEmoji}
                    </div>
                    <input
                      type="text"
                      value={newSquadName}
                      onChange={(e) => setNewSquadName(e.target.value)}
                      placeholder="Örn: Cuma Ekibi, Halı Saha, Lise Tayfa..."
                      className="flex-1 py-3 px-4 rounded-2xl bg-white/5 border border-white/10 text-white placeholder-periwinkle/40 text-sm focus:outline-none focus:border-cyan transition-colors"
                    />
                  </div>

                  {/* Emoji Picker */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {EMOJI_OPTIONS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setNewSquadEmoji(emoji)}
                        className={`w-9 h-9 rounded-xl flex items-center justify-center text-lg transition-all ${
                          newSquadEmoji === emoji ? "bg-cyan/20 border border-cyan scale-110" : "bg-white/5 hover:bg-white/10"
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Squad Description */}
                <div className="space-y-2">
                  <label className="text-xs font-bold text-periwinkle/70 uppercase tracking-wider">
                    Açıklama (İsteğe Bağlı)
                  </label>
                  <input
                    type="text"
                    value={newSquadDesc}
                    onChange={(e) => setNewSquadDesc(e.target.value)}
                    placeholder="Örn: Hafta sonu kahve ve etkinlik ekibi"
                    className="w-full py-3 px-4 rounded-2xl bg-white/5 border border-white/10 text-white placeholder-periwinkle/40 text-sm focus:outline-none focus:border-cyan transition-colors"
                  />
                </div>

                {/* Add Friends Section */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-periwinkle/70 uppercase tracking-wider">
                      Gruba Arkadaş Ekle ({selectedBuddies.length} Seçili)
                    </label>
                  </div>

                  {/* Buddy Search */}
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-periwinkle/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={buddySearch}
                      onChange={(e) => setBuddySearch(e.target.value)}
                      placeholder="Arkadaş ara..."
                      className="w-full py-2.5 pl-10 pr-3 rounded-xl bg-white/5 border border-white/10 text-white text-xs placeholder-periwinkle/40 focus:outline-none focus:border-cyan"
                    />
                  </div>

                  {/* Friends Grid */}
                  <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto no-scrollbar">
                    {availableBuddies.map((buddy) => {
                      const isSelected = selectedBuddies.includes(buddy.name);
                      return (
                        <div
                          key={buddy.name}
                          onClick={() => toggleBuddySelect(buddy.name)}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-all ${
                            isSelected 
                              ? "bg-cyan/15 border-cyan text-white" 
                              : "bg-white/5 border-white/5 text-periwinkle/70 hover:border-white/20"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <img src={buddy.avatar} alt={buddy.name} className="w-7 h-7 rounded-full bg-navy-900 shrink-0" />
                            <span className="text-xs font-bold truncate">{buddy.name}</span>
                          </div>
                          <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            isSelected ? "bg-cyan text-navy-950" : "bg-white/10"
                          }`}>
                            {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-white/5 border-t border-white/10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="py-3 px-5 rounded-2xl bg-white/5 hover:bg-white/10 text-periwinkle text-xs font-bold"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleCreateSquad}
                  disabled={!newSquadName.trim()}
                  className="flex-1 py-3 px-6 rounded-2xl bg-gradient-to-r from-cyan to-accent text-navy-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg disabled:opacity-40"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Grubu Kur & Plan Başlat 🚀</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SQUAD STATS / VIBE ÖZETİ MODAL */}
      <AnimatePresence>
        {statsSquad && (
          <SquadStatsView
            squad={statsSquad}
            onClose={() => setStatsSquad(null)}
            onOpenMeetup={() => {
              setSelectedSquad(statsSquad);
              setStatsSquad(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
