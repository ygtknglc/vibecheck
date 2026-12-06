// Builds server/engine/data/venues.json from Wikidata (CC0): named places and the centre of every area the location picker offers.
// Run it by hand when the list should be refreshed: npm run venues:build. It asks one question at a time and obeys Retry-After.
import { mkdir, writeFile } from 'node:fs/promises';
import { places } from '../src/lib/locations';

const endpoint = 'https://query.wikidata.org/sparql';
const agent = { 'User-Agent': 'VibeCheck-dataset-build/1.0 (local planning app; one-off build script)', Accept: 'application/sparql-results+json' };
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function ask(query: string): Promise<any[]> {
  let slow = 0, limited = 0;
  while (slow < 3 && limited < 12) {
    const answer = await fetch(endpoint, { method: 'POST', headers: { ...agent, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ query }), signal: AbortSignal.timeout(120000) }).catch(() => undefined);
    if (answer?.ok) { await sleep(4000); return (await answer.json() as any).results.bindings; }
    if (answer?.status === 429) {
      // Asked too fast: wait as told. This is not a reason to ask smaller questions.
      limited++; const wait = Math.min(Number(answer.headers.get('retry-after')) || 120, 1200);
      console.error(`  rate limited, waiting ${wait}s`); await sleep(wait * 1000); continue;
    }
    slow++; console.error(`  no answer (${answer?.status ?? 'timeout'}), try ${slow}/3`); await sleep(20000 * slow);
  }
  throw new Error('Wikidata did not answer');
}

const classes: Record<string, string[]> = { // most useful kinds first, so a partial build is still worth shipping
  museum: ['Q33506'], historic: ['Q23413', 'Q16560', 'Q839954'], library: ['Q7075'], theatre: ['Q24354'], cinema: ['Q41253'], gallery: ['Q1007870'], zoo: ['Q43501'], aquarium: ['Q2281788'], theme: ['Q194195'], hamam: ['Q28077', 'Q2531616'], pier: ['Q1478783', 'Q863454'], market: ['Q219760', 'Q330284'],
  park: ['Q22746', 'Q22698'], viewpoint: ['Q6017969', 'Q177305'], beach: ['Q40080'],
};
const plain = (text: string) => text.trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+(ili|province)$/, '');
const point = (b: any) => [Number(b.lat.value), Number(b.lon.value)] as const;

const wanted = new Map(places.map(place => [plain(place.split(',')[0] + (place.includes(',') ? ', istanbul' : '')), place]));
const found = new Map<string, [string, number, number, number]>();
function area(label: string, istanbul: boolean, b: any, fame: number) {
  const key = plain(label) + (istanbul ? ', istanbul' : '');
  const name = wanted.get(key);
  if (!name || (found.get(name)?.[3] ?? -1) > fame) return;
  const [lat, lon] = point(b);
  found.set(name, [name, lat, lon, name === 'İstanbul' ? 25000 : name.includes(',') ? 5000 : 15000]);
}
// Cities whose venues are listed: south-west and north-east corners. A box keeps every question small enough for the service.
const cities: Record<string, [number, number, number, number]> = {
  İstanbul: [27.95, 40.75, 29.95, 41.6], Ankara: [32.5, 39.75, 33.1, 40.1], İzmir: [26.95, 38.2, 27.5, 38.6], Bursa: [28.8, 40.1, 29.3, 40.35],
  Antalya: [30.5, 36.8, 30.95, 37.05], Eskişehir: [30.4, 39.7, 30.65, 39.85],
};
// A big box is cut into squares of about 0.5 degrees, because one big question times out.
// A box that times out is cut into four and asked again, down to about 0.06 degrees.
const quarters = ([west, south, east, north]: [number, number, number, number]): [number, number, number, number][] => {
  const x = (west + east) / 2, y = (south + north) / 2;
  return [[west, south, x, y], [x, south, east, y], [west, y, x, north], [x, y, east, north]];
};
const box = ([west, south, east, north]: [number, number, number, number]) => `SERVICE wikibase:box { ?item wdt:P625 ?corner. bd:serviceParam wikibase:cornerWest "Point(${west} ${south})"^^geo:wktLiteral. bd:serviceParam wikibase:cornerEast "Point(${east} ${north})"^^geo:wktLiteral. }`;
const where = `?item p:P625/psv:P625 [ wikibase:geoLatitude ?lat; wikibase:geoLongitude ?lon ]; rdfs:label ?label. FILTER(LANG(?label) = "tr") OPTIONAL { ?item wikibase:sitelinks ?fame }`;

