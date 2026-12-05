import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { asyncRoute } from './passwords';
import { activityById } from './engine/catalog';
import { loadEmbedder } from './engine/embedder';
import { recommend, type EngineRequest } from './engine/rank';
import { placesNear } from './engine/places';
import { venuesNear } from './engine/venues';
import { createSemantic } from './engine/semantic';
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
  const semantic = process.env.MODEL_DISABLED === '1' ? undefined : createSemantic(() => loadEmbedder());
  semantic?.warm();

  app.post('/api/ai/plan-ideas', asyncRoute(async (req, res) => {
    const request = parseRequest(req.body);
    if (!request) { res.status(400).json({ error: 'Seçimler eksik. Baştan seçip tekrar dene.' }); return; }
    const userId: number = res.locals.user.id, now = Date.now();
    const own = ownSignals(db, userId), community = communitySignals(db, request.area, userId);
    const [places, fit, affinity] = await Promise.all([
      process.env.PLACES_DISABLED === '1' ? undefined : placesNear(db, request.area, { city: request.city, patience: 1500 }),
      semantic?.context(request, now),
      semantic?.similar(own.size ? own : new Map([...community].sort((a, b) => b[1].score - a[1].score).slice(0, 5).map(([id, v]) => [id, v.score]))),
    ]);
    const result = recommend(request, { now, places, own, community, affinity, semantic: fit, hidden: hiddenIdeas(db, userId), totalSignals: totalSignals(db) });
    res.json({ source: 'engine', ...result } satisfies IdeaResult);
  }));

  /** Where the decided activity can be done. null means the map could not tell. */
  app.get('/api/ai/idea-places', asyncRoute(async (req, res) => {
    const { ideaId, area, city } = req.query;
    const activity = typeof ideaId === 'string' ? activityById.get(ideaId) : undefined;
    if (!activity || typeof area !== 'string' || !area.trim() || area.length > 80 || (city !== undefined && (typeof city !== 'string' || city.length > 100))) { res.status(400).json({ error: 'Öneri bulunamadı.' }); return; }
    if (!activity.place) { res.json({ places: [] }); return; }
    const found = process.env.PLACES_DISABLED === '1' ? undefined : await venuesNear(db, activity.place, area, { city: typeof city === 'string' ? city : undefined });
    res.json({ places: found?.length ? found : null });
  }));

  app.post('/api/ideas/choose', (req, res) => {
    const { ideaId, area, kind } = req.body || {};
    if (typeof ideaId !== 'string' || !activityById.has(ideaId) || typeof area !== 'string' || !area.trim() || area.length > 80 || !['chosen', 'final'].includes(kind)) { res.status(400).json({ error: 'Seçim kaydedilemedi.' }); return; }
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
