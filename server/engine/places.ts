import type Database from 'better-sqlite3';

type Kind = { label: string; key: string; values: string[]; sport?: string };
const kind = (label: string, key: string, values: string, sport?: string): Kind => ({ label, key, values: values.split('|'), sport });
export const placeKinds: Record<string, Kind> = {
  park: kind('park', 'leisure', 'park'),
  viewpoint: kind('seyir noktası', 'tourism', 'viewpoint'),
  beach: kind('plaj', 'natural', 'beach'),
  historic: kind('tarihi yapı', 'historic', 'monument|castle|ruins|archaeological_site'),
  market: kind('pazar yeri', 'amenity', 'marketplace'),
  cafe: kind('kafe', 'amenity', 'cafe'),
  restaurant: kind('restoran', 'amenity', 'restaurant'),
  pitch: kind('futbol sahası', 'leisure', 'pitch', 'soccer'),
  theme: kind('lunapark', 'tourism', 'theme_park'),
  golf: kind('mini golf alanı', 'leisure', 'miniature_golf'),
  zoo: kind('hayvan parkı', 'tourism', 'zoo'),
  library: kind('kütüphane', 'amenity', 'library'),
  bookshop: kind('kitapçı', 'shop', 'books'),
  museum: kind('müze', 'tourism', 'museum'),
  gallery: kind('galeri', 'tourism', 'gallery'),
  theatre: kind('tiyatro', 'amenity', 'theatre'),
  cinema: kind('sinema', 'amenity', 'cinema'),
  bowling: kind('bowling salonu', 'leisure', 'bowling_alley'),
  billiards: kind('bilardo salonu', 'sport', 'billiards'),
  escape: kind('kaçış odası', 'leisure', 'escape_game'),
  karaoke: kind('karaoke mekânı', 'amenity', 'karaoke_box'),
  climbing: kind('tırmanış noktası', 'sport', 'climbing'),
  pool: kind('yüzme tesisi', 'sport', 'swimming'),
  ice: kind('buz pisti', 'leisure', 'ice_rink'),
  aquarium: kind('akvaryum', 'tourism', 'aquarium'),
  hamam: kind('hamam', 'amenity', 'public_bath'),
  pier: kind('vapur iskelesi', 'amenity', 'ferry_terminal'),
};
export const placeKeys = Object.keys(placeKinds);
export type Places = Map<string, { count: number; names: string[] }>;
type Options = { city?: string; fetch?: typeof fetch; now?: number; gap?: number; patience?: number };

const WEEK = 7 * 86400000;
const agent = { 'User-Agent': 'VibeCheck/1.0 (local personal planning app)' };
export const areaKey = (area: string) => area.trim().toLocaleLowerCase('tr');

/** One combined question to the map service; sorting into kinds happens here. */
function mapQuery(latitude: number, longitude: number) {
  const around = `(around:3000,${latitude},${longitude});`;
  const kinds = Object.values(placeKinds);
  const parts = [...new Set(kinds.filter(k => !k.sport).map(k => k.key))].map(key =>
    `nwr["${key}"~"^(${kinds.filter(k => k.key === key && !k.sport).flatMap(k => k.values).join('|')})$"]${around}`);
  parts.push(...kinds.filter(k => k.sport).map(k => `nwr["${k.key}"="${k.values[0]}"]["sport"="${k.sport}"]${around}`));
  return `[out:json][timeout:45];(${parts.join('')});out tags qt;`;
}

async function download(query: string, request: typeof fetch): Promise<[string, { count: number; names: string[] }][]> {
  const signal = () => AbortSignal.timeout(60000);
  const geo = await request(`https://photon.komoot.io/api/?limit=1&osm_tag=place&q=${encodeURIComponent(query)}`, { headers: agent, signal: signal() });
  if (!geo.ok) throw new Error('geocode');
  const point = ((await geo.json()) as any)?.features?.[0]?.geometry?.coordinates;
  if (!Array.isArray(point) || !point.every(Number.isFinite)) throw new Error('unknown area');
  const answer = await request('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { ...agent, 'Content-Type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(mapQuery(point[1], point[0]))}`, signal: signal() });
  if (!answer.ok) throw new Error('overpass');
  const body = await answer.json() as any;
  if (body?.remark || !Array.isArray(body?.elements)) throw new Error('overpass incomplete');
  return Object.entries(placeKinds).map(([id, kind]) => {
    const matches = body.elements.filter((e: any) => kind.values.includes(e.tags?.[kind.key]) && (!kind.sport || e.tags?.sport === kind.sport));
    const names = matches.flatMap((e: any) => typeof e.tags.name === 'string' ? [e.tags.name.slice(0, 80)] : []);
    return [id, { count: matches.length, names: [...new Set<string>(names)].slice(0, 3) }];
  });
}

// One request at a time towards the free map services.
let queue: Promise<unknown> = Promise.resolve();
const pending = new Map<string, Promise<Places | undefined>>();
// A busy service is left alone for a few minutes.
const failures = new WeakMap<Database.Database, Map<string, number>>();

/** Counts places around an area. Resolves to undefined when the map service cannot answer in time. */
export function placesNear(db: Database.Database, area: string, { city, fetch: request = fetch, now = Date.now(), gap = 1100, patience = 8000 }: Options = {}): Promise<Places | undefined> {
  db.exec('CREATE TABLE IF NOT EXISTS place_cache(area TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)');
  const inCity = city?.trim() && !area.includes(',') && areaKey(city) !== areaKey(area);
  const query = inCity ? `${area.trim()}, ${city!.trim()}` : area.trim();
  const key = areaKey(query);
  const saved = db.prepare('SELECT data, at FROM place_cache WHERE area = ?').get(key) as { data: string; at: number } | undefined;
  if (saved && now - saved.at < WEEK) return Promise.resolve(new Map(JSON.parse(saved.data)));
  const failed = failures.get(db) || new Map<string, number>();
  failures.set(db, failed);
  if (now - (failed.get(key) ?? -Infinity) < 5 * 60000) return Promise.resolve(undefined);
  let job = pending.get(key);
  if (!job) {
    const run = queue.then(() => download(query, request));
    queue = run.catch(() => {}).then(() => new Promise(r => setTimeout(r, gap)));
    // A slow answer is still stored, so the next request can use it.
    job = run.then(entries => {
      if (db.open) db.prepare('INSERT OR REPLACE INTO place_cache VALUES (?, ?, ?)').run(key, JSON.stringify(entries), now);
      return new Map(entries) as Places;
    }).catch(() => { failed.set(key, now); console.error(JSON.stringify({ event: 'places_failed' })); return undefined; }).finally(() => pending.delete(key));
    pending.set(key, job);
  }
  let timer: any;
  return Promise.race([job, new Promise<undefined>(resolve => { timer = setTimeout(resolve, patience); })]).finally(() => clearTimeout(timer));
}
