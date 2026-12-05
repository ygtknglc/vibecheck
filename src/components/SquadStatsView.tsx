import { shareText } from "../lib/sharing";
import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Sparkles, Trophy, Award, Flame, Dices, Ghost, 
  CreditCard, Coffee, Moon, Trees, Check, X, Share2, 
  Instagram, BarChart3, TrendingUp, Calendar, Heart, 
  Clock, MapPin
} from "lucide-react";
import { Squad } from "../types";

interface SquadStatsViewProps {
  squad?: Squad;
  onClose: () => void;
  onOpenMeetup?: () => void;
}

export const SquadStatsView: React.FC<SquadStatsViewProps> = ({
  squad,
  onClose,
  onOpenMeetup
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleShareStory = () => {
    shareText("VibeCheck", `${squad?.name || "Grubum"} — VibeCheck`).catch(() => showToast("Paylaşım tamamlanamadı."));
  };

  const handleCopy = async () => {
    try { await navigator.clipboard.writeText(`${squad?.name || 'Grubum'} — VibeCheck`); setCopiedLink(true); showToast("Grup özeti kopyalandı."); setTimeout(() => setCopiedLink(false), 2000); }
    catch { showToast("Panoya erişilemedi."); }
  };

  const squadName = squad?.name || "Hafta Sonu Tayfası";
  const squadEmoji = squad?.emoji || "🔥";

  return (
    <div className="fixed inset-0 z-[220] bg-navy-950/85 backdrop-blur-xl flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      
      {/* Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ y: -40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -40, opacity: 0 }}
            className="fixed top-4 left-0 right-0 z-[350] flex justify-center pointer-events-none"
          >
            <div className="bg-navy-950/95 backdrop-blur-xl border border-cyan/40 px-5 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 pointer-events-auto">
              <Check className="w-4 h-4 text-cyan" />
              <p className="text-xs font-bold text-white">{toastMessage}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.92, y: 20 }}
        className="w-full max-w-xl bg-gradient-to-b from-navy-850 via-navy-900 to-navy-950 border border-cyan/30 rounded-3xl p-5 sm:p-7 shadow-[0_0_50px_rgba(34,211,238,0.2)] space-y-6 relative overflow-hidden my-auto"
      >
        {/* Glow Spheres */}
        <div className="absolute top-0 right-0 w-72 h-72 bg-cyan/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-72 h-72 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />

        {/* Modal Header */}
        <div className="flex items-center justify-between relative z-10 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan/20 to-accent/30 border border-cyan/40 flex items-center justify-center text-2xl shadow-inner">
              {squadEmoji}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-cyan bg-cyan/10 px-2 py-0.5 rounded-full border border-cyan/20 flex items-center gap-1">
                  <BarChart3 className="w-3 h-3 text-cyan" />
                  Squad Wrapped 2026
                </span>
                <span className="text-[9px] font-bold text-amber-300 bg-amber-400/10 px-2 py-0.5 rounded">
                  VIP Grup Özeti
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white mt-0.5 tracking-tight">
                {squadName} • Vibe Özeti 📊
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/15 text-periwinkle hover:text-white flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="space-y-5 max-h-[68vh] overflow-y-auto pr-1 no-scrollbar relative z-10">

          {/* 1. TOPLAM BULUŞMA METRİĞİ */}
          <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-r from-cyan/15 via-accent/15 to-purple-600/15 border border-cyan/30 relative overflow-hidden shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-cyan" />
                  Buluşma Sadakati & Tempo
                </span>
                <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  12 Kez Buluşuldu 🚀
                </h3>
                <p className="text-xs text-periwinkle/80">
                  Bu ekiple son 3 ayda 12 efsane aktiviteye imza atıldı. Tamamlanma oranı: <strong className="text-emerald-400 font-bold">%92 (İptal Yok!)</strong>
                </p>
              </div>

              <div className="flex sm:flex-col gap-2 shrink-0">
                <div className="bg-navy-950/70 border border-white/10 px-3 py-1.5 rounded-xl text-center">
                  <div className="text-base font-black text-cyan font-mono">48 Sa</div>
                  <div className="text-[8px] text-periwinkle/50 font-bold uppercase">Toplam Zaman</div>
                </div>
                <div className="bg-navy-950/70 border border-white/10 px-3 py-1.5 rounded-xl text-center">
                  <div className="text-base font-black text-pink-400 font-mono">140+</div>
                  <div className="text-[8px] text-periwinkle/50 font-bold uppercase">Kapsül Fotoğrafı</div>
                </div>
              </div>
            </div>
          </div>

          {/* 2. TERCİH EDİLEN VIBE DAĞILIMI (Segmented Color Bar) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white/5 border border-white/10 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-cyan" />
                <h4 className="text-sm font-black text-white">Tercih Edilen Vibe Dağılımı</h4>
              </div>
              <span className="text-[10px] font-bold text-periwinkle/60">Son 12 Aktivite</span>
            </div>

            {/* Visual Segmented Progress Bar */}
            <div className="h-4 w-full bg-navy-950 rounded-full p-1 border border-white/10 flex gap-1 overflow-hidden">
              <div 
                style={{ width: "55%" }} 
                className="h-full bg-gradient-to-r from-cyan to-blue-500 rounded-l-full relative group transition-all"
                title="%55 Sakin / Kahve & Sohbet"
              />
              <div 
                style={{ width: "35%" }} 
                className="h-full bg-gradient-to-r from-pink-500 to-rose-500 relative group transition-all"
                title="%35 Gece Vibe / Bar & Eğlence"
              />
              <div 
                style={{ width: "10%" }} 
                className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-r-full relative group transition-all"
                title="%10 Doğa & Açık Hava"
              />
            </div>

            {/* Legend & Percentages */}
            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div className="p-2.5 rounded-2xl bg-cyan/10 border border-cyan/20 space-y-0.5">
                <div className="flex items-center gap-1.5 text-cyan font-bold text-[11px]">
                  <Coffee className="w-3.5 h-3.5" />
                  <span>%55 Sakin</span>
                </div>
                <div className="text-[10px] text-periwinkle/60">Kahve, brunch & muhabbet</div>
              </div>

              <div className="p-2.5 rounded-2xl bg-pink-500/10 border border-pink-500/20 space-y-0.5">
                <div className="flex items-center gap-1.5 text-pink-400 font-bold text-[11px]">
                  <Moon className="w-3.5 h-3.5" />
                  <span>%35 Gece</span>
                </div>
                <div className="text-[10px] text-periwinkle/60">Rooftop, bowling & eğlence</div>
              </div>

              <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-0.5">
                <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-[11px]">
                  <Trees className="w-3.5 h-3.5" />
                  <span>%10 Doğa</span>
                </div>
                <div className="text-[10px] text-periwinkle/60">Sahil, piknik & frizbi</div>
              </div>
            </div>

            <p className="text-[11px] text-periwinkle/60 italic text-center pt-1">
              💡 Grup teşhisi: "Gündüz kahvecisi, gece kapanışçısı bir ekipsiniz!"
            </p>
          </div>

          {/* 3. MİZAHİ GRUP UNVANLARI (SQUAD BADGES) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-black text-white">Mizahi Grup Unvanları (Squad Badges)</h4>
              </div>
              <span className="text-[10px] text-amber-300 font-bold">Resmi Rozetler 🏆</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              
              {/* Badge 1: Grubun Karar Vericisi */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-500/15 to-navy-900 border border-amber-500/30 flex items-start gap-3 shadow-md">
                <div className="relative shrink-0">
                  <img 
                    src="https://api.dicebear.com/7.x/bottts/svg?seed=Alex" 
                    alt="Alex" 
                    className="w-11 h-11 rounded-2xl bg-navy-950 border-2 border-amber-400 object-cover" 
                  />
                  <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 text-navy-950 flex items-center justify-center text-[10px] font-black shadow-md">
                    👑
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] font-black uppercase text-amber-400 tracking-wider">
                    Grubun Karar Vericisi
                  </span>
                  <h5 className="font-bold text-xs text-white">Alex</h5>
                  <p className="text-[10px] text-periwinkle/70 leading-relaxed">
                    Önerdiği fikirler anketlerde <strong>%78 oranla 1. çıktı</strong>. Grubun gizli diktatörü!
                  </p>
                </div>
              </div>

              {/* Badge 2: Grubun Zarcısı */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-cyan/15 to-navy-900 border border-cyan/30 flex items-start gap-3 shadow-md">
                <div className="relative shrink-0">
                  <img 
                    src="https://api.dicebear.com/7.x/bottts/svg?seed=Leo" 
                    alt="Leo" 
                    className="w-11 h-11 rounded-2xl bg-navy-950 border-2 border-cyan object-cover" 
                  />
                  <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-cyan text-navy-950 flex items-center justify-center text-[10px] font-black shadow-md">
                    🎲
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] font-black uppercase text-cyan tracking-wider">
                    Grubun Zarcısı
                  </span>
                  <h5 className="font-bold text-xs text-white">Leo</h5>
                  <p className="text-[10px] text-periwinkle/70 leading-relaxed">
                    Kararsız kalıp zarı <strong>9 kez patlattı</strong>. Planları tamamen şansa bırakıyor.
                  </p>
                </div>
              </div>

              {/* Badge 3: Grup Hayaleti / Mızıkçısı */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-purple-500/15 to-navy-900 border border-purple-500/30 flex items-start gap-3 shadow-md">
                <div className="relative shrink-0">
                  <img 
                    src="https://api.dicebear.com/7.x/bottts/svg?seed=Batuhan" 
                    alt="Batuhan" 
                    className="w-11 h-11 rounded-2xl bg-navy-950 border-2 border-purple-400 object-cover" 
                  />
                  <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-purple-500 text-white flex items-center justify-center text-[10px] font-black shadow-md">
                    👻
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] font-black uppercase text-purple-400 tracking-wider">
                    Grup Hayaleti / Mızıkçısı
                  </span>
                  <h5 className="font-bold text-xs text-white">Batuhan</h5>
                  <p className="text-[10px] text-periwinkle/70 leading-relaxed">
                    "10 dk'ya oradayım" deyip <strong>45 dk sonra geldi</strong>. Yine de gruptan atılamıyor.
                  </p>
                </div>
              </div>

              {/* Badge 4: Hesap Şövalyesi */}
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-500/15 to-navy-900 border border-emerald-500/30 flex items-start gap-3 shadow-md">
                <div className="relative shrink-0">
                  <img 
                    src="https://api.dicebear.com/7.x/bottts/svg?seed=Mert" 
                    alt="Mert" 
                    className="w-11 h-11 rounded-2xl bg-navy-950 border-2 border-emerald-400 object-cover" 
                  />
                  <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-400 text-navy-950 flex items-center justify-center text-[10px] font-black shadow-md">
                    💳
                  </div>
                </div>
                <div className="space-y-0.5">
                  <span className="text-[9px] font-black uppercase text-emerald-400 tracking-wider">
                    Hesap Şövalyesi
                  </span>
                  <h5 className="font-bold text-xs text-white">Mert</h5>
                  <p className="text-[10px] text-periwinkle/70 leading-relaxed">
                    Kartı çekip <strong>"IBAN'ı sonra atarım"</strong> dedi ama asla istemedi. Gerçek kahraman!
                  </p>
                </div>
              </div>

            </div>
          </div>

          {/* 4. EKİBİN EN ÇOK TERCİH ETTİĞİ 3 MEKAN */}
          <div className="p-4 rounded-3xl bg-white/5 border border-white/10 space-y-2.5">
            <span className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-cyan" />
              <span>Ekibin Karargah Mekanları</span>
            </span>

            <div className="space-y-2 text-xs">
              {[
                { rank: "1.", name: "Kadıköy Moda Sahil Kayalıkları", count: "4 Buluşma", badge: "Açık Hava Lideri" },
                { rank: "2.", name: "Neon Bowling & Strike Arcade Club", count: "3 Buluşma", badge: "Rekabet Yuvası" },
                { rank: "3.", name: "Karaköy The Sky Rooftop Lounge", count: "2 Buluşma", badge: "Gece Chill" }
              ].map(v => (
                <div key={v.name} className="flex items-center justify-between p-2 rounded-xl bg-navy-950/60 border border-white/5">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-cyan font-mono">{v.rank}</span>
                    <span className="font-bold text-white">{v.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[9px] text-periwinkle/50">{v.badge}</span>
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan/15 text-cyan">
                      {v.count}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* Modal Footer Actions */}
        <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="py-2.5 px-3.5 rounded-2xl bg-white/5 hover:bg-white/10 text-periwinkle hover:text-white text-xs font-bold transition-all border border-white/10 flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>{copiedLink ? "Kopyalandı! ✓" : "Karneni Paylaş"}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleShareStory}
              className="py-2.5 px-4 rounded-2xl bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 text-white font-black text-xs uppercase tracking-wider flex items-center gap-2 shadow-[0_0_20px_rgba(236,72,153,0.35)]"
            >
              <Instagram className="w-4 h-4 stroke-[2.5]" />
              <span>Story'de Paylaş 📸</span>
            </motion.button>

            {onOpenMeetup && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  onClose();
                  onOpenMeetup();
                }}
                className="py-2.5 px-4 rounded-2xl bg-cyan hover:bg-cyan/90 text-navy-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Yeni Buluşma Başlat ➔</span>
              </motion.button>
            )}
          </div>
        </div>

      </motion.div>
    </div>
  );
};
