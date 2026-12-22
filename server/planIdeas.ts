import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { asyncRoute } from './passwords';
import { activityById } from './engine/catalog';
import { loadEmbedder } from './engine/embedder';
import { recommend, type EngineRequest } from './engine/rank';
import { placesNear } from './engine/places';
import { recommendVenues, venuesNear } from './engine/venues';
import { kindFor } from './engine/placeKind';
import { placeKinds } from './engine/places';
import { createSemantic } from './engine/semantic';
import { searchIdeas } from './engine/search';
import { bundled } from './engine/localVenues';
import { describeWeather, weatherAt } from './engine/weather';
import { communitySignals, hiddenIdeas, hideIdea, initSignals, ownSignals, recordSignal, setSharing, sharing, totalSignals } from './engine/signals';
import type { IdeaResult } from '../src/lib/linkPlan';

function parseRequest(body: any): EngineRequest | undefined {
  const { team, area, city, environment, budget, people, seen } = body || {};
  if (!['solo', 'duo', 'lovers', 'group'].includes(team) || typeof area !== 'string' || !area.trim() || area.length > 80
    || (city !== undefined && (typeof city !== 'string' || city.length > 100))
    || (environment !== undefined && !['Indoor', 'Outdoor'].includes(environment))
    || (budget !== undefined && !['$', '$$', '$$$'].includes(budget))
    || (people !== undefined && !(Number.isInteger(people) && people >= 1 && people <= 30))
    || (seen !== undefined && !(Array.isArray(seen) && seen.length <= 40 && seen.every(id => typeof id === 'string' && id.length <= 60)))) return;
  return { team, area: area.trim(), city, environment, budget, people, seen };
}

