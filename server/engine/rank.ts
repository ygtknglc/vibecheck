import { catalog, type Activity, type DayPart, type Season, type Team } from './catalog';
import { placeKinds, type Places } from './places';
import { photoFor } from './photos';
import type { Weather } from './weather';
import type { Idea } from '../../src/lib/linkPlan';

export type EngineRequest = { team: Team; area: string; city?: string; environment?: 'Indoor' | 'Outdoor'; budget?: Idea['budget']; people?: number; seen?: string[] };
export type Context = {
  now: number; random?: () => number; hidden?: Set<string>; places?: Places;
  community?: Map<string, { score: number; accounts: number }>; own?: Map<string, number>;
  semantic?: Map<string, number>; affinity?: Map<string, number>; totalSignals?: number; weather?: Weather;
};

export function moment(now: number): { season: Season; part: DayPart } {
  const read = (options: Intl.DateTimeFormatOptions) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', ...options }).format(now));
  const month = read({ month: 'numeric' }), hour = read({ hour: 'numeric', hourCycle: 'h23' });
  return {
    season: month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn',
    part: hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 17 ? 'noon' : hour >= 17 && hour < 22 ? 'evening' : 'night',
  };
}

const seasonText: Record<Season, string> = { winter: 'Kışa uygun', spring: 'Bahara uygun', summer: 'Yaza uygun', autumn: 'Sonbahara uygun' };
const partText: Record<DayPart, string> = { morning: 'Bu sabah için uygun', noon: 'Günün bu saatine uygun', evening: 'Bu akşam için uygun', night: 'Gece için uygun' };
const teamText: Record<Team, string> = { solo: 'Tek başına rahatça yapılır', duo: 'İkili plana uygun', lovers: 'Date için uygun', group: 'Grupça yapılır' };
const duration = (minutes: number) => minutes >= 1000 ? 'Bir gece' : minutes < 120 ? `${minutes} dakika` : `${Math.round(minutes / 30) / 2} saat`.replace('.', ',');
const categories = (list: Activity[]) => new Set(list.map(a => a.category)).size;

export function recommend(request: EngineRequest, context: Context): { ideas: Idea[]; note?: string } {
  const random = context.random || Math.random;
  const { season, part } = moment(context.now);
  const found = (a: Activity) => a.place ? context.places?.get(a.place) : undefined;
  // Never relaxed: team, environment, season, the user's hidden list, and places known to be missing.
  const possible = catalog.filter(a => a.teams.includes(request.team)
    && (!request.environment || a.environment === 'Any' || a.environment === request.environment)
    && (!a.seasons || a.seasons.includes(season)) && !context.hidden?.has(a.id) && found(a)?.count !== 0);
  const affordable = (a: Activity) => !request.budget || a.budget <= request.budget.length;
  const sized = (a: Activity) => !request.people || (request.people >= a.min && request.people <= a.max);
  const strict = possible.filter(a => affordable(a) && sized(a));
  let pool = strict, note: string | undefined;
  if (categories(pool) < 4) { pool = possible.filter(sized); note = 'Bu bütçede yeterli seçenek yoktu; bazıları daha pahalı olabilir.'; }
  if (categories(pool) < 4) { pool = possible; note = 'Seçimine tam uyan az şey vardı; kişi sayısı veya bütçe sınırı esnetildi.'; }

  // Bad weather moves people indoors; fine weather changes nothing.
  const weather = context.weather;
  const outside = (a: Activity) => a.environment === 'Outdoor';
  const weatherEffect = (a: Activity) => !weather ? 0
    : (weather.rain ? (outside(a) ? -2.2 : a.environment === 'Indoor' ? 0.5 : 0) : 0)
    + (weather.temperature <= 3 && outside(a) ? -1 : 0) + (weather.temperature >= 33 && outside(a) ? -0.8 : 0);
  const modelWeight = 1.5 / (1 + (context.totalSignals || 0) / 100);
  const seen = new Set(request.seen);
  const score = (a: Activity) => {
    const place = found(a), community = context.community?.get(a.id)?.score || 0, own = Math.max(context.own?.get(a.id) || 0, -12);
    return random() * 1.2
      + modelWeight * (context.semantic?.get(a.id) || 0)
      + 0.8 * (context.affinity?.get(a.id) || 0)
      + (request.budget && a.budget === request.budget.length ? 0.6 : 0)
      + (a.times ? (a.times.includes(part) ? 0.4 : -0.6) : 0)
      + (a.seasons ? 0.4 : 0)
      + (a.teams.length <= 2 ? 0.3 : 0)
      + weatherEffect(a)
      + (place ? 0.8 + Math.min(place.count, 5) * 0.1 : 0)
      + 2 * community / (community + 10)
      + (own >= 0 ? 2.2 * own / (own + 4) : -1.6 * -own / (-own + 4))
      - (seen.has(a.id) ? 2.5 : 0);
  };
  const ranked = pool.map(a => ({ a, value: score(a) })).sort((x, y) => y.value - x.value).map(x => x.a);
  const picked: Activity[] = [];
  const fresh = (a: Activity) => !picked.some(p => p.category === a.category || p.id === a.id);
  while (picked.length < 3) { const next = ranked.find(fresh); if (!next) break; picked.push(next); }
  // One slot explores something the ranking would not have chosen.
  const unexplored = ranked.filter(a => fresh(a) && !seen.has(a.id) && !context.own?.has(a.id));
  const explore = unexplored[Math.floor(random() * unexplored.length)] || ranked.find(fresh);
  if (explore) picked.push(explore);
  for (const a of ranked) if (picked.length < 4 && !picked.includes(a)) picked.push(a);

  const reason = (a: Activity) => {
    const place = found(a);
    if (weather?.rain && a.environment === 'Indoor') return 'Yağmurlu havada iyi bir seçenek';
    if (place) return `${request.area} çevresinde ${place.count} ${placeKinds[a.place!].label} var`.slice(0, 160);
    if ((context.community?.get(a.id)?.accounts || 0) >= 3) return 'Bu bölgede sık seçiliyor';
    if (context.own?.get(a.id)) return 'Daha önce seçmiştin';
    if ((context.affinity?.get(a.id) || 0) > 0.6) return 'Seçtiklerine benziyor';
    if (a.seasons) return seasonText[season];
    if (a.times?.includes(part)) return partText[part];
    return teamText[request.team];
  };
  return { note, ideas: picked.map(a => {
    const place = found(a);
    return { ...toIdea(a, request.area), reason: reason(a), ...(place?.names.length && { places: place.names }) };
  }) };
}

/** A catalog activity as the card the app shows. */
export function toIdea(a: Activity, area: string): Idea {
  return {
    ideaId: a.id, photo: photoFor(a), title: a.title, why: a.description, duration: duration(a.minutes), budget: '$'.repeat(a.budget) as Idea['budget'],
    area, mapsQuery: `${a.place ? placeKinds[a.place].label : a.title} ${area}`.slice(0, 120),
  };
}
