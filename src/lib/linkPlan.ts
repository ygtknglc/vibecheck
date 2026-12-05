export type Idea = { title: string; why: string; duration: string; budget: '$' | '$$' | '$$$'; area: string; mapsQuery: string; ideaId?: string; reason?: string; places?: string[]; photo?: string };
export type PlanStatus = 'open' | 'final' | 'closed';
export type Activity = { id: number; idea: Idea };
export type TimeOption = { id: number; at: number };
export type Voter = { name: string; optionIds: number[] };
export type Final = { activityId: number; timeId: number };
export type OwnerPlan = { id: string; token: string; prompt: string; status: PlanStatus; revision: number; expiresAt: number; activities: Activity[]; times: TimeOption[]; voters: Voter[]; final?: Final };
export type PublicPlanView = { ownerName: string; status: 'open' | 'final'; activities: Activity[]; times: TimeOption[]; voters?: Voter[]; mine?: Voter; final?: Final };

export type IdeaResult = { source: 'engine'; ideas: Idea[]; note?: string };
export type Team = 'solo' | 'duo' | 'lovers' | 'group';

const limits = { title: 80, why: 300, duration: 40, area: 80, mapsQuery: 120 } as const;
export function isIdea(value: unknown): value is Idea {
  if (!value || typeof value !== 'object') return false;
  const idea = value as Record<string, unknown>;
  return Object.entries(limits).every(([key, max]) => {
    const text = idea[key];
    return typeof text === 'string' && text.trim().length > 0 && text.length <= max;
  }) && ['$', '$$', '$$$'].includes(idea.budget as string);
}
/** Keeps only the known fields, so extra input never reaches storage. */
export const cleanIdea = ({ title, why, duration, budget, area, mapsQuery, ideaId }: Idea): Idea =>
  ({ title, why, duration, budget, area, mapsQuery, ...(typeof ideaId === 'string' && /^[a-z0-9-]{1,60}$/.test(ideaId) && { ideaId }) });

const memoryKeys = new Map<string, string>();
const randomHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
/** One secret per link and browser, so a friend can change the same answer later. */
export function voterKey(token: string, storage: Pick<Storage, 'getItem' | 'setItem'>): string {
  const name = `linkle-voter:${token}`;
  try { const saved = storage.getItem(name); if (saved) return saved; } catch {}
  const key = memoryKeys.get(name) || randomHex();
  memoryKeys.set(name, key);
  try { storage.setItem(name, key); } catch {}
  return key;
}

export function calendarFile(idea: Idea, at: number): string {
  const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const text = (value: string) => value.replace(/\\/g, '\\\\').replace(/[,;]/g, '\\$&').replace(/\r?\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VibeCheck//Linkle Plan//TR', 'BEGIN:VEVENT',
    `UID:${at}-${encodeURIComponent(idea.title)}@vibecheck`, `DTSTAMP:${stamp(at)}`, `DTSTART:${stamp(at)}`, `DTEND:${stamp(at + 7200000)}`,
    `SUMMARY:${text(idea.title)}`, `DESCRIPTION:${text(idea.why)}`, `LOCATION:${text(idea.area)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}

export const expiredTimes = (times: number[], now: number) => times.filter(at => at <= now);

export const mapsUrl = (idea: Idea) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(idea.mapsQuery)}`;
export const shareText = (url: string) => `Bir plan önerim var, uyanları seç: ${url}`;
export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const formatTime = (at: number) => new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(at);

export type PlanSeed = { prompt: string; team: Team; people: number; environment?: 'Indoor' | 'Outdoor'; lovers: boolean; budget?: Idea['budget'] };
/** Turns the taps of the bored flow into an idea request. */
export function planSeed(size: string, env: string, budget?: Idea['budget']): PlanSeed {
  const solo = size === 'Solo';
  const who = solo ? 'Tek başıma' : size === 'Lovers' ? 'Sevgilimle ikimiz için' : size === 'Duo' ? 'İki kişi' : 'Arkadaş grubumuzla';
  const environment = env === 'Indoor' || env === 'Outdoor' ? env : undefined;
  const verb = solo ? 'arıyorum' : 'arıyoruz';
  const what = environment ? `${environment === 'Indoor' ? 'kapalı bir yerde' : 'açık havada'} yapacak bir şey ${verb}.` : `yapacak bir şey ${verb}; ortam fark etmez, şaşırt beni.`;
  const team: Team = solo ? 'solo' : size === 'Lovers' ? 'lovers' : size === 'Duo' ? 'duo' : 'group';
  return { prompt: `${who} ${what}`, team, people: solo ? 1 : size === 'Group' ? 4 : 2, environment, lovers: size === 'Lovers', ...(budget && { budget }) };
}