export function installPlanIdeas(app: Express, db: Database.Database) {
  initSignals(db);
  const semantic = process.env.MODEL_DISABLED === '1' ? undefined
    : createSemantic(() => loadEmbedder(false, model => console.log(JSON.stringify({ event: 'model_loaded', model }))));
  semantic?.warm();

  app.post('/api/ai/plan-ideas', asyncRoute(async (req, res) => {
    const request = parseRequest(req.body);
    if (!request) { res.status(400).json({ error: 'Seçimler eksik. Baştan seçip tekrar dene.' }); return; }
    const userId: number = res.locals.user.id, now = Date.now();
    const own = ownSignals(db, userId), community = communitySignals(db, request.area, userId);
    const liked = new Map([...own].filter(([, score]) => score > 0));
    const passed = new Map([...own].filter(([, score]) => score < 0));
    const spot = (await bundled()).center(request.area, request.city);
    const [fetched, weather, fit, affinity] = await Promise.all([
      process.env.PLACES_DISABLED === '1' ? undefined : placesNear(db, request.area, { city: request.city, patience: 1500 }),
      process.env.PLACES_DISABLED === '1' || !spot ? undefined : weatherAt(db, spot.lat, spot.lon, { now }),
      semantic?.context(request, now),
      semantic?.similar(liked.size ? liked : new Map([...community].sort((a, b) => b[1].score - a[1].score).slice(0, 5).map(([id, v]) => [id, v.score])), passed),
    ]);
    // When the map service is silent, the list kept on this machine still says what exists nearby.
    const places = fetched ?? (process.env.PLACES_DISABLED === '1' ? undefined : (await bundled()).places(request.area, request.city));
    const result = recommend(request, { now, weather, places, own, community, affinity, semantic: fit, hidden: hiddenIdeas(db, userId), totalSignals: totalSignals(db) });
    const state = weather && describeWeather(weather);
    const note = [state && `${state} hava: ${weather!.temperature >= 33 ? 'serin' : 'kapalı mekân'} öneriler öne alındı.`, result.note].filter(Boolean).join(' ') || undefined;
    res.json({ source: 'engine', ...result, note } satisfies IdeaResult);
  }));

  /** Activities that match what someone typed, by meaning. */
  app.post('/api/ai/search-ideas', asyncRoute(async (req, res) => {
    const { q, area } = req.body || {};
    if (typeof q !== 'string' || q.trim().length < 3 || q.length > 150 || typeof area !== 'string' || !area.trim() || area.length > 80) {
      res.status(400).json({ error: 'Ne istediğini birkaç kelimeyle yaz.' }); return;
    }
    const scores = await semantic?.search(q.trim());
    if (!scores) { res.status(503).json({ error: 'Arama şu an kullanılamıyor. Biraz sonra tekrar dene.' }); return; }
    res.json({ source: 'engine', ...searchIdeas(q, scores, { area: area.trim(), now: Date.now(), hidden: hiddenIdeas(db, res.locals.user.id) }) } satisfies IdeaResult);
  }));

  /** Where the decided activity can be done. null means the map could not tell. */
  app.get('/api/ai/idea-places', asyncRoute(async (req, res) => {
    const { ideaId, area, city } = req.query;
    const activity = typeof ideaId === 'string' ? activityById.get(ideaId) : undefined;
    if (!activity || typeof area !== 'string' || !area.trim() || area.length > 80 || (city !== undefined && (typeof city !== 'string' || city.length > 100))) { res.status(400).json({ error: 'Öneri bulunamadı.' }); return; }
    res.json(process.env.PLACES_DISABLED === '1' ? { places: null } : await recommendVenues(db, activity, area, { city: typeof city === 'string' ? city : undefined }));
  }));

  /** Places that fit what people typed for a plan, plus a spot to fall back on so a plan can always be sent. */
  app.get('/api/ai/place-suggestions', asyncRoute(async (req, res) => {
    const { q, area, city } = req.query;
    if (typeof q !== 'string' || !q.trim() || q.length > 150 || typeof area !== 'string' || !area.trim() || area.length > 80 || (city !== undefined && (typeof city !== 'string' || city.length > 100))) { res.status(400).json({ error: 'Fikir ve bölge gerekli.' }); return; }
    const kind = kindFor(q), where = area.trim(), local = await bundled(), cityName = typeof city === 'string' ? city : undefined;
    const found = process.env.PLACES_DISABLED === '1' ? local.venues(kind, where, cityName, 6) : await venuesNear(db, kind, where, { city: cityName, local });
    const centre = local.center(where, cityName) ?? { lat: 41.0082, lon: 28.9784 };
    res.json({ kind, label: placeKinds[kind].label, places: (found ?? []).slice(0, 6), spot: { name: where, lat: centre.lat, lon: centre.lon } });
  }));

  /** Turns a position into the nearest area of the location picker. The position is not stored. */
  app.get('/api/ai/nearest-area', asyncRoute(async (req, res) => {
    const lat = Number(req.query.lat), lon = Number(req.query.lon);
    if (typeof req.query.lat !== 'string' || typeof req.query.lon !== 'string' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) { res.status(400).json({ error: 'Konum anlaşılamadı.' }); return; }
    res.json({ area: (await bundled()).nearest(lat, lon) ?? null });
  }));

  app.post('/api/ideas/choose', (req, res) => {
    const { ideaId, area, kind } = req.body || {};
    if (typeof ideaId !== 'string' || !activityById.has(ideaId) || typeof area !== 'string' || !area.trim() || area.length > 80 || !['chosen', 'final', 'passed'].includes(kind)) { res.status(400).json({ error: 'Seçim kaydedilemedi.' }); return; }
    const owner: number = res.locals.user.id;
    recordSignal(db, { activity: ideaId, area, kind, actor: `u:${owner}`, owner });
    res.json({ success: true });
  });

  app.post('/api/ideas/hide', (req, res) => {
    const id = req.body?.ideaId;
    if (typeof id !== 'string' || !activityById.has(id)) { res.status(400).json({ error: 'Öneri bulunamadı.' }); return; }
    hideIdea(db, res.locals.user.id, id);
    res.json({ success: true });
  });
  app.get('/api/ideas/preferences', (_req, res) => { res.json({ share: sharing(db, res.locals.user.id) }); });
  app.post('/api/ideas/preferences', (req, res) => {
    if (typeof req.body?.share !== 'boolean') { res.status(400).json({ error: 'Geçersiz tercih.' }); return; }
    setSharing(db, res.locals.user.id, req.body.share);
    res.json({ share: req.body.share });
  });
}
