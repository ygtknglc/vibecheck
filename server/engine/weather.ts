import type Database from 'better-sqlite3';

export type Weather = { temperature: number; rain: boolean };
type Options = { fetch?: typeof fetch; now?: number; patience?: number };

const HALF_HOUR = 30 * 60000;
// Open-Meteo needs no key. Only the rounded centre of an area leaves this machine, never a person's position.
const agent = { 'User-Agent': 'VibeCheck/1.0 (local personal planning app)' };

/** Current weather around a point. Undefined when the service is silent, so suggestions never wait for it. */
export async function weatherAt(db: Database.Database, lat: number, lon: number, { fetch: request = fetch, now = Date.now(), patience = 2500 }: Options = {}): Promise<Weather | undefined> {
  db.exec('CREATE TABLE IF NOT EXISTS weather_cache(spot TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL)');
  const spot = `${lat.toFixed(1)},${lon.toFixed(1)}`;
  const saved = db.prepare('SELECT data, at FROM weather_cache WHERE spot = ?').get(spot) as { data: string; at: number } | undefined;
  if (saved && now - saved.at < HALF_HOUR) return JSON.parse(saved.data);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,precipitation,weather_code&timezone=auto`;
    let timer: any;
    const answer = await Promise.race([request(url, { headers: agent, signal: AbortSignal.timeout(patience) }), new Promise<never>((_, stop) => { timer = setTimeout(() => stop(new Error('slow')), patience); })]).finally(() => clearTimeout(timer));
    if (!answer.ok) throw new Error('weather');
    const current = ((await answer.json()) as any)?.current;
    if (!current || !Number.isFinite(current.temperature_2m)) throw new Error('weather');
    const code = Number(current.weather_code);
    // Drizzle, rain, showers and thunderstorms count as rain, and so does measurable precipitation.
    const rain = Number(current.precipitation) > 0.1 || (code >= 51 && code <= 67) || (code >= 80 && code <= 99);
    const found: Weather = { temperature: Math.round(current.temperature_2m), rain };
    if (db.open) db.prepare('INSERT OR REPLACE INTO weather_cache VALUES (?, ?, ?)').run(spot, JSON.stringify(found), now);
    return found;
  } catch { return saved ? JSON.parse(saved.data) : undefined; }
}

export function describeWeather(weather: Weather): string | undefined {
  return weather.rain ? 'Yağmurlu' : weather.temperature <= 3 ? 'Soğuk' : weather.temperature >= 33 ? 'Çok sıcak' : undefined;
}
