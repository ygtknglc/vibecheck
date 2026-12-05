import { catalog, type Team } from './catalog';
import type { Embedder } from './embedder';
import { moment, type EngineRequest } from './rank';

const teamQuery: Record<Team, string> = { solo: 'tek başıma sakin ve keyifli', duo: 'bir arkadaşımla ikili', lovers: 'sevgiliyle romantik', group: 'arkadaş grubuyla eğlenceli' };
const seasonQuery = { winter: 'kış', spring: 'bahar', summer: 'yaz', autumn: 'sonbahar' };
const partQuery = { morning: 'sabahı', noon: 'öğleden sonrası', evening: 'akşamı', night: 'gecesi' };
const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const unit = (v: number[]) => { const length = Math.hypot(...v) || 1; return v.map(x => x / length); };
/** Spreads raw similarities, which sit close together, over zero to one. */
const spread = (values: [string, number][]) => {
  const low = Math.min(...values.map(v => v[1])), range = Math.max(...values.map(v => v[1])) - low || 1;
  return new Map(values.map(([id, v]) => [id, (v - low) / range]));
};

export function createSemantic(load: () => Promise<Embedder>, patience = 5000) {
  let ready: Promise<{ embed: Embedder; vectors: number[][]; centered: number[][] } | undefined> | undefined;
  const queries = new Map<string, number[]>();
  const model = () => {
    ready ||= load().then(async embed => {
      const vectors = await embed(catalog.map(a => `passage: ${a.title}. ${a.description}`));
      const mean = vectors[0].map((_, i) => vectors.reduce((sum, v) => sum + v[i], 0) / vectors.length);
      return { embed, vectors, centered: vectors.map(v => unit(v.map((x, i) => x - mean[i]))) };
    }).catch(() => { console.error(JSON.stringify({ event: 'model_unavailable' })); return undefined; });
    let timer: any;
    return Promise.race([ready, new Promise<undefined>(resolve => { timer = setTimeout(resolve, patience); })]).finally(() => clearTimeout(timer));
  };
  return {
    warm: () => void model(),
    /** How well each activity fits the situation described by the taps, season and hour. */
    async context(request: EngineRequest, now: number) {
      const loaded = await model();
      if (!loaded) return;
      const { season, part } = moment(now);
      const place = request.environment === 'Indoor' ? 'kapalı mekânda' : request.environment === 'Outdoor' ? 'açık havada' : '';
      const text = `query: ${teamQuery[request.team]} bir ${seasonQuery[season]} ${partQuery[part]} ${place} yapılacak aktivite`;
      let query = queries.get(text);
      if (!query) queries.set(text, query = (await loaded.embed([text]))[0]);
      return spread(catalog.map((a, i) => [a.id, dot(query!, loaded.vectors[i])]));
    },
    /** How close each other activity is to the ones already liked. */
    async similar(liked: Map<string, number>) {
      if (!liked.size) return;
      const loaded = await model();
      if (!loaded) return;
      const anchors = catalog.flatMap((a, i) => liked.has(a.id) ? [loaded.centered[i]] : []);
      if (!anchors.length) return;
      return new Map(catalog.flatMap((a, i) => liked.has(a.id) ? [] : [[a.id, Math.max(0, ...anchors.map(v => dot(v, loaded.centered[i])))] as const]));
    },
  };
}
