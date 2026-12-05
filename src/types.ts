export interface Buddy {
  id: number;
  user_name: string;
  avatar_url: string;
  status: "online" | "offline";
  current_vibe: string;
}

export interface FriendRequest {
  id: number;
  from_user: string;
  avatar_url: string;
  status: "pending" | "accepted" | "declined";
}

export interface VibeAd {
  id: number;
  user_name: string;
  activity: string;
  looking_for: string;
  created_at: string;
}

export interface FeedItem {
  id: number;
  user_name: string;
  venue: string;
  activity: string;
  liked: number;
  created_at: string;
}

export interface ActivitySuggestion {
  title: string;
  description: string;
  illustration_prompt: string;
  category: string;
}

export interface Venue {
  mapsUrl?: string;
  phone?: string;
  attributions?: string[];
  name: string;
  rating: number;
  price: string;
  distance: string;
  address: string;
}

export interface SavedItem {
  id: number;
  name: string;
  type: "activity" | "location";
  category: string;
  rating?: number;
  image_url?: string;
}

export interface CommunityEvent {
  archivedAt?:number;
  point?: {lat:number;lng:number;name?:string;address?:string};
  id: number;
  title: string;
  date: string;
  time: string;
  location: string;
  price: string;
  category: string;
  icon_type: "coffee" | "music" | "game" | "workshop" | "mic";
}

export interface LocationGem {
  id: number;
  name: string;
  description: string;
  image_url: string;
  category: "Nature" | "History";
  lat: number;
  lng: number;
}

export interface MeetupIdea {
  id: string;
  title: string;
  category: string;
  suggestedBy: string;
  avatar: string;
  votes: number;
  votedBy: string[];
  image?: string;
}

export interface DateOption {
  id: string;
  label: string;
  day: string;
  time: string;
  votes: string[];
}

export interface ChatMessage {
  id: string;
  sender: string;
  avatar: string;
  text?: string;
  timestamp: string;
  isPlanCard?: boolean;
  eventCard?: {
    id: number;
    title: string;
    category: string;
    location: string;
    image?: string;
    date?: string;
    price?: string;
  };
}

export interface MeetupPlan {
  id: string;
  status: "invite" | "ideation" | "voting" | "locked";
  title: string;
  creator: string;
  attendees: string[];
  ideas: MeetupIdea[];
  dateOptions: DateOption[];
  winningIdea?: MeetupIdea;
  winningDate?: DateOption;
  lockedAt?: string;
  targetTimestamp?: number;
}

export interface Squad {
  id: string;
  name: string;
  emoji: string;
  description: string;
  members: string[];
  lastMessage?: string;
  lastMessageTime?: string;
  hasActivePlan?: boolean;
  activePlanTitle?: string;
}

export interface MemoryRecap {
  mvp: string;
  funniestMoment: string;
  vibeScore: string;
  notes: string;
}

export interface MemoryItem {
  id: string;
  squadId: string;
  squadName: string;
  title: string;
  venue: string;
  date: string;
  coverImage: string;
  photos: string[];
  attendees: string[];
  category: string;
  recap: MemoryRecap;
}

export interface SpontaneousVibeAd {
  point?:{lat:number;lng:number;name?:string;address?:string};
  id: string;
  author: string;
  authorAvatar: string;
  activity: string;
  tag: string;
  location: string;
  timeframe: string;
  lookingFor: string;
  interestedUsers: string[];
  createdAt: string;
}

export interface SocialFeedPost {
  username?:string; authorName?:string; audience?:"public"|"friends";
  cursor?: number;
  authorId?: number;
  owned?: boolean;
  revision?: number;
  expiresAt?: number;
  deletedAt?: number | null;
  moderationRemoved?: boolean;
  id: string;
  type: "memory" | "ad";
  memoryData?: MemoryItem;
  adData?: SpontaneousVibeAd;
  likes: number;
  likedByYou: boolean;
  commentsCount: number;
  timestamp: string;
}



