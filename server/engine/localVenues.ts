import type { Venue } from './venues';
import { placeKinds, type Places } from './places';

// area: name, latitude, longitude, radius in metres. venue: kind, name, latitude, longitude, how well known it is (0-20).
export type Dataset = { areas: [string, number, number, number][]; venues: [string, string, number, number, number][] };
export type Local = { venues(kind: string, area: string, city?: string, limit?: number): Venue[] | undefined; places(area: string, city?: string): Places | undefined; nearest(lat: number, lon: number): string | undefined; center(area: string, city?: string): { lat: number; lon: number } | undefined };

const plain = (text: string) => text.trim().toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
const metres = (aLat: number, aLon: number, bLat: number, bLon: number) => {
  const rad = Math.PI / 180, h = Math.sin((bLat - aLat) * rad / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin((bLon - aLon) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
};
const kilometres = (m: number) => `${(Math.round(m / 100) / 10).toString().replace('.', ',')} km`;

/** A list of venues kept on this machine, so suggestions work without asking a map service. */
export function createLocal(data: Dataset): Local {
  const areas = new Map(data.areas.map(a => [plain(a[0]), a]));
  const find = (area: string, city?: string) => areas.get(plain(area)) || (city && !area.includes(',') ? areas.get(plain(`${area}, ${city}`)) : undefined);
  const around = (area: string, city?: string) => {
    const spot = find(area, city);
    if (!spot) return;
    const [, lat, lon, radius] = spot;
    return data.venues.flatMap(v => { const d = metres(lat, lon, v[2], v[3]); return d <= radius ? [{ kind: v[0], name: v[1], lat: v[2], lon: v[3], fame: v[4], d }] : []; });
  };
  // Famous places win over slightly closer ones, but nothing far away is better than something near.
  const order = (x: { fame: number; d: number }) => x.d / 1000 - Math.min(x.fame, 12) * 0.35;
  return {
    // The smallest area that contains the position (a district beats its city); outside all of them, the closest in proportion to its size, up to 1.5 radii.
    nearest(lat, lon) {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      let inside: string | undefined, insideRadius = Infinity, near: string | undefined, nearShare = 1.5;
      for (const [name, aLat, aLon, radius] of data.areas) {
        const share = metres(lat, lon, aLat, aLon) / radius;
        if (share <= 1 && radius < insideRadius) { inside = name; insideRadius = radius; }
        if (share < nearShare) { near = name; nearShare = share; }
      }
      return inside ?? near;
    },
    center(area, city) { const spot = find(area, city); return spot && { lat: spot[1], lon: spot[2] }; },
    venues(kind, area, city, limit = 5) {
      return around(area, city)?.filter(v => v.kind === kind).sort((a, b) => order(a) - order(b)).slice(0, limit)
        .map(v => ({ name: v.name.slice(0, 80), address: kilometres(v.d), lat: v.lat, lon: v.lon }));
    },
    places(area, city) {
      const near = around(area, city);
      if (!near) return;
      const found: Places = new Map();
      for (const kind of Object.keys(placeKinds)) {
        const list = near.filter(v => v.kind === kind).sort((a, b) => order(a) - order(b));
        if (list.length) found.set(kind, { count: list.length, names: list.slice(0, 3).map(v => v.name.slice(0, 80)) });
      }
      return found;
    },
  };
}

let shared: Local | undefined;
/** The dataset shipped with the app, loaded on first use. */
export async function bundled(): Promise<Local> {
  if (!shared) {
    const { readFile } = await import('node:fs/promises');
    const file = new URL('./data/venues.json', import.meta.url);
    shared = createLocal(JSON.parse(await readFile(file, 'utf8').catch(() => '{"areas":[],"venues":[]}')));
  }
  return shared;
}
