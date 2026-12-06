import type Database from 'better-sqlite3';
import type { Activity, Category } from './catalog';
import { areaKey, placeKinds } from './places';
import { bundled, type Local } from './localVenues';

export type Venue = { name: string; address: string; lat: number; lon: number };
type Options = { city?: string; fetch?: typeof fetch; now?: number; gap?: number; local?: Local };

const WEEK = 7 * 86400000;
const agent = { 'User-Agent': 'VibeCheck/1.0 (local personal planning app)', 'Accept-Language': 'tr' };
// Search words for each kind. The English phrase searches inside the area; the Turkish one finds names.
const terms: Record<string, [string, string]> = {
  park: ['park', 'park'], viewpoint: ['seyir terası', 'viewpoint'], beach: ['plaj', 'beach'], historic: ['tarihi', 'historic monument'],
  market: ['pazar', 'marketplace'], cafe: ['kafe', 'cafe'], restaurant: ['restoran', 'restaurant'], pitch: ['halı saha', 'football pitch'],
  theme: ['lunapark', 'theme park'], golf: ['mini golf', 'miniature golf'], zoo: ['hayvanat bahçesi', 'zoo'], library: ['kütüphane', 'library'],
  bookshop: ['kitabevi', 'book shop'], museum: ['müze', 'museum'], gallery: ['sanat galerisi', 'art gallery'], theatre: ['tiyatro', 'theatre'],
  cinema: ['sinema', 'cinema'], bowling: ['bowling', 'bowling alley'], billiards: ['bilardo', 'billiards'], escape: ['kaçış oyunu', 'escape game'],
  karaoke: ['karaoke', 'karaoke'], climbing: ['tırmanış', 'climbing'], pool: ['yüzme havuzu', 'swimming pool'], ice: ['buz pisti', 'ice rink'], aquarium: ['akvaryum', 'aquarium'], hamam: ['hamam', 'turkish bath'], pier: ['iskele', 'ferry terminal'],
};
// Venues of these kinds are often filed as cafés or arcades, so the name is enough.
const byName = new Set(['billiards', 'bowling', 'karaoke', 'escape', 'climbing', 'pool', 'ice', 'golf']);
// Where to send people when nothing matches exactly.
const fallbacks: Record<Category, string> = { spor: 'park', doga: 'park', sanat: 'cafe', yemek: 'cafe', oyun: 'cafe', kultur: 'museum', eglence: 'cafe', rahat: 'cafe', kesif: 'historic', ogrenme: 'library' };

// The public search service allows one request per second.
let queue: Promise<unknown> = Promise.resolve();

/** Named places of one kind near an area. Undefined when the map service cannot answer. */
export async function venuesNear(db: Database.Database, kindId: string, area: string, { city, fetch: request = fetch, now = Date.now(), gap = 1100, local }: Options = {}): Promise<Venue[] | undefined> {
  const kind = placeKinds[kindId];
  if (!kind) return [];
  // The list kept on this machine answers first; the map service only fills gaps.
  const known = ((local || await bundled()).venues(kindId, area, city)) ?? [];
  if (known.length >= 3) return known;
  db.exec('CREATE TABLE IF NOT EXISTS venue_results(query TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)');
  const inCity = city?.trim() && !area.includes(',') && areaKey(city) !== areaKey(area);
  const where = inCity ? `${area.trim()}, ${city!.trim()}` : area.trim();
  const key = `${kindId}|${areaKey(where)}`;
  const row = db.prepare('SELECT data, at FROM venue_results WHERE query = ?').get(key) as { data: string; at: number } | undefined;
  const saved: Venue[] | undefined = row && JSON.parse(row.data);
  if (saved?.length && now - row!.at < WEEK) return saved;
  const [turkish, english] = terms[kindId];
  // Streets, districts and shops that merely carry the word are not places to go.
  const fits = (found: any) => {
    if (['highway', 'place', 'boundary', 'railway', 'waterway'].includes(found.category) || found.type === 'parking') return false;
    if (found.category === 'shop' && kind.key !== 'shop') return false;
    return kind.values.includes(found.type) || (byName.has(kindId) && found.name.toLocaleLowerCase('tr').includes(turkish.split(' ')[0]));
  };
  try {
    // A word search can answer with namesakes elsewhere, so the area has to appear after the name.
    const plain = (text: string) => text.toLocaleLowerCase('tr').replace(/ı/g, 'i');
    const target = plain(where.split(',')[0].trim());
    const inside = (found: any) => plain(found.name) !== target && (typeof found.display_name !== 'string' || plain(found.display_name).split(',').slice(1).some(part => part.includes(target)));
    for (const words of [`${english} in ${where}`, `${turkish} ${where}`]) {
      const run = queue.then(() => request(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=20&q=${encodeURIComponent(words)}`, { headers: agent, signal: AbortSignal.timeout(6000) }));
      queue = run.catch(() => {}).then(() => new Promise(resolve => setTimeout(resolve, gap)));
      const answer = await run;
      if (!answer.ok) throw new Error('search');
      const rows = await answer.json() as any;
      if (!Array.isArray(rows)) throw new Error('search');
      const venues: Venue[] = rows.filter((found: any) => typeof found?.name === 'string' && found.name.trim() && fits(found) && inside(found)).map((found: any) => ({
        name: found.name.slice(0, 80), address: [found.address?.road, found.address?.suburb].filter(Boolean).join(', ').slice(0, 120), lat: Number(found.lat), lon: Number(found.lon),
      })).filter((v: Venue) => Number.isFinite(v.lat) && Number.isFinite(v.lon)).slice(0, 5);
      if (!venues.length) continue;
      if (db.open) db.prepare('INSERT OR REPLACE INTO venue_results VALUES (?, ?, ?)').run(key, JSON.stringify(venues), now);
      return [...known, ...venues.filter(v => !known.some(k => k.name === v.name))].slice(0, 5);
    }
    return known;
  } catch {
    console.error(JSON.stringify({ event: 'venues_failed' }));
    return saved?.length ? saved : known.length ? known : undefined;
  }
}

/** Places for a decided activity. Falls back to a related kind so there is somewhere to go. null: the map could not be asked. */
export async function recommendVenues(db: Database.Database, activity: Activity, area: string, options: Options = {}): Promise<{ places: Venue[] | null; note?: string }> {
  const primary = activity.place;
  if (primary) {
    const exact = await venuesNear(db, primary, area, options);
    if (!exact) return { places: null };
    if (exact.length) return { places: exact };
  }
  let other = !primary && activity.environment === 'Outdoor' && !['kultur', 'kesif', 'ogrenme'].includes(activity.category) ? 'park' : fallbacks[activity.category];
  // Related kinds are tried in turn until one has somewhere to go.
  let places: Venue[] = [];
  for (const candidate of [...new Set([other, 'park', 'cafe'])].filter(id => id !== primary)) {
    const found = await venuesNear(db, candidate, area, options);
    if (!found) return { places: null };
    other = candidate; places = found;
    if (found.length) break;
  }
  const label = placeKinds[other].label;
  const lead = primary ? `Yakında ${placeKinds[primary].label} bulunamadı.` : activity.environment === 'Indoor' ? 'Bu evde de olur.' : 'Bunun için belirli bir adres şart değil.';
  return { places, note: places.length ? `${lead} Dışarıda şunlara bakabilirsin (${label}):` : `${lead} Yakında başka bir öneri de bulunamadı.` };
}