console.log('provinces');
for (const b of await ask(`SELECT ?label ?lat ?lon ?fame WHERE { ?item wdt:P31 wd:Q48336. ${where} }`)) area(b.label.value, false, b, Number(b.fame?.value ?? 0));
console.log('Istanbul districts');
for (const b of await ask(`SELECT ?label ?lat ?lon ?fame WHERE { ${box(cities.İstanbul)} ?item wdt:P31 wd:Q1147395. ${where} }`)) area(b.label.value, true, b, Number(b.fame?.value ?? 0));
// Some districts are filed under another type: look them up by name inside the Istanbul box.
const lost = places.filter(place => place.endsWith(', İstanbul') && !found.has(place)).map(place => place.split(',')[0]);
if (lost.length) for (const b of await ask(`SELECT ?label ?lat ?lon ?fame WHERE { ${box(cities.İstanbul)} ${where} FILTER(?label IN (${lost.map(name => `"${name}"@tr`).join(', ')})) }`)) area(b.label.value, true, b, Number(b.fame?.value ?? 0));
const missing = places.filter(place => !found.has(place));
console.log(`areas ${found.size}/${places.length}`, missing.length ? `missing: ${missing.join(', ')}` : '');

const venues: [string, string, number, number, number][] = [];
// Written after every kind, so an interrupted build still leaves a usable list behind.
const save = async () => { await mkdir('server/engine/data', { recursive: true }); await writeFile('server/engine/data/venues.json', JSON.stringify({ source: 'Wikidata (CC0)', built: new Date().toISOString().slice(0, 10), areas: [...found.values()], venues }) + '\n'); };
const seen = new Set<string>();
for (const [kind, ids] of Object.entries(classes)) {
  const rows: any[] = [];
  const query = (city: [number, number, number, number]) => `SELECT ?item ?label ?lat ?lon ?fame WHERE { ${box(city)} ?item wdt:P31 ?type. ?type wdt:P279* ?class. VALUES ?class { ${ids.map(id => `wd:${id}`).join(' ')} } ${where} } LIMIT 3000`;
  const fetchBox = async (city: [number, number, number, number], depth = 0): Promise<void> => {
    try { rows.push(...await ask(query(city))); }
    catch (error) { if (depth >= 3) { console.error(`  skipped a square of ${kind}`); return; } for (const part of quarters(city)) await fetchBox(part, depth + 1); }
  };
  for (const city of Object.values(cities)) await fetchBox(city);
  let kept = 0;
  for (const b of rows) {
    const name: string = b.label.value.trim(), [lat, lon] = point(b);
    const key = `${kind}|${plain(name)}|${lat.toFixed(3)}|${lon.toFixed(3)}`;
    if (!name || /^Q\d+$/.test(name) || name.length > 80 || !Number.isFinite(lat) || !Number.isFinite(lon) || seen.has(key)) continue;
    seen.add(key); kept++;
    venues.push([kind, name, Number(lat.toFixed(4)), Number(lon.toFixed(4)), Math.min(20, Number(b.fame?.value ?? 0))]);
  }
  console.log(`${kind}: ${kept}`);
  await save();
}
await save();
console.log(`written: ${found.size} areas, ${venues.length} venues`);
