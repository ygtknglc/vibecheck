import { useStoredState } from "../hooks/useStoredState";
import { intersectAvailability, parseTime, formatTime, upcomingDay } from "../lib/planning";
import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Users, MessageCircle, Sparkles, Calendar, Clock, Check, 
  Dices, Heart, Plus, Send, Lock, Share2, MapPin, 
  ChevronRight, RefreshCw, Flame, ThumbsUp, PartyPopper,
  X, CheckCircle2, AlertCircle, Compass, Smile, ArrowRight,
  ChevronLeft, Paperclip, Ticket, Zap, Sun, Sunset, Moon,
  RotateCcw, Sliders, Award, BarChart3
} from "lucide-react";
import { MeetupPlan, MeetupIdea, DateOption, ChatMessage, Squad } from "../types";
import { SquadStatsView } from "./SquadStatsView";

interface GroupMeetupPlannerProps {
  squad?: Squad;
  onBack?: () => void;
  onOpenSoloBored?: () => void;
  initialChatMessages?: ChatMessage[];
  onAddChatMessage?: (squadId: string, message: ChatMessage) => void;
}

export interface TimeSlot {
  id: string;
  period: "day" | "evening" | "night" | "custom";
  title: string;
  timeRange: string;
  iconType: "sun" | "sunset" | "moon" | "zap";
  description: string;
  votes: string[];
}

export interface DayPlan {
  id: string;
  dayName: string;
  dateStr: string;
  shortLabel: string;
  badge?: string;
  slots: TimeSlot[];
}

const INITIAL_DAYS_AVAILABILITY: DayPlan[] = [
  {
    id: "fri",
    dayName: "Cuma",
    dateStr: "3 Ekim",
    shortLabel: "Cum",
    badge: "Hafta Sonu Başlangıcı 🎉",
    slots: [
      {
        id: "fri-day",
        period: "day",
        title: "Öğle & Kahve / Chill",
        timeRange: "13:00 - 17:00",
        iconType: "sun",
        description: "Haftanın yorgunluğunu atmalık kahve & sohbet",
        votes: ["Alex"]
      },
      {
        id: "fri-eve",
        period: "evening",
        title: "Akşam Yemeği & Vibe",
        timeRange: "18:00 - 22:00",
        iconType: "sunset",
        description: "İş/okul çıkışı yemek, canlı ortam ve buluşma",
        votes: ["Alex", "Sarah", "Leo", "Sen"]
      },
      {
        id: "fri-night",
        period: "night",
        title: "Gece Modu / Chill",
        timeRange: "22:00+",
        iconType: "moon",
        description: "Cuma gecesi pub, rooftop veya eğlence",
        votes: ["Alex", "Leo"]
      }
    ]
  },
  {
    id: "sat",
    dayName: "Cumartesi",
    dateStr: "4 Ekim",
    shortLabel: "Cmt",
    badge: "En Popüler 🔥",
    slots: [
      {
        id: "sat-day",
        period: "day",
        title: "Öğle & Chill / Keşif",
        timeRange: "13:00 - 17:00",
        iconType: "sun",
        description: "Açık hava, arcade, bowling veya kahve turu",
        votes: ["Sarah", "Luna", "Alex"]
      },
      {
        id: "sat-eve",
        period: "evening",
        title: "Akşam Eğlencesi & Ana Plan",
        timeRange: "18:00 - 22:00",
        iconType: "sunset",
        description: "Tam kadro toplanma, bowling/yemek & parti",
        votes: ["Alex", "Sarah", "Leo", "Luna", "Sen"]
      },
      {
        id: "sat-night",
        period: "night",
        title: "Gece Uzatması",
        timeRange: "22:00+",
        iconType: "moon",
        description: "Gecenin devamı, kokteyl veya müzik",
        votes: ["Alex", "Leo", "Luna"]
      }
    ]
  },
  {
    id: "sun",
    dayName: "Pazar",
    dateStr: "5 Ekim",
    shortLabel: "Paz",
    badge: "Pazar Chill ☀️",
    slots: [
      {
        id: "sun-day",
        period: "day",
        title: "Gündüz & Piknik/Brunch",
        timeRange: "12:00 - 16:30",
        iconType: "sun",
        description: "Sahil yürüyüşü, açık hava ve rahat kahvaltı",
        votes: ["Sarah", "Luna"]
      },
      {
        id: "sun-eve",
        period: "evening",
        title: "Pazar Akşamı Rahat Kapanış",
        timeRange: "17:00 - 21:00",
        iconType: "sunset",
        description: "Pazartesiye hazırlık, sakin yemek & tatlı",
        votes: ["Alex", "Sarah"]
      },
      {
        id: "sun-night",
        period: "night",
        title: "Gece Sineması / Erken Chill",
        timeRange: "21:00 - 23:30",
        iconType: "moon",
        description: "Sakin film/dizi veya evde takılmaca",
        votes: ["Leo"]
      }
    ]
  },
  {
    id: "weekday",
    dayName: "Hafta İçi",
    dateStr: "Pzt - Çar",
    shortLabel: "H.İçi",
    badge: "İş/Okul Çıkışı ⚡",
    slots: [
      {
        id: "wd-eve",
        period: "evening",
        title: "İş / Ders Sonrası Hızlı Buluşma",
        timeRange: "19:30 - 22:30",
        iconType: "sunset",
        description: "Hızlı bir kahve, pizza veya sohbet kaçamağı",
        votes: ["Alex", "Sarah"]
      },
      {
        id: "wd-night",
        period: "night",
        title: "Gece Çayı & Tatlısı",
        timeRange: "21:00 - 23:30",
        iconType: "moon",
        description: "Yakın bir kafede kısa akşam muhabbeti",
        votes: ["Alex"]
      }
    ]
  }
];

const PRESET_IDEAS = [
  { title: "Neon Bowling & Arcade", category: "Eğlence", image: "https://picsum.photos/seed/bowling/400/250" },
  { title: "Rooftop Chill & Mocktails", category: "Gece Vibe", image: "https://picsum.photos/seed/rooftop/400/250" },
  { title: "Moda Sahilde Gün Batımı & Piknik", category: "Açık Hava", image: "https://picsum.photos/seed/sunset/400/250" },
  { title: "Kaçış Odası (Escape Room)", category: "Adrenalin", image: "https://picsum.photos/seed/escape/400/250" },
  { title: "Board Game & Kahve Kafe", category: "Sıcak Ortam", image: "https://picsum.photos/seed/boardgame/400/250" },
  { title: "Street Food & Taco Akşamı", category: "Lezzet", image: "https://picsum.photos/seed/taco/400/250" },
];

export const SCROLLABLE_DAYS = [
  { id: "fri", dayName: "Cuma", dateStr: "3 Ekim", badge: "Hafta Sonu Girişi 🎉", availableCount: 3 },
  { id: "sat", dayName: "Cumartesi", dateStr: "4 Ekim", badge: "En Popüler 🔥", availableCount: 4 },
  { id: "sun", dayName: "Pazar", dateStr: "5 Ekim", badge: "Pazar Chill ☀️", availableCount: 3 },
  { id: "mon", dayName: "Pazartesi", dateStr: "6 Ekim", badge: "İş/Okul Çıkışı", availableCount: 2 },
  { id: "tue", dayName: "Salı", dateStr: "7 Ekim", badge: "Hızlı Akşam", availableCount: 2 },
  { id: "wed", dayName: "Çarşamba", dateStr: "8 Ekim", badge: "Hafta Ortası", availableCount: 3 },
].map(day => {
  const weekday = ({ fri: 5, sat: 6, sun: 0, mon: 1, tue: 2, wed: 3 } as Record<string, number>)[day.id];
  const date = upcomingDay(weekday);
  return { ...day, dateStr: date.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }), timestamp: date.getTime() };
});

export const MOCK_BUDDY_HOURS: Record<string, Array<{ name: string; avatar: string; hours: string; start: number; end: number }>> = {
  sat: [
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex", hours: "18:00 - 01:00", start: 18, end: 25 },
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", hours: "17:30 - 23:00", start: 17.5, end: 23 },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo", hours: "16:30 - 22:30", start: 16.5, end: 22.5 },
  ],
  fri: [
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex", hours: "19:00 - 00:00", start: 19, end: 24 },
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", hours: "18:30 - 22:30", start: 18.5, end: 22.5 },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo", hours: "20:00 - 01:00", start: 20, end: 25 },
  ],
  sun: [
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", hours: "13:00 - 19:00", start: 13, end: 19 },
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex", hours: "14:00 - 21:00", start: 14, end: 21 },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo", hours: "15:00 - 20:30", start: 15, end: 20.5 },
  ],
  mon: [
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex", hours: "19:30 - 22:30", start: 19.5, end: 22.5 },
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", hours: "19:00 - 22:00", start: 19, end: 22 },
  ],
  tue: [
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", hours: "20:00 - 23:00", start: 20, end: 23 },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo", hours: "19:30 - 22:30", start: 19.5, end: 22.5 },
  ],
  wed: [
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex", hours: "19:00 - 23:00", start: 19, end: 23 },
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", hours: "18:30 - 22:00", start: 18.5, end: 22 },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo", hours: "19:30 - 23:30", start: 19.5, end: 23.5 },
  ]
};

