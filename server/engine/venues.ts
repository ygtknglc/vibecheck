import type Database from 'better-sqlite3';
import { areaKey, placeKinds } from './places';

export type Venue = { name: string; address: string; lat: number; lon: number };
type Options = { city?: string; fetch?: typeof fetch; now?: number; gap?: number };

const WEEK = 7 * 86400000;
const agent = { 'User-Agent': 'VibeCheck/1.0 (local personal planning app)', 'Accept-Language': 'tr' };
// Words the map search understands for each kind of place.
const terms: Record<string, string> = {
  park: 'park', viewpoint: 'viewpoint', beach: 'beach', historic: 'historic monument', market: 'marketplace', cafe: 'cafe',
  restaurant: 'restaurant', pitch: 'football pitch', theme: 'theme park', golf: 'miniature golf', zoo: 'zoo', library: 'library',
  bookshop: 'book shop', museum: 'museum', gallery: 'art gallery', theatre: 'theatre', cinema: 'cinema', bowling: 'bowling alley',
  billiards: 'billiards', escape: 'escape game', karaoke: 'karaoke', climbing: 'climbing', pool: 'swimming pool', ice: 'ice rink', aquarium: 'aquarium',
};

// The public search service allows one request per second.
let queue: Promise<unknown> = Promise.resolve();

/** Named places of one kind near an area. Undefined when the map service cannot answer. */
export async function venuesNear(db: Database.Database, kindId: string, area: string, { city, fetch: request = fetch, now = Date.now(), gap = 1100 }: Options = {}): Promise<Venue[] | undefined> {
  const kind = placeKinds[kindId];
  if (!kind) return [];
  db.exec('CREATE TABLE IF NOT EXISTS venue_cache(query TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)');
  const inCity = city?.trim() && !area.includes(',') && areaKey(city) !== areaKey(area);
  const where = inCity ? `${area.trim()}, ${city!.trim()}` : area.trim();
  const key = `${kindId}|${areaKey(where)}`;
  const saved = db.prepare('SELECT data, at FROM venue_cache WHERE query = ?').get(key) as { data: string; at: number } | undefined;
  if (saved && now - saved.at < WEEK) return JSON.parse(saved.data);
  const run = queue.then(() => request(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=12&q=${encodeURIComponent(`${terms[kindId]} in ${where}`)}`, { headers: agent, signal: AbortSignal.timeout(6000) }));
  queue = run.catch(() => {}).then(() => new Promise(resolve => setTimeout(resolve, gap)));
  try {
    const answer = await run;
    if (!answer.ok) throw new Error('search');
    const rows = await answer.json() as any;
    if (!Array.isArray(rows)) throw new Error('search');
    // Streets and districts that merely carry the word in their name are not places to go.
    const fits = (row: any) => kind.sport ? !['highway', 'place', 'boundary'].includes(row.category) : kind.values.includes(row.type);
    const venues: Venue[] = rows.filter((row: any) => typeof row?.name === 'string' && row.name.trim() && fits(row)).map((row: any) => ({
      name: row.name.slice(0, 80), address: [row.address?.road, row.address?.suburb].filter(Boolean).join(', ').slice(0, 120), lat: Number(row.lat), lon: Number(row.lon),
    })).filter((v: Venue) => Number.isFinite(v.lat) && Number.isFinite(v.lon)).slice(0, 5);
    if (db.open) db.prepare('INSERT OR REPLACE INTO venue_cache VALUES (?, ?, ?)').run(key, JSON.stringify(venues), now);
    return venues;
  } catch {
    console.error(JSON.stringify({ event: 'venues_failed' }));
    return undefined;
  }
}