export const GroupMeetupPlanner: React.FC<GroupMeetupPlannerProps> = ({ 
  squad, 
  onBack, 
  onOpenSoloBored,
  initialChatMessages,
  onAddChatMessage
}) => {
  const storageKey = `plan-${squad?.id || "solo"}`;

  // Meetup Sequential Planning Phase: "idle" | "ideas" | "dates" | "locked"
  const [planningStep, setPlanningStep] = useStoredState<"idle" | "ideas" | "dates" | "locked">(`${storageKey}-planningStep`, 
    squad?.hasActivePlan ? "locked" : "idle"
  );

  // Modal controls with strict 3-phase flow:
  // Phase 1: "ideas_input" -> Phase 2: "activity_poll" -> Phase 3: "date_picker"
  const [showPlanningModal, setShowPlanningModal] = useState(false);
  const [activeModalStep, setActiveModalStep] = useState<"ideas_input" | "activity_poll" | "date_picker">("ideas_input");
  const [showStatsModal, setShowStatsModal] = useState(false);

  // Phase 1: Fikir Toplama (Metin kutusu öncelikli, yedek sistem önerisi)
  const [customIdeaText, setCustomIdeaText] = useState("");
  const [customCategory, setCustomCategory] = useState("Eğlence");
  const [showSystemPresets, setShowSystemPresets] = useState(false);
  const [userSubmittedIdea, setUserSubmittedIdea] = useState(false);
  const [memberIdeaStatuses, setMemberIdeaStatuses] = useState<{
    name: string;
    avatar: string;
    ideaTitle: string;
    isSubmitted: boolean;
  }[]>([
    { name: "Alex", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex", ideaTitle: "Neon Bowling & Arcade", isSubmitted: true },
    { name: "Sarah", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah", ideaTitle: "Rooftop Chill & Mocktails", isSubmitted: true },
    { name: "Leo", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo", ideaTitle: "Moda Sahilde Gün Batımı & Piknik", isSubmitted: true },
    { name: "Sen", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You", ideaTitle: "", isSubmitted: false },
  ]);

  // Attendees
  const [attendees, setAttendees] = useStoredState<string[]>(`${storageKey}-attendees`, 
    squad ? squad.members.slice(0, 4) : ["Sen", "Alex", "Sarah", "Leo"]
  );
  const [userJoined, setUserJoined] = useState(true);

  // Ideas pool (all alternatives gathered from members)
  const [ideas, setIdeas] = useStoredState<MeetupIdea[]>(`${storageKey}-ideas`, [
    {
      id: "idea-1",
      title: "Neon Bowling & Arcade",
      category: "Eğlence",
      suggestedBy: "Alex",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Alex",
      votes: 3,
      votedBy: ["Alex", "Sarah", "Leo"],
      image: "https://picsum.photos/seed/bowling/400/250"
    },
    {
      id: "idea-2",
      title: "Rooftop Chill & Mocktails",
      category: "Gece Vibe",
      suggestedBy: "Sarah",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Sarah",
      votes: 3,
      votedBy: ["Sarah", "Luna", "Sen"],
      image: "https://picsum.photos/seed/rooftop/400/250"
    },
    {
      id: "idea-3",
      title: "Moda Sahilde Gün Batımı & Piknik",
      category: "Açık Hava",
      suggestedBy: "Leo",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=Leo",
      votes: 2,
      votedBy: ["Leo", "Alex"],
      image: "https://picsum.photos/seed/sunset/400/250"
    }
  ]);

  // Selected & Confirmed idea for the plan
  const [selectedIdea, setSelectedIdea] = useState<MeetupIdea | null>(ideas[0]);
  const [confirmedWinningActivity, setConfirmedWinningActivity] = useState<MeetupIdea | null>(null);

  // Phase 3: Esnek ve Kaydırmalı Zaman/Tarih Seçici (Çoklu Gün Seçimi)
  const [selectedDayIds, setSelectedDayIds] = useState<string[]>(["fri", "sat"]);
  const [activeDayId, setActiveDayId] = useState<string>("sat");
  const [sliderStartHour, setSliderStartHour] = useState<number>(18);
  const [sliderEndHour, setSliderEndHour] = useState<number>(22);
  const [appliedToAllDaysToast, setAppliedToAllDaysToast] = useState(false);
  const [userIntervalsByDay, setUserIntervalsByDay] = useStoredState<Record<string, Array<{ id: string; label: string; start: string; end: string }>>>(`${storageKey}-availability`, {
    sat: [
      { id: "int-1", label: "Akşamüstü & Gece", start: "18:00", end: "22:30" },
      { id: "int-2", label: "Öğle Kahvesi", start: "14:00", end: "17:00" }
    ],
    fri: [
      { id: "int-3", label: "İş/Okul Çıkışı", start: "19:00", end: "23:30" }
    ],
    sun: [
      { id: "int-4", label: "Gündüz & Piknik", start: "13:00", end: "18:00" }
    ],
    mon: [
      { id: "int-5", label: "Hızlı Kahve", start: "19:30", end: "22:00" }
    ],
    tue: [
      { id: "int-6", label: "Akşam Chill", start: "20:00", end: "23:00" }
    ],
    wed: [
      { id: "int-7", label: "Tatlı & Sohbet", start: "19:00", end: "22:30" }
    ]
  });
  const [newIntervalStart, setNewIntervalStart] = useState("19:00");
  const [newIntervalEnd, setNewIntervalEnd] = useState("23:00");
  const [newIntervalLabel, setNewIntervalLabel] = useState("");
  const [showAddIntervalForm, setShowAddIntervalForm] = useState(false);

  // Dice rolling state
  const [isRollingDice, setIsRollingDice] = useState(false);
  const [diceWinner, setDiceWinner] = useState<MeetupIdea | null>(null);

  // Locked plan details
  const [lockedPlan, setLockedPlan] = useStoredState<{
    activity: string;
    category: string;
    image: string;
    dateTime: string;
    attendees: string[];
    targetTimestamp?: number;
  } | null>(`${storageKey}-locked`,
    squad?.hasActivePlan ? {
      activity: squad.activePlanTitle || "Hafta Sonu Buluşması",
      category: "Eğlence",
      image: "https://picsum.photos/seed/bowling/400/250",
      dateTime: "Cumartesi Akşamı (20:00)",
      attendees: squad.members
    } : null
  );

  // Countdown timer for locked plan
  const [timeLeft, setTimeLeft] = useState<{ days: number; hours: number; minutes: number; seconds: number }>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0
  });

  // Chat input
  const [typedMessage, setTypedMessage] = useState("");
  const chatBottomRef = useRef<HTMLDivElement>(null);

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialChatMessages || [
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
      text: "Aynen yaa! Kim plan başlatıyor? Hadi hemen organize olalım 🔥",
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
  ]);

  // Sync external chat messages (e.g. when event card is sent to squad)
  useEffect(() => {
    if (initialChatMessages && initialChatMessages.length > 0) {
      setChatMessages(initialChatMessages);
    }
  }, [initialChatMessages]);

  // Auto scroll chat to bottom
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, planningStep]);

  // Countdown tick
  useEffect(() => {
    if (planningStep !== "locked" || !lockedPlan?.targetTimestamp) return;
    const update = () => {
      const seconds = Math.max(0, Math.floor((lockedPlan.targetTimestamp! - Date.now()) / 1000));
      setTimeLeft({ days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24, minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60 });
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [planningStep, lockedPlan?.targetTimestamp]);

  // Send a chat message
  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!typedMessage.trim()) return;

    const newMessage: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: "Sen",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You",
      text: typedMessage.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, newMessage]);
    if (onAddChatMessage && squad) {
      onAddChatMessage(squad.id, newMessage);
    }
    setTypedMessage("");


  };

  // Toggle Join Plan
  const handleToggleJoin = () => {
    if (!userJoined) {
      setUserJoined(true);
      if (!attendees.includes("Sen")) {
        setAttendees(prev => [...prev, "Sen"]);
      }
      const joinMsg: ChatMessage = {
        id: `join-${Date.now()}`,
        sender: "Sen",
        avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You",
        text: "Ben kesin varım gençler! 🙋‍♂️ Fikirlerimi havuza atıyorum.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatMessages(prev => [...prev, joinMsg]);
      if (onAddChatMessage && squad) {
        onAddChatMessage(squad.id, joinMsg);
      }
      setActiveModalStep("ideas_input");
      setShowPlanningModal(true);
    } else {
      setActiveModalStep("ideas_input");
      setShowPlanningModal(true);
    }
  };

  // Start Meeting Process -> Emits interactive card into chat & Opens Step 1 (Ideas Input)
  const handleStartMeetupFlow = () => {
    const planCard: ChatMessage = {
      id: `plan-card-${Date.now()}`,
      sender: "Sen",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You",
      text: "Hafta sonu planı başlatan var! Kimler geliyor?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isPlanCard: true
    };
    setChatMessages(prev => [...prev, planCard]);
    if (onAddChatMessage && squad) {
      onAddChatMessage(squad.id, planCard);
    }
    setActiveModalStep("ideas_input");
    setShowPlanningModal(true);
  };

  // Phase 1: Submit User Custom Idea
  const handleSubmitUserIdea = () => {
    if (!customIdeaText.trim()) return;
    const ideaTitle = customIdeaText.trim();
    const newIdea: MeetupIdea = {
      id: `idea-${Date.now()}`,
      title: ideaTitle,
      category: customCategory,
      suggestedBy: "Sen",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You",
      votes: 1,
      votedBy: ["Sen"],
      image: `https://picsum.photos/seed/${encodeURIComponent(ideaTitle)}/400/250`
    };

    setIdeas(prev => [newIdea, ...prev]);
    setSelectedIdea(newIdea);
    setUserSubmittedIdea(true);
    setMemberIdeaStatuses(prev => prev.map(m => m.name === "Sen" ? { ...m, ideaTitle, isSubmitted: true } : m));
    setCustomIdeaText("");

    // Add to chat
    const newChatMsg: ChatMessage = {
      id: `idea-chat-${Date.now()}`,
      sender: "Sen",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You",
      text: `Havuza fikrimi attım: "${newIdea.title}" 🚀`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setChatMessages(prev => [...prev, newChatMsg]);
    if (onAddChatMessage && squad) {
      onAddChatMessage(squad.id, newChatMsg);
    }
  };

  // Phase 1: Pick from secondary system suggestions
  const handleSelectPresetSuggestion = (preset: typeof PRESET_IDEAS[0]) => {
    setCustomIdeaText(preset.title);
    setCustomCategory(preset.category);
    setShowSystemPresets(false);
  };

  // Phase 1 -> Phase 2: Move to Big Event Poll once ideas are in
  const handleProceedToPoll = () => {
    setActiveModalStep("activity_poll");
  };

  // Vote for an idea in Phase 2
  const toggleVoteIdea = (ideaId: string) => {
    setDiceWinner(null);
    setIdeas(prev => prev.map(idea => {
      if (idea.id === ideaId) {
        const hasVoted = idea.votedBy.includes("Sen");
        const votedBy = hasVoted ? idea.votedBy.filter(u => u !== "Sen") : [...idea.votedBy, "Sen"];
        return {
          ...idea,
          votes: votedBy.length,
          votedBy
        };
      }
      return idea;
    }));
  };

  // Phase 2: Roll dice for winner / tie breaker
  const handleRollDice = () => {
    if (ideas.length === 0 || isRollingDice) return;
    setIsRollingDice(true);
    let counter = 0;
    const maxTicks = 14;
    const interval = setInterval(() => {
      const leaders = ideas.filter(idea => idea.votedBy.length === Math.max(...ideas.map(i => i.votedBy.length)));
      const randomIdx = Math.floor(Math.random() * leaders.length);
      setDiceWinner(leaders[randomIdx]);
      setSelectedIdea(leaders[randomIdx]);
      counter++;
      if (counter >= maxTicks) {
        clearInterval(interval);
        const finalWinner = leaders[Math.floor(Math.random() * leaders.length)];
        setDiceWinner(finalWinner);
        setSelectedIdea(finalWinner);
        setIsRollingDice(false);
      }
    }, 85);
  };

  // Phase 2 -> Phase 3: Confirms winning activity and opens flexible/sliding date picker
  const handleConfirmActivityAndProceedToDates = () => {
    const highestVotes = Math.max(...ideas.map(idea => idea.votedBy.length));
    const leaders = ideas.filter(idea => idea.votedBy.length === highestVotes);
    const winner = leaders.find(idea => idea.id === diceWinner?.id)
      || leaders.find(idea => idea.id === selectedIdea?.id)
      || leaders[0];
    if (!winner) return;
    setConfirmedWinningActivity(winner);
    setSelectedIdea(winner);
    setActiveModalStep("date_picker");

    // Announce winner in chat
    const pollResultMsg: ChatMessage = {
      id: `poll-result-${Date.now()}`,
      sender: "Sistem 🏆",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=CrownBot",
      text: `ETKİNLİK KESİNLEŞTİ! 🏆 Anketin kazananı: "${winner.title}". Şimdi ortak zamanı kilitliyoruz!`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setChatMessages(prev => [...prev, pollResultMsg]);
  };



  // Lock the plan
  const handleLockPlan = (explicitSlot?: { dayName: string; dateStr: string; title: string; timeRange: string }) => {
    const slotToUse = explicitSlot;
    const confirmedActivity = selectedIdea || ideas[0] || {
      title: "Hafta Sonu Buluşması",
      category: "Buluşma",
      image: "https://picsum.photos/seed/meetup/400/250"
    };

    const finalDateTime = slotToUse 
      ? `${slotToUse.dayName} (${slotToUse.dateStr}) • ${slotToUse.title} [${slotToUse.timeRange}]` 
      : "Cumartesi Akşamı (18:00 - 22:00)";

    const planData = {
      activity: confirmedActivity.title,
      category: confirmedActivity.category,
      image: confirmedActivity.image || "https://picsum.photos/seed/vibe/400/250",
      dateTime: finalDateTime,
      attendees: [...attendees, "Sen"].filter((v, i, a) => a.indexOf(v) === i)
    };

    setLockedPlan(planData);
    setPlanningStep("locked");
    setShowPlanningModal(false);

    // Drop locked card in chat
    const lockedMsg: ChatMessage = {
      id: `locked-${Date.now()}`,
      sender: "Sistem 🔒",
      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=LockBot",
      text: `PLAN KİLİTLENDİ! 🎉 "${confirmedActivity.title}" için ortak zaman: ${finalDateTime}. Hazırlanın!`,
      timestamp: "Şimdi"
    };
    setChatMessages(prev => [...prev, lockedMsg]);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-145px)] max-h-[850px] organic-card bg-navy-900 border border-white/10 shadow-2xl overflow-hidden relative">
      
      {/* 1. CHAT HEADER (WhatsApp / Telegram style) */}
      <div className="p-4 bg-navy-800/95 border-b border-white/10 flex items-center justify-between shrink-0 relative z-20">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-periwinkle transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div className="relative">
            <div className="w-11 h-11 rounded-2xl bg-navy-900 border border-cyan/40 flex items-center justify-center text-xl shadow-inner">
              {squad?.emoji || "🔥"}
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-navy-900" />
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-black text-white leading-tight">
                {squad?.name || "Hafta Sonu Tayfası"}
              </h2>
              {planningStep === "locked" && (
                <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5" /> Kilitlendi
                </span>
              )}
            </div>
            <p className="text-[11px] text-periwinkle/50">
              {attendees.join(", ")}
            </p>
          </div>
        </div>

        {/* Top Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Squad Stats / Vibe Özeti Button */}
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => setShowStatsModal(true)}
            className="py-2 px-3 rounded-full bg-cyan/15 hover:bg-cyan/25 border border-cyan/35 text-cyan font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_15px_rgba(34,211,238,0.2)] transition-all"
            title="Grup Vibe İstatistikleri & Rozetler"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Vibe Özeti</span>
            <span className="sm:hidden">Özet</span>
          </motion.button>

          {/* Top "Hadi Buluşalım!" CTA Button */}
          {planningStep !== "locked" ? (
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={handleStartMeetupFlow}
              className="py-2 px-3.5 rounded-full bg-gradient-to-r from-cyan via-accent to-periwinkle text-navy-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_20px_rgba(34,211,238,0.4)]"
            >
              <Sparkles className="w-3.5 h-3.5 fill-navy-950 text-navy-950 animate-pulse" />
              <span>Hadi Buluşalım!</span>
            </motion.button>
          ) : (
            <button
              onClick={() => {
                setPlanningStep("idle");
                setLockedPlan(null);
              }}
              className="py-1.5 px-3 rounded-full bg-white/5 hover:bg-white/10 text-periwinkle/60 text-xs font-bold transition-all border border-white/5 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Yeniden Planla</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. CHAT STREAM (Message Timeline) */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 no-scrollbar bg-navy-950/40">
        
        {/* INTERACTIVE SQUAD WRAPPED / VIBE ÖZETİ PINNED BANNER */}
        <motion.div
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          onClick={() => setShowStatsModal(true)}
          className="p-3.5 rounded-2xl bg-gradient-to-r from-cyan/15 via-navy-900 to-purple-600/15 border border-cyan/35 hover:border-cyan/60 cursor-pointer flex items-center justify-between gap-3 shadow-lg group transition-all"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan/20 border border-cyan/40 flex items-center justify-center text-cyan shrink-0 group-hover:rotate-12 transition-transform shadow-inner">
              <BarChart3 className="w-4 h-4 text-cyan" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-black uppercase tracking-wider text-cyan">Squad Wrapped 2026</span>
                <span className="text-[9px] font-bold text-amber-300 bg-amber-400/15 px-2 py-0.2 rounded border border-amber-400/30">12 Buluşma 🚀</span>
                <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/15 px-1.5 py-0.2 rounded hidden sm:inline">%92 Sadakat</span>
              </div>
              <p className="text-xs text-white font-bold truncate mt-0.5">
                {squad?.name || "Hafta Sonu Tayfası"} • Vibe Dağılımı (%55 Sakin, %35 Gece) & Rozetler
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-black text-cyan group-hover:translate-x-1 transition-transform shrink-0 bg-cyan/10 px-3 py-1 rounded-xl border border-cyan/20">
            <span>Karneni Gör ➔</span>
          </div>
        </motion.div>

        {/* Welcome / Group Info Card */}
        <div className="text-center py-1">
          <div className="inline-block py-1 px-3 rounded-full bg-white/5 border border-white/5 text-[10px] font-semibold text-periwinkle/40">
            {squad?.description || "Grup içi buluşma ve anlık mesajlaşma"}
          </div>
        </div>

        {/* Chat Messages */}
        {chatMessages.map(msg => {
          const isMe = msg.sender === "Sen";
          const isSystem = msg.sender.includes("Sistem") || msg.sender.includes("LockBot");

          if (isSystem) {
            return (
              <div key={msg.id} className="flex justify-center my-3">
                <div className="bg-emerald-500/15 border border-emerald-500/30 rounded-2xl py-2 px-4 text-xs text-emerald-300 font-bold max-w-sm text-center shadow-lg">
                  {msg.text}
                </div>
              </div>
            );
          }

          if (msg.isPlanCard) {
            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="my-3 p-5 rounded-3xl bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950 border-2 border-cyan/40 shadow-[0_0_30px_rgba(34,211,238,0.25)] space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan/20 text-cyan border border-cyan/30 flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-cyan animate-pulse" />
                      <span>Buluşma Planı</span>
                    </span>
                  </div>
                  <span className="text-[10px] text-periwinkle/50">{msg.timestamp}</span>
                </div>

                <div>
                  <h4 className="text-base font-black text-white leading-snug">
                    Hafta sonu planı başlatan var! Kimler geliyor? 🔥
                  </h4>
                  <p className="text-xs text-periwinkle/70 mt-1">
                    Önce mekan/aktivite fikirlerini havuza atalım, ardından en çok uyuşan esnek zamanı oylayalım.
                  </p>
                </div>

                {/* Attendees list */}
                <div className="flex items-center justify-between py-2 border-y border-white/5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-periwinkle/80">Katılanlar ({attendees.length}):</span>
                    <div className="flex -space-x-2 overflow-hidden">
                      {attendees.map(name => (
                        <img 
                          key={name}
                          src={`https://api.dicebear.com/7.x/bottts/svg?seed=${name}`}
                          alt={name}
                          title={name}
                          className="w-7 h-7 rounded-full border-2 border-navy-900 bg-navy-800"
                        />
                      ))}
                    </div>
                  </div>
                  <span className="text-xs font-black text-cyan bg-cyan/10 px-2 py-0.5 rounded-full border border-cyan/20">
                    {ideas.length} Fikir Havuzda
                  </span>
                </div>

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <button
                    onClick={handleToggleJoin}
                    className={`flex-1 py-3 px-4 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                      userJoined
                        ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                        : "bg-cyan text-navy-950 hover:bg-cyan/90 shadow-[0_0_15px_rgba(34,211,238,0.3)]"
                    }`}
                  >
                    <Check className="w-4 h-4 stroke-[3]" />
                    <span>{userJoined ? "Ben Varım! ✅" : "Ben de Varım! 🙋‍♂️"}</span>
                  </button>

                  <button
                    onClick={() => {
                      setActiveModalStep("ideas_input");
                      setShowPlanningModal(true);
                    }}
                    className="py-3 px-4 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all border border-white/10"
                  >
                    <span>Fikir & Tarih Seç ➔</span>
                  </button>
                </div>
              </motion.div>
            );
          }

          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex items-end gap-2 ${isMe ? "justify-end" : "justify-start"}`}
            >
              {!isMe && (
                <img 
                  src={msg.avatar} 
                  alt={msg.sender} 
                  className="w-7 h-7 rounded-full bg-navy-800 border border-white/10 shrink-0 mb-1" 
                />
              )}

              <div className={`max-w-[78%] rounded-2xl px-3.5 py-2.5 text-xs shadow-md ${
                isMe 
                  ? "bg-gradient-to-r from-cyan to-accent text-navy-950 font-medium rounded-br-none" 
                  : "bg-navy-800/90 text-periwinkle-light border border-white/10 rounded-bl-none"
              }`}>
                {!isMe && (
                  <div className="font-bold text-accent text-[11px] mb-0.5">
                    {msg.sender}
                  </div>
                )}

                {/* Normal Text */}
                {msg.text && (
                  <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                )}

                {/* Rich Event Card sent from Events tab! */}
                {msg.eventCard && (
                  <div className="mt-2.5 p-3 rounded-xl bg-navy-950/60 border border-white/10 text-white space-y-2">
                    <div className="flex items-center gap-2">
                      <Ticket className="w-4 h-4 text-cyan" />
                      <span className="text-[10px] font-black uppercase tracking-wider text-cyan">
                        Önerilen Etkinlik
                      </span>
                    </div>
                    <div className="font-bold text-sm text-white">{msg.eventCard.title}</div>
                    <div className="text-[11px] text-periwinkle/70 flex items-center justify-between">
                      <span>{msg.eventCard.date}</span>
                      <span className="text-cyan font-bold">{msg.eventCard.price}</span>
                    </div>
                    <button
                      onClick={() => {
                        const eventTitle = msg.eventCard!.title;
                        const eventCategory = msg.eventCard!.category;
                        if (!ideas.some(i => i.title === eventTitle)) {
                          const newIdea: MeetupIdea = {
                            id: `event-${Date.now()}`,
                            title: eventTitle,
                            category: eventCategory,
                            suggestedBy: "Sen",
                            avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=You",
                            votes: 1,
                            votedBy: ["Sen"],
                            image: msg.eventCard!.image || "https://picsum.photos/seed/eventcard/400/250"
                          };
                          setIdeas(prev => [newIdea, ...prev]);
                          setSelectedIdea(newIdea);
                        }
                        setUserSubmittedIdea(true);
                        setShowPlanningModal(true);
                        setActiveModalStep("ideas_input");
                      }}
                      className="w-full py-1.5 rounded-lg bg-cyan text-navy-950 font-black text-[10px] uppercase tracking-wider hover:bg-cyan/90 transition-all flex items-center justify-center gap-1 mt-1"
                    >
                      <Plus className="w-3 h-3 stroke-[3]" />
                      <span>Bu Fikri Havuza Ekle</span>
                    </button>
                  </div>
                )}

                <div className={`text-[9px] mt-1 text-right ${isMe ? "text-navy-950/60" : "text-periwinkle/40"}`}>
                  {msg.timestamp}
                </div>
              </div>
            </motion.div>
          );
        })}

        {/* LOCKED PLAN BANNER IN CHAT (If plan is locked) */}
        {planningStep === "locked" && lockedPlan && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="my-3 p-5 rounded-3xl bg-gradient-to-b from-navy-800 to-navy-900 border-2 border-emerald-500/40 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[9px] font-black uppercase tracking-widest text-emerald-400">Buluşma Netleşti</span>
                  <h4 className="text-lg font-black text-white">PLAN KİLİTLENDİ 🔒</h4>
                </div>
              </div>
            </div>

            {/* Live Countdown */}
            <div className="bg-navy-950/80 border border-white/10 rounded-2xl p-3 text-center space-y-1.5">
              <span className="text-[9px] font-black uppercase tracking-widest text-cyan">Buluşmaya Geri Sayım</span>
              <div className="grid grid-cols-4 gap-1.5 max-w-[260px] mx-auto">
                {[
                  { label: "GÜN", val: timeLeft.days },
                  { label: "SAAT", val: timeLeft.hours },
                  { label: "DK", val: timeLeft.minutes },
                  { label: "SN", val: timeLeft.seconds },
                ].map(t => (
                  <div key={t.label} className="bg-navy-800 border border-white/5 rounded-xl py-1 px-1.5">
                    <div className="text-base font-black text-cyan font-mono">{String(t.val).padStart(2, "0")}</div>
                    <div className="text-[7px] text-periwinkle/40 font-bold">{t.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Locked Info */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-white text-sm">{lockedPlan.activity}</span>
                <span className="text-[9px] font-bold text-cyan bg-cyan/15 px-2 py-0.5 rounded">{lockedPlan.category}</span>
              </div>
              <div className="flex items-center gap-2 text-periwinkle/80">
                <Calendar className="w-3.5 h-3.5 text-cyan" />
                <span className="font-semibold">{lockedPlan.dateTime}</span>
              </div>
            </div>
          </motion.div>
        )}

        <div ref={chatBottomRef} />
      </div>

      {/* 3. CHAT INPUT BAR (WhatsApp style text bar) */}
      <form onSubmit={handleSendMessage} className="p-3 bg-navy-800/90 border-t border-white/10 flex items-center gap-2 shrink-0">
        <input
          type="text"
          value={typedMessage}
          onChange={(e) => setTypedMessage(e.target.value)}
          placeholder={`${squad?.name || "Gruba"} mesaj yaz...`}
          className="flex-1 py-3 px-4 rounded-2xl bg-navy-900 border border-white/10 text-white placeholder-periwinkle/40 text-xs focus:outline-none focus:border-cyan transition-colors"
        />

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          type="submit"
          disabled={!typedMessage.trim()}
          className="w-11 h-11 rounded-2xl bg-cyan hover:bg-cyan/90 disabled:opacity-40 text-navy-950 flex items-center justify-center shadow-lg transition-all shrink-0"
        >
          <Send className="w-4 h-4" />
        </motion.button>
      </form>

      {/* --- SIRALI BULUŞMA MODALI: 1. ADIM (FİKİR) -> 2. ADIM (ESNEK TARİH) --- */}
      <AnimatePresence>
        {showPlanningModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[160] bg-navy-950/85 backdrop-blur-xl flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="w-full max-w-xl bg-navy-900 border border-white/15 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
            >
              {/* Modal Header with Strict 3-Phase Progress */}
              <div className="p-5 border-b border-white/10 bg-white/5 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan/15 text-cyan border border-cyan/30">
                      {activeModalStep === "ideas_input" && "1. AŞAMA • FİKİR TOPLAMA ✍️"}
                      {activeModalStep === "activity_poll" && "2. AŞAMA • BÜYÜK ETKİNLİK ANKETİ 🗳️"}
                      {activeModalStep === "date_picker" && "3. AŞAMA • ESNEK & KAYDIRMALI ZAMAN ⏰"}
                    </span>
                    <span className="text-[10px] text-periwinkle/40 font-bold">
                      {activeModalStep === "ideas_input" && "Aşama 1 / 3"}
                      {activeModalStep === "activity_poll" && "Aşama 2 / 3"}
                      {activeModalStep === "date_picker" && "Aşama 3 / 3"}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-white mt-1">
                    {activeModalStep === "ideas_input" && "Aklındaki Mekan veya Aktivite"}
                    {activeModalStep === "activity_poll" && "Büyük Etkinlik Anketi"}
                    {activeModalStep === "date_picker" && `Ortak Zaman: ${confirmedWinningActivity?.title || selectedIdea?.title}`}
                  </h3>
                </div>

                <button
                  onClick={() => setShowPlanningModal(false)}
                  className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-periwinkle transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* MODAL BODY */}
              <div className="flex-1 overflow-y-auto p-5 space-y-5 no-scrollbar">

                {/* ============================================================== */}
                {/* 1. AŞAMA: FİKİR TOPLAMA (ÖNCE YAZMA, YEDEKTE SİSTEM ÖNERİSİ)     */}
                {/* ============================================================== */}
                {activeModalStep === "ideas_input" && (
                  <div className="space-y-5">
                    
                    {/* Direct Text Box (Primary focus) */}
                    <div className="p-4 rounded-3xl bg-navy-950/70 border border-cyan/30 space-y-3.5 shadow-lg">
                      <div className="space-y-1">
                        <label className="text-xs font-black uppercase tracking-wider text-cyan flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Aklındaki mekan veya aktivite ne?</span>
                        </label>
                        <p className="text-[11px] text-periwinkle/60">
                          Örn: Bostanlı gün batımı, bowling, kahve, Karaköy rooftop, piknik...
                        </p>
                      </div>

                      <div className="space-y-2">
                        <textarea
                          rows={2}
                          value={customIdeaText}
                          onChange={(e) => setCustomIdeaText(e.target.value)}
                          placeholder="Aklındaki fikri buraya yaz..."
                          className="w-full p-3.5 rounded-2xl bg-white/5 border border-white/15 text-white placeholder-periwinkle/30 text-sm focus:outline-none focus:border-cyan transition-all resize-none shadow-inner"
                        />

                        {/* Category chips */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-periwinkle/50 font-bold mr-1">Kategori:</span>
                          {["Eğlence", "Yemek & Kahve", "Açık Hava", "Gece Vibe", "Sıcak Ortam"].map(c => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setCustomCategory(c)}
                              className={`py-1 px-2.5 rounded-xl text-[10px] font-bold transition-all ${
                                customCategory === c ? "bg-cyan text-navy-950 font-black shadow" : "bg-white/5 text-periwinkle/60 hover:text-white"
                              }`}
                            >
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleSubmitUserIdea}
                        disabled={!customIdeaText.trim()}
                        className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan via-accent to-periwinkle text-navy-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(34,211,238,0.35)] disabled:opacity-40 transition-all active:scale-[0.98]"
                      >
                        <Send className="w-4 h-4" />
                        <span>Fikrimi Havuza Gönder 🚀</span>
                      </button>
                    </div>

                    {/* Secondary Link: Aklına bir şey gelmedi mi? Bizden fikir al ➔ */}
                    <div className="text-center pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowSystemPresets(prev => !prev)}
                        className="text-xs font-bold text-cyan/90 hover:text-cyan hover:underline inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-cyan" />
                        <span>Aklına bir şey gelmedi mi? Bizden fikir al ➔</span>
                      </button>

                      {/* Expandable Preset Cards Drawer */}
                      <AnimatePresence>
                        {showSystemPresets && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-3 text-left overflow-hidden space-y-2 p-3.5 rounded-2xl bg-white/5 border border-white/10"
                          >
                            <span className="text-[10px] font-black uppercase text-periwinkle/70 block">
                              Seçmek için tıkla (Kutuya aktarılır):
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {PRESET_IDEAS.map(preset => (
                                <div
                                  key={preset.title}
                                  onClick={() => handleSelectPresetSuggestion(preset)}
                                  className="p-2.5 rounded-xl bg-white/5 hover:bg-cyan/15 hover:border-cyan/40 border border-white/5 transition-all cursor-pointer flex items-center gap-2.5 group"
                                >
                                  <img src={preset.image} alt={preset.title} className="w-9 h-9 rounded-lg object-cover" />
                                  <div className="min-w-0 flex-1">
                                    <span className="text-[8px] font-black uppercase text-cyan block truncate">{preset.category}</span>
                                    <h6 className="text-[11px] font-bold text-white truncate group-hover:text-cyan transition-colors">{preset.title}</h6>
                                  </div>
                                  <Plus className="w-3.5 h-3.5 text-cyan shrink-0 opacity-70 group-hover:opacity-100" />
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Waiting Status Indicator: Herkes fikrini girene kadar süreç beklemede kalsın */}
                    <div className="p-4 rounded-3xl bg-navy-950/70 border border-white/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-cyan" />
                          <span className="text-xs font-black text-white">
                            Grup Fikir Durumu ({memberIdeaStatuses.filter(m => m.isSubmitted).length}/{memberIdeaStatuses.length} Kişi)
                          </span>
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          memberIdeaStatuses.every(m => m.isSubmitted)
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : "bg-amber-500/15 text-amber-300 border border-amber-500/20"
                        }`}>
                          {memberIdeaStatuses.every(m => m.isSubmitted) ? "Herkes Fikrini Girdi! 🎉" : "Fikirler Bekleniyor ⏳"}
                        </span>
                      </div>

                      {/* Member list chips */}
                      <div className="grid grid-cols-2 gap-2">
                        {memberIdeaStatuses.map(member => (
                          <div
                            key={member.name}
                            className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 ${
                              member.isSubmitted
                                ? "bg-white/5 border-emerald-500/30"
                                : "bg-white/5 border-white/5 opacity-60"
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <img src={member.avatar} alt={member.name} className="w-6 h-6 rounded-full bg-navy-900 border border-white/10 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-white block truncate">{member.name}</span>
                                <span className="text-[9px] text-periwinkle/60 block truncate">
                                  {member.isSubmitted ? member.ideaTitle : "Yazıyor..."}
                                </span>
                              </div>
                            </div>

                            {member.isSubmitted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                            ) : (
                              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Step 1 Action Footer */}
                    <div className="pt-2 space-y-2">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handleProceedToPoll}
                        className="w-full py-4 rounded-2xl bg-gradient-to-r from-cyan via-accent to-periwinkle text-navy-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(34,211,238,0.4)]"
                      >
                        <span>Fikirler Tamam! ➔ 2. Aşama: Büyük Etkinlik Anketi</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </motion.button>

                      {!userSubmittedIdea && (
                        <p className="text-[10px] text-center text-periwinkle/50">
                          (Dilersen kendi fikrini girmeden de doğrudan anket oylamasına geçebilirsin)
                        </p>
                      )}
                    </div>

                  </div>
                )}

                {/* ============================================================== */}
                {/* 2. AŞAMA: BÜYÜK ETKİNLİK ANKETİ (ÖNCE ETKİNLİK KESİNLEŞSİN)     */}
                {/* ============================================================== */}
                {activeModalStep === "activity_poll" && (
                  <div className="space-y-4">
                    
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <Award className="w-5 h-5 text-cyan" />
                        <div>
                          <h4 className="text-xs font-black text-white">Grup Etkinlik Oylaması 🗳️</h4>
                          <p className="text-[10px] text-periwinkle/60">
                            Tüm alternatifler aşağıda. En çok oy alan etkinlik kesinleşecek!
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setActiveModalStep("ideas_input")}
                        className="text-[11px] font-bold text-periwinkle/60 hover:text-white underline"
                      >
                        + Fikir Ekle
                      </button>
                    </div>

                    {/* All Alternatives List (Alt alta oylama) */}
                    <div className="space-y-2.5 max-h-[290px] overflow-y-auto no-scrollbar">
                      {ideas.map((idea) => {
                        const hasVoted = idea.votedBy.includes("Sen");
                        const isLeading = (selectedIdea?.id === idea.id) || (diceWinner?.id === idea.id);

                        return (
                          <div
                            key={idea.id}
                            onClick={() => { setDiceWinner(null); setSelectedIdea(idea); }}
                            className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                              isLeading 
                                ? "bg-cyan/15 border-cyan shadow-[0_0_15px_rgba(34,211,238,0.25)]" 
                                : "bg-white/5 border-white/5 hover:border-white/15"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {idea.image && (
                                <img src={idea.image} alt={idea.title} className="w-12 h-12 rounded-xl object-cover shrink-0" />
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[8px] font-black uppercase text-cyan bg-cyan/10 px-1.5 py-0.5 rounded">
                                    {idea.category}
                                  </span>
                                  <span className="text-[10px] text-periwinkle/60 font-semibold">
                                    Öneren: @{idea.suggestedBy}
                                  </span>
                                </div>
                                <h5 className="font-bold text-xs text-white mt-0.5 leading-snug truncate">
                                  {idea.title}
                                </h5>

                                {/* Voters avatars stack */}
                                <div className="flex items-center gap-1.5 mt-1.5">
                                  <div className="flex -space-x-1.5">
                                    {idea.votedBy.map(voter => (
                                      <img
                                        key={voter}
                                        src={`https://api.dicebear.com/7.x/bottts/svg?seed=${voter}`}
                                        alt={voter}
                                        title={voter}
                                        className="w-4 h-4 rounded-full bg-navy-900 border border-white/20 object-cover"
                                      />
                                    ))}
                                  </div>
                                  <span className="text-[9px] text-periwinkle/50">
                                    {idea.votes} oy aldı
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleVoteIdea(idea.id);
                                }}
                                className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                                  hasVoted ? "bg-pink-500/20 text-pink-400 border border-pink-500/30" : "bg-white/5 text-periwinkle/60 hover:text-white"
                                }`}
                              >
                                <Heart className={`w-3.5 h-3.5 ${hasVoted ? "fill-pink-500 text-pink-500" : ""}`} />
                                <span>{idea.votes}</span>
                              </button>

                              <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                                isLeading ? "bg-cyan text-navy-950 font-black shadow" : "bg-white/5 text-periwinkle/40"
                              }`}>
                                {isLeading ? "Seçili 🏆" : "Seç"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Zar / Çark Eşitlik Çözücü */}
                    <div className="p-3.5 rounded-2xl bg-gradient-to-r from-cyan/10 via-accent/10 to-purple-500/10 border border-cyan/30 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-cyan/20 border border-cyan/40 flex items-center justify-center text-cyan shrink-0">
                          <Dices className="w-5 h-5" />
                        </div>
                        <div>
                          <h6 className="text-xs font-black text-white">Eşitlik mi var? Zarı Çevir! 🎲</h6>
                          <p className="text-[10px] text-periwinkle/60">
                            {diceWinner ? `Zarın seçimi: "${diceWinner.title}" 🎉` : "Eşit oylu liderler arasından zar atın"}
                          </p>
                        </div>
                      </div>

                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={handleRollDice}
                        disabled={isRollingDice}
                        className="py-2 px-3.5 rounded-full bg-cyan text-navy-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-md shrink-0"
                      >
                        <motion.div animate={isRollingDice ? { rotate: [0, 360, 720] } : {}} transition={{ duration: 0.8 }}>
                          <Dices className="w-3.5 h-3.5" />
                        </motion.div>
                        <span>{isRollingDice ? "Dönüyor..." : "Zarı At"}</span>
                      </motion.button>
                    </div>

                    {/* Winning Activity Confirmation Banner */}
                    <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 block">
                            Kesinleştirilecek Etkinlik
                          </span>
                          <h5 className="text-xs font-black text-white truncate">
                            {selectedIdea?.title || "Bir etkinlik seçin"}
                          </h5>
                        </div>
                      </div>

                      <span className="text-[9px] font-bold text-emerald-300 bg-emerald-500/20 px-2 py-0.5 rounded shrink-0">
                        {selectedIdea?.votes || 0} Oy
                      </span>
                    </div>

                    {/* Step 2 Footer Navigation: KESİNLEŞMEDEN ASLA TARİH SEÇİMİNE GEÇİLMEZ */}
                    <div className="pt-2 flex gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveModalStep("ideas_input")}
                        className="py-3 px-4 rounded-2xl bg-white/5 hover:bg-white/10 text-periwinkle text-xs font-bold border border-white/10 transition-colors"
                      >
                        Geri
                      </button>

                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={handleConfirmActivityAndProceedToDates}
                        className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-cyan to-periwinkle text-navy-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(52,211,153,0.35)]"
                      >
                        <span>Etkinliği Kesinleştir & Tarih Seçimine Geç</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </motion.button>
                    </div>

                  </div>
                )}

                {/* ============================================================== */}
                {/* 3. AŞAMA: ESNEK VE KAYDIRMALI ZAMAN/TARİH SEÇİCİ (ÇOKLU GÜN)      */}
                {/* ============================================================== */}
                {activeModalStep === "date_picker" && (() => {
                  const selectedDays = SCROLLABLE_DAYS.filter(d => selectedDayIds.includes(d.id));
                  const safeSelectedDays = selectedDays.length > 0 ? selectedDays : [SCROLLABLE_DAYS[1]];
                  const activeDay = SCROLLABLE_DAYS.find(d => d.id === activeDayId) || safeSelectedDays[0] || SCROLLABLE_DAYS[1];
                  const buddyHours = MOCK_BUDDY_HOURS[activeDay.id] || MOCK_BUDDY_HOURS.sat;
                  const currentIntervals = userIntervalsByDay[activeDay.id] || [];

                  const slotsForDay = (dayId: string) => {
                    const intervals = dayId === activeDay.id
                      ? [{ start: sliderStartHour, end: sliderEndHour }]
                      : (userIntervalsByDay[dayId] || []).map(i => ({ start: parseTime(i.start), end: parseTime(i.end) }));
                    const hours = MOCK_BUDDY_HOURS[dayId] || [];
                    return intersectAvailability([intervals, ...hours.map(member => [{ start: member.start, end: member.end }])]);
                  };
                  const candidates = safeSelectedDays.flatMap(day => slotsForDay(day.id).map(slot => ({ day, slot })))
                    .sort((a, b) => (b.slot.end - b.slot.start) - (a.slot.end - a.slot.start) || a.day.timestamp - b.day.timestamp);
                  const best = candidates[0];
                  const bestDay = best?.day || activeDay;
                  const bestDayOverlap = best ? `${formatTime(best.slot.start)} - ${formatTime(best.slot.end)}` : "Ortak zaman bulunamadı";

                  const winningActivityTitle = confirmedWinningActivity?.title || selectedIdea?.title || "Hafta Sonu Buluşması";
                  const winningActivityCategory = confirmedWinningActivity?.category || selectedIdea?.category || "Eğlence";

                  const handleToggleDaySelect = (dayId: string) => {
                    setSelectedDayIds(prev => {
                      const isAlready = prev.includes(dayId);
                      if (isAlready) {
                        if (prev.length <= 1) return prev; // Keep at least one selected
                        const next = prev.filter(id => id !== dayId);
                        if (activeDayId === dayId) {
                          setActiveDayId(next[0]);
                        }
                        return next;
                      } else {
                        setActiveDayId(dayId);
                        return [...prev, dayId];
                      }
                    });
                  };

                  const handleSelectPresetDays = (type: "weekend" | "all" | "weekdays") => {
                    if (type === "weekend") {
                      setSelectedDayIds(["fri", "sat", "sun"]);
                      setActiveDayId("sat");
                    } else if (type === "all") {
                      setSelectedDayIds(SCROLLABLE_DAYS.map(d => d.id));
                      setActiveDayId("sat");
                    } else if (type === "weekdays") {
                      setSelectedDayIds(["mon", "tue", "wed"]);
                      setActiveDayId("wed");
                    }
                  };

                  const handleApplyHoursToAllSelectedDays = () => {
                    setUserIntervalsByDay(prev => {
                      const updated = { ...prev };
                      const currentInterv = prev[activeDay.id] || [
                        { id: `int-${Date.now()}`, label: "Müsait Aralık", start: `${sliderStartHour}:00`, end: `${sliderEndHour}:00` }
                      ];
                      selectedDayIds.forEach(dayId => {
                        updated[dayId] = currentInterv.map(i => ({ ...i, id: `int-${dayId}-${Math.random()}` }));
                      });
                      return updated;
                    });
                    setAppliedToAllDaysToast(true);
                    setTimeout(() => setAppliedToAllDaysToast(false), 2500);
                  };

                  const handleLockFinalPlan = () => {
                    if (!best) return;
                    const finalDateTime = `${bestDay.dayName} (${bestDay.dateStr}) • ${bestDayOverlap}`;
                    const planData = {
                      activity: winningActivityTitle,
                      category: winningActivityCategory,
                      image: confirmedWinningActivity?.image || selectedIdea?.image || "https://picsum.photos/seed/vibe/400/250",
                      targetTimestamp: bestDay.timestamp + best.slot.start * 3600000,
                      dateTime: finalDateTime,
                      attendees: [...attendees, "Sen"].filter((v, i, a) => a.indexOf(v) === i)
                    };

                    setLockedPlan(planData);
                    setPlanningStep("locked");
                    setShowPlanningModal(false);

                    const multiDayNote = safeSelectedDays.length > 1
                      ? ` (${safeSelectedDays.map(d => d.dayName).join(", ")} arasından)`
                      : "";

                    // Drop locked announcement in chat
                    const lockedMsg: ChatMessage = {
                      id: `locked-${Date.now()}`,
                      sender: "Sistem 🔒",
                      avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=LockBot",
                      text: `PLAN KİLİTLENDİ! 🎉 "${winningActivityTitle}" için seçilen ortak zaman${multiDayNote}: ${finalDateTime}. Hazırlanın!`,
                      timestamp: "Şimdi"
                    };
                    setChatMessages(prev => [...prev, lockedMsg]);
                    if (onAddChatMessage && squad) onAddChatMessage(squad.id, lockedMsg);
                  };

                  const handleAddInterval = () => {
                    if (!newIntervalStart || !newIntervalEnd || !(parseTime(newIntervalEnd) > parseTime(newIntervalStart))) return;
                    const newInterval = {
                      id: `int-${Date.now()}`,
                      label: newIntervalLabel.trim() || `${newIntervalStart} - ${newIntervalEnd}`,
                      start: newIntervalStart,
                      end: newIntervalEnd
                    };
                    setUserIntervalsByDay(prev => ({
                      ...prev,
                      [activeDay.id]: [...(prev[activeDay.id] || []), newInterval]
                    }));
                    setNewIntervalLabel("");
                    setShowAddIntervalForm(false);
                  };

                  const handleRemoveInterval = (intId: string) => {
                    setUserIntervalsByDay(prev => ({
                      ...prev,
                      [activeDay.id]: (prev[activeDay.id] || []).filter(i => i.id !== intId)
                    }));
                  };

                  return (
                    <div className="space-y-4">
                      
                      {/* Confirmed Activity Header Bar */}
                      <div className="p-3.5 rounded-2xl bg-cyan/10 border border-cyan/30 flex items-center justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Sparkles className="w-4 h-4 text-cyan shrink-0" />
                          <div className="min-w-0">
                            <span className="text-[9px] font-black uppercase text-cyan block">Kesinleşen Aktivite</span>
                            <h4 className="text-sm font-bold text-white leading-tight truncate">{winningActivityTitle}</h4>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveModalStep("activity_poll")}
                          className="text-[11px] font-bold text-periwinkle/60 hover:text-white underline flex items-center gap-1 shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Etkinliği Değiştir</span>
                        </button>
                      </div>

                      {/* HORIZONTAL SCROLLABLE DAY CARDS (ÇOKLU GÜN SEÇİMİ) */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-white">
                              Müsait Olduğun Günler
                            </span>
                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-cyan/20 text-cyan border border-cyan/30">
                              {selectedDayIds.length} Gün Seçili
                            </span>
                          </div>

                          {/* Quick multi-day presets */}
                          <div className="flex items-center gap-1 text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => handleSelectPresetDays("weekend")}
                              className="py-1 px-2 rounded-lg bg-white/5 hover:bg-cyan/15 hover:border-cyan/30 border border-white/10 text-periwinkle/80 hover:text-cyan transition-all"
                            >
                              ⚡ Hafta Sonu
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectPresetDays("weekdays")}
                              className="py-1 px-2 rounded-lg bg-white/5 hover:bg-cyan/15 hover:border-cyan/30 border border-white/10 text-periwinkle/80 hover:text-cyan transition-all"
                            >
                              Hafta İçi
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectPresetDays("all")}
                              className="py-1 px-2 rounded-lg bg-white/5 hover:bg-cyan/15 hover:border-cyan/30 border border-white/10 text-periwinkle/80 hover:text-cyan transition-all"
                            >
                              Hepsini Seç
                            </button>
                          </div>
                        </div>

                        <p className="text-[11px] text-periwinkle/60">
                          Birden fazla gün işaretleyebilirsin! Kartın üzerindeki kutucuğa dokunarak istediğin kadar gün ekle:
                        </p>

                        <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
                          {SCROLLABLE_DAYS.map(day => {
                            const isSelected = selectedDayIds.includes(day.id);
                            const isEditing = activeDayId === day.id;

                            return (
                              <div
                                key={day.id}
                                onClick={() => {
                                  if (!isSelected) {
                                    handleToggleDaySelect(day.id);
                                  } else {
                                    setActiveDayId(day.id);
                                  }
                                }}
                                className={`min-w-[125px] p-3 rounded-2xl border text-left shrink-0 transition-all cursor-pointer relative select-none ${
                                  isSelected
                                    ? isEditing
                                      ? "bg-gradient-to-b from-cyan/25 to-navy-800 border-cyan ring-2 ring-cyan shadow-[0_0_15px_rgba(34,211,238,0.3)] scale-[1.02]"
                                      : "bg-cyan/10 border-cyan/50 text-white"
                                    : "bg-white/5 border-white/5 hover:border-white/15 opacity-60 hover:opacity-100"
                                }`}
                              >
                                {/* Top Bar: Badge + Selection Checkbox Button */}
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-[8px] font-black text-cyan uppercase tracking-wider block truncate">
                                    {day.badge}
                                  </span>

                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleDaySelect(day.id);
                                    }}
                                    title={isSelected ? "Günü Kaldır" : "Günü Ekle"}
                                    className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform shrink-0 ${
                                      isSelected
                                        ? "bg-cyan text-navy-950 shadow-sm"
                                        : "border border-white/20 bg-white/5 text-periwinkle/40 hover:border-cyan hover:text-cyan"
                                    }`}
                                  >
                                    {isSelected ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : <Plus className="w-3 h-3" />}
                                  </button>
                                </div>

                                <h5 className="text-sm font-black text-white mt-1 leading-tight">
                                  {day.dayName}
                                </h5>
                                <span className="text-[10px] text-periwinkle/60 block mt-0.5">
                                  {day.dateStr}
                                </span>

                                <div className="mt-2.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[9px]">
                                  <span className={`font-bold ${day.availableCount >= 4 ? "text-emerald-400" : "text-periwinkle/60"}`}>
                                    {day.availableCount}/4 Kişi
                                  </span>

                                  {isEditing ? (
                                    <span className="text-[8px] font-black text-cyan bg-cyan/20 px-1 rounded">
                                      Düzenleniyor ✏️
                                    </span>
                                  ) : isSelected ? (
                                    <span className="text-[8px] font-bold text-emerald-400">
                                      Uygunum ✓
                                    </span>
                                  ) : (
                                    <span className="text-[8px] text-periwinkle/40">
                                      + Ekle
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* DYNAMIC TIME ADJUSTMENT FOR SELECTED DAY */}
                      <div className="p-4 rounded-3xl bg-navy-950/70 border border-white/10 space-y-4">
                        
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/10">
                          <div>
                            <div className="flex items-center gap-2">
                              <Calendar className="w-4 h-4 text-cyan" />
                              <h4 className="text-sm font-black text-white">
                                {activeDay.dayName} ({activeDay.dateStr}) Saatlerin
                              </h4>
                              <span className="text-[8px] font-bold bg-cyan/15 text-cyan px-2 py-0.5 rounded-full border border-cyan/20">
                                Aktif Gün
                              </span>
                            </div>
                            <p className="text-[11px] text-periwinkle/60 mt-0.5">
                              Kaydırarak bu gündeki müsait saat aralığını belirle:
                            </p>
                          </div>

                          {/* Switch focused day pills if multiple days selected */}
                          {safeSelectedDays.length > 1 && (
                            <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl border border-white/5">
                              <span className="text-[9px] text-periwinkle/50 px-1 font-bold">Gün Değiş:</span>
                              {safeSelectedDays.map(d => (
                                <button
                                  key={d.id}
                                  type="button"
                                  onClick={() => setActiveDayId(d.id)}
                                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                                    activeDay.id === d.id
                                      ? "bg-cyan text-navy-950 font-black"
                                      : "text-periwinkle/70 hover:text-white"
                                  }`}
                                >
                                  {d.dayName}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* BATCH APPLY TO ALL SELECTED DAYS */}
                        {safeSelectedDays.length > 1 && (
                          <div className="p-2.5 rounded-2xl bg-cyan/10 border border-cyan/25 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-periwinkle/90 font-medium">
                              Seçili <strong className="text-cyan font-bold">{safeSelectedDays.length} günün</strong> hepsinde bu saatler mi geçerli?
                            </span>
                            <button
                              type="button"
                              onClick={handleApplyHoursToAllSelectedDays}
                              className="py-1 px-3 rounded-xl bg-cyan hover:bg-cyan/90 text-navy-950 font-black text-[10px] uppercase tracking-wider shrink-0 transition-transform active:scale-95 shadow-sm"
                            >
                              ⚡ Tüm Seçili Günlere Uygula
                            </button>
                          </div>
                        )}

                        {appliedToAllDaysToast && (
                          <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold text-center animate-fadeIn">
                            ✓ Saatlerin seçili {safeSelectedDays.length} günün tamamına başarıyla kopyalandı!
                          </div>
                        )}

                        {/* KAYDIRMALI SAAT ÇUBUĞU (SLIDER RANGE) */}
                        <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase text-cyan flex items-center gap-1.5">
                              <Sliders className="w-3.5 h-3.5 text-cyan" />
                              <span>Kaydırmalı Saat Aralığın</span>
                            </span>
                            <span className="text-xs font-mono font-black text-white bg-cyan/20 border border-cyan/40 px-2.5 py-0.5 rounded-full">
                              {sliderStartHour}:00 - {sliderEndHour}:00 arası müsaitim ⏱️
                            </span>
                          </div>

                          {/* Dual Sliders: Start hour & End hour */}
                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] text-periwinkle/70 font-bold">
                                <span>Başlangıç Saati:</span>
                                <span className="text-cyan font-mono">{sliderStartHour}:00</span>
                              </div>
                              <input
                                type="range"
                                min={12}
                                max={20}
                                step={1}
                                value={sliderStartHour}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (val < sliderEndHour) setSliderStartHour(val);
                                }}
                                className="w-full accent-cyan cursor-pointer"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10px] text-periwinkle/70 font-bold">
                                <span>Bitiş Saati:</span>
                                <span className="text-cyan font-mono">{sliderEndHour}:00</span>
                              </div>
                              <input
                                type="range"
                                min={15}
                                max={24}
                                step={1}
                                value={sliderEndHour}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  if (val > sliderStartHour) setSliderEndHour(val);
                                }}
                                className="w-full accent-cyan cursor-pointer"
                              />
                            </div>
                          </div>

                          {/* Fast Hour Chips */}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {[
                              { label: "14:00 - 18:00 (Gündüz)", start: 14, end: 18 },
                              { label: "18:00 - 22:30 (Akşam)", start: 18, end: 22 },
                              { label: "20:00 - 01:00 (Gece)", start: 20, end: 24 },
                              { label: "⚡ Tüm Gün Boşum", start: 12, end: 24 },
                            ].map(preset => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setSliderStartHour(preset.start);
                                  setSliderEndHour(preset.end);
                                }}
                                className="py-1 px-2.5 rounded-xl bg-white/5 hover:bg-cyan/15 hover:border-cyan/30 border border-white/5 text-[10px] font-bold text-periwinkle/80 hover:text-white transition-all"
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* SERBESTÇE SAAT ARALIĞI EKLEME LİSTESİ */}
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-periwinkle/70 uppercase tracking-wider">
                              Kayıtlı Saat Aralıkların:
                            </span>

                            <button
                              type="button"
                              onClick={() => setShowAddIntervalForm(prev => !prev)}
                              className="text-[10px] font-bold text-cyan hover:underline flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>Yeni Aralık Ekle</span>
                            </button>
                          </div>

                          {/* Active Interval chips */}
                          <div className="flex flex-wrap gap-2">
                            {currentIntervals.map(interval => (
                              <div
                                key={interval.id}
                                className="py-1.5 px-3 rounded-xl bg-cyan/15 border border-cyan/30 flex items-center gap-2 text-xs font-bold text-white shadow-sm"
                              >
                                <span>{interval.label} ({interval.start} - {interval.end})</span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveInterval(interval.id)}
                                  className="w-4 h-4 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-periwinkle/70 hover:text-white"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>

                          {/* Add Interval inline form */}
                          {showAddIntervalForm && (
                            <div className="p-3 rounded-2xl bg-white/5 border border-white/10 space-y-2.5 animate-fadeIn">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="text-[9px] font-bold text-periwinkle/60 block">Başlangıç:</label>
                                  <input
                                    type="text"
                                    value={newIntervalStart}
                                    onChange={(e) => setNewIntervalStart(e.target.value)}
                                    placeholder="18:30"
                                    className="w-full py-1.5 px-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-mono"
                                  />
                                </div>
                                <div>
                                  <label className="text-[9px] font-bold text-periwinkle/60 block">Bitiş:</label>
                                  <input
                                    type="text"
                                    value={newIntervalEnd}
                                    onChange={(e) => setNewIntervalEnd(e.target.value)}
                                    placeholder="22:30"
                                    className="w-full py-1.5 px-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs font-mono"
                                  />
                                </div>
                              </div>

                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={newIntervalLabel}
                                  onChange={(e) => setNewIntervalLabel(e.target.value)}
                                  placeholder="Örn: Akşam Yemeği & Sohbet"
                                  className="flex-1 py-1.5 px-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={handleAddInterval}
                                  className="py-1.5 px-3 rounded-xl bg-cyan text-navy-950 font-black text-xs uppercase"
                                >
                                  Kaydet
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* DYNAMIC OVERLAY / STACKING HEATMAP: HERKESİN SAATLERİNİ ÜST ÜSTE BİNDİR */}
                        <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase text-periwinkle/70 flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-cyan" />
                              <span>Grup Müsaitlik Zaman Çizelgesi ({activeDay.dayName})</span>
                            </span>
                            <span className="text-[9px] text-cyan font-bold">4 Kişi Bindirildi</span>
                          </div>

                          {/* Member hours stacked visualization */}
                          <div className="space-y-1.5">
                            {/* Alex */}
                            <div className="flex items-center gap-2 text-[10px]">
                              <span className="w-10 text-white font-bold truncate">Alex</span>
                              <div className="flex-1 h-3 rounded-full bg-white/5 relative overflow-hidden">
                                <div className="absolute top-0 bottom-0 left-[50%] right-[10%] bg-blue-500/40 rounded-full" />
                              </div>
                              <span className="text-[9px] font-mono text-periwinkle/50">{buddyHours[0]?.hours || "18:00 - 01:00"}</span>
                            </div>

                            {/* Sarah */}
                            <div className="flex items-center gap-2 text-[10px]">
                              <span className="w-10 text-white font-bold truncate">Sarah</span>
                              <div className="flex-1 h-3 rounded-full bg-white/5 relative overflow-hidden">
                                <div className="absolute top-0 bottom-0 left-[45%] right-[15%] bg-purple-500/40 rounded-full" />
                              </div>
                              <span className="text-[9px] font-mono text-periwinkle/50">{buddyHours[1]?.hours || "17:30 - 23:00"}</span>
                            </div>

                            {/* Leo */}
                            <div className="flex items-center gap-2 text-[10px]">
                              <span className="w-10 text-white font-bold truncate">Leo</span>
                              <div className="flex-1 h-3 rounded-full bg-white/5 relative overflow-hidden">
                                <div className="absolute top-0 bottom-0 left-[35%] right-[20%] bg-amber-500/40 rounded-full" />
                              </div>
                              <span className="text-[9px] font-mono text-periwinkle/50">{buddyHours[2]?.hours || "16:30 - 22:30"}</span>
                            </div>

                            {/* Sen (User) */}
                            <div className="flex items-center gap-2 text-[10px]">
                              <span className="w-10 text-cyan font-black truncate">Sen</span>
                              <div className="flex-1 h-3 rounded-full bg-white/5 relative overflow-hidden">
                                <div 
                                  className="absolute top-0 bottom-0 bg-cyan rounded-full shadow-[0_0_8px_#22d3ee]"
                                  style={{
                                    left: `${Math.max(0, ((sliderStartHour - 12) / 12) * 100)}%`,
                                    right: `${Math.max(0, ((24 - sliderEndHour) / 12) * 100)}%`
                                  }}
                                />
                              </div>
                              <span className="text-[9px] font-mono text-cyan font-bold">{sliderStartHour}:00 - {sliderEndHour}:00</span>
                            </div>
                          </div>
                        </div>

                      </div>

                      {/* 🏆 EN GENİŞ ORTAK KESİŞİM KARTI (PARLATILMIŞ GLOW KART) */}
                      <div className="p-4 rounded-3xl bg-gradient-to-r from-emerald-500/20 via-cyan/20 to-navy-900 border-2 border-emerald-400 shadow-[0_0_25px_rgba(52,211,153,0.3)] flex items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                            <PartyPopper className="w-5 h-5 text-emerald-400" />
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400">
                                En Geniş Ortak Kesişim 🏆
                              </span>
                              <span className="text-[8px] bg-emerald-500/20 text-emerald-300 font-bold px-1.5 py-0.2 rounded">
                                {best ? "Örnek katılımcı saatlerine göre" : "Saat aralığını değiştirin"}
                              </span>
                              {safeSelectedDays.length > 1 && (
                                <span className="text-[8px] bg-cyan/20 text-cyan font-bold px-1.5 py-0.2 rounded">
                                  {safeSelectedDays.length} Gün Arasından En İyisi
                                </span>
                              )}
                            </div>

                            <h5 className="font-black text-sm text-white mt-0.5 leading-tight truncate">
                              {bestDay.dayName} ({bestDay.dateStr}) • {bestDayOverlap}
                            </h5>

                            <div className="flex items-center gap-1.5 mt-1 text-[10px] text-periwinkle/80 flex-wrap">
                              <Clock className="w-3 h-3 text-cyan" />
                              <span>{best ? "Seçilen aralık örnek katılımcı saatleriyle kesişiyor." : "Seçilen günlerde ortak müsaitlik yok."}</span>
                              {safeSelectedDays.length > 1 && (
                                <span className="text-[9px] text-periwinkle/50">
                                  (Diğer seçtiğin günler: {safeSelectedDays.filter(d => d.id !== bestDay.id).map(d => d.dayName).join(", ")})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* STEP 3 FOOTER CTA: PLANI KİLİTLE */}
                      <div className="pt-2 flex gap-3">
                        <button
                          type="button"
                          onClick={() => setActiveModalStep("activity_poll")}
                          className="py-3 px-4 rounded-2xl bg-white/5 hover:bg-white/10 text-periwinkle text-xs font-bold border border-white/10 transition-colors"
                        >
                          Geri
                        </button>

                        <motion.button
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={handleLockFinalPlan}
                          disabled={!best}
                          className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-cyan to-periwinkle text-navy-950 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(52,211,153,0.4)]"
                        >
                          <Lock className="w-4 h-4 stroke-[3]" />
                          <span>Planı Kilitle 🔒 ({bestDay.dayName} {bestDayOverlap})</span>
                        </motion.button>
                      </div>

                    </div>
                  );
                })()}

              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SQUAD STATS / VIBE ÖZETİ MODAL */}
      <AnimatePresence>
        {showStatsModal && (
          <SquadStatsView
            squad={squad}
            onClose={() => setShowStatsModal(false)}
            onOpenMeetup={() => {
              setShowStatsModal(false);
              handleStartMeetupFlow();
            }}
          />
        )}
      </AnimatePresence>

    </div>
  );
};
