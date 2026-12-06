import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Express, Response } from 'express';
import type Database from 'better-sqlite3';
import { mutation } from './mutations';
import { notify } from './notifications';
import { initSignals, recordSignal, type Signal } from './engine/signals';
import { cleanIdea, isIdea, type OwnerPlan, type PlanStatus, type PublicPlanView } from '../src/lib/linkPlan';

const DAY = 86400000;

export function initLinkPlans(db: Database.Database) {
  initSignals(db);
  db.exec(`CREATE TABLE IF NOT EXISTS link_plans (
    id TEXT PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users(id), token TEXT NOT NULL UNIQUE,
    prompt TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', revision INTEGER NOT NULL DEFAULT 1,
    final_activity INTEGER, final_time INTEGER, created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS link_plan_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id TEXT NOT NULL REFERENCES link_plans(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, content TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS link_plan_voters (
    id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id TEXT NOT NULL REFERENCES link_plans(id) ON DELETE CASCADE,
    key_hash TEXT NOT NULL, name TEXT NOT NULL, updated_at INTEGER NOT NULL, UNIQUE(plan_id, key_hash)
  );
  CREATE TABLE IF NOT EXISTS link_plan_votes (
    voter_id INTEGER NOT NULL REFERENCES link_plan_voters(id) ON DELETE CASCADE,
    option_id INTEGER NOT NULL REFERENCES link_plan_options(id) ON DELETE CASCADE,
    PRIMARY KEY(voter_id, option_id)
  );`);
}

export function expiresAt(createdAt: number, status: PlanStatus, finalTime?: number) {
  const base = createdAt + 30 * DAY;
  return status === 'final' && finalTime !== undefined ? Math.max(base, finalTime + DAY) : base;
}

/** Remembers that people picked a catalog activity, so later suggestions can learn from it. */
function learn(db: Database.Database, optionId: number | bigint, kind: Signal['kind'], actor: string, owner: number) {
  const row = db.prepare("SELECT content FROM link_plan_options WHERE id = ? AND kind = 'activity'").get(optionId) as { content: string } | undefined;
  const idea = row && JSON.parse(row.content);
  if (idea?.ideaId) recordSignal(db, { activity: idea.ideaId, area: idea.area, kind, actor, owner });
}

export const voterLimitReached = (count: number) => count >= 30;

const writes = new Map<string, { count: number; reset: number }>();
export function takeWrite(ip: string, now: number) {
  for (const [key, value] of writes) if (value.reset <= now) writes.delete(key);
  const entry = writes.get(ip) || { count: 0, reset: now + 60_000 };
  writes.set(ip, entry);
  return ++entry.count <= 30;
}

export function planParts(db: Database.Database, row: any) {
  const options = db.prepare('SELECT * FROM link_plan_options WHERE plan_id = ? ORDER BY id').all(row.id) as any[];
  const activities = options.filter(o => o.kind === 'activity').map(o => ({ id: o.id as number, idea: JSON.parse(o.content) }));
  const times = options.filter(o => o.kind === 'time').map(o => ({ id: o.id as number, at: Number(o.content) }));
  const voters = (db.prepare('SELECT * FROM link_plan_voters WHERE plan_id = ? ORDER BY id').all(row.id) as any[]).map(v => ({
    name: v.name as string,
    optionIds: (db.prepare('SELECT option_id FROM link_plan_votes WHERE voter_id = ? ORDER BY option_id').all(v.id) as any[]).map(x => x.option_id as number),
  }));
  const final = row.status === 'final' ? { activityId: row.final_activity as number, timeId: row.final_time as number } : undefined;
  return { activities, times, voters, final, expiresAt: expiresAt(row.created_at, row.status, times.find(t => t.id === final?.timeId)?.at) };
}

const ownerView = (db: Database.Database, row: any): OwnerPlan =>
  ({ id: row.id, token: row.token, prompt: row.prompt, status: row.status, revision: row.revision, ...planParts(db, row) });

/** Everything the owner stored, without the share token or voter key hashes. */
export function exportLinkPlans(db: Database.Database, userId: number) {
  return (db.prepare('SELECT * FROM link_plans WHERE owner_id = ? ORDER BY created_at').all(userId) as any[]).map(row => {
    const { activities, times, voters, final } = planParts(db, row);
    return { prompt: row.prompt as string, status: row.status as PlanStatus, createdAt: row.created_at as number, activities, times, voters, final };
  });
}

export function installLinkPlans(app: Express, db: Database.Database) {
  initLinkPlans(db);
  const owned = (id: string, userId: number) => db.prepare('SELECT * FROM link_plans WHERE id = ? AND owner_id = ?').get(id, userId) as any;

  app.post('/api/link-plans', mutation(db, (req, res) => {
    const { prompt, activities, times } = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 500
      || !Array.isArray(activities) || activities.length < 1 || activities.length > 4 || !activities.every(isIdea)
      || !Array.isArray(times) || times.length < 1 || times.length > 6 || !times.every(Number.isSafeInteger)) {
      res.status(400).json({ error: 'İstek, 1–4 aktivite ve 1–6 zaman gerekli.' }); return;
    }
    const now = Date.now();
    if (times.some((at: number) => at <= now || at > now + 365 * DAY)) {
      res.status(400).json({ error: 'Zamanların hepsi gelecek bir tarih olmalı (en çok bir yıl sonrası).' }); return;
    }
    const id = randomUUID(), token = randomBytes(16).toString('hex');
    db.transaction(() => {
      db.prepare('INSERT INTO link_plans(id, owner_id, token, prompt, created_at) VALUES (?, ?, ?, ?, ?)').run(id, res.locals.user.id, token, prompt.trim(), now);
      const add = db.prepare('INSERT INTO link_plan_options(plan_id, kind, content) VALUES (?, ?, ?)');
      for (const idea of activities) learn(db, add.run(id, 'activity', JSON.stringify(cleanIdea(idea))).lastInsertRowid, 'chosen', `u:${res.locals.user.id}`, res.locals.user.id);
      for (const at of new Set<number>(times)) add.run(id, 'time', String(at));
    })();
    res.json({ id, token });
  }));

  app.get('/api/link-plans', (_req, res) => {
    const rows = db.prepare('SELECT * FROM link_plans WHERE owner_id = ? ORDER BY created_at DESC, rowid DESC').all(res.locals.user.id) as any[];
    res.json(rows.map(row => ownerView(db, row)));
  });

  app.get('/api/link-plans/:id', (req, res) => {
    const row = owned(req.params.id, res.locals.user.id);
    if (!row) { res.status(404).json({ error: 'Plan bulunamadı.' }); return; }
    res.json(ownerView(db, row));
  });

  const missing = (res: Response) => { res.status(404).json({ error: 'Plan bulunamadı.' }); };
  app.post('/api/link-plans/:id/:action', mutation(db, (req, res) => {
    const { action } = req.params;
    const row = owned(req.params.id, res.locals.user.id);
    if (!row || !['finalize', 'reopen', 'close'].includes(action)) { missing(res); return; }
    if (req.body?.revision !== row.revision) { res.status(409).json({ error: 'Yeni bir cevap geldi. Sonuçları kontrol edip tekrar onayla.' }); return; }
    if (action === 'finalize') {
      if (row.status !== 'open') { res.status(409).json({ error: 'Plan açık değil.' }); return; }
      const { activities, times, expiresAt: until } = planParts(db, row);
      const { activityId, timeId } = req.body;
      if (until <= Date.now() || !activities.some(a => a.id === activityId) || !times.some(t => t.id === timeId)) {
        res.status(400).json({ error: 'Bir aktivite ve bir zaman seç. Süresi dolan plan kesinleştirilemez.' }); return;
      }
      db.prepare("UPDATE link_plans SET status = 'final', final_activity = ?, final_time = ?, revision = revision + 1 WHERE id = ?").run(activityId, timeId, row.id);
      learn(db, activityId, 'final', `u:${row.owner_id}`, row.owner_id);
    } else {
      db.prepare('UPDATE link_plans SET status = ?, final_activity = NULL, final_time = NULL, revision = revision + 1 WHERE id = ?').run(action === 'close' ? 'closed' : 'open', row.id);
    }
    res.json({ success: true });
  }));

  app.delete('/api/link-plans/:id', mutation(db, (req, res) => {
    const result = db.prepare('DELETE FROM link_plans WHERE id = ? AND owner_id = ?').run(req.params.id, res.locals.user.id);
    if (!result.changes) { missing(res); return; }
    res.json({ success: true });
  }));
}

const keyPattern = /^[0-9a-f]{32}$/;
const digest = (key: string) => createHash('sha256').update(key).digest('hex');

/** Routes for friends without an account. Must be installed before the login gate. */
export function installPublicLinkPlans(app: Express, db: Database.Database) {
  initLinkPlans(db);
  app.use('/api/public/plans', (_req, res, next) => { res.setHeader('X-Robots-Tag', 'noindex'); next(); });

  const find = (token: string, res: Response) => {
    const row = db.prepare('SELECT p.*, u.name AS owner_name FROM link_plans p JOIN users u ON u.id = p.owner_id WHERE p.token = ? AND u.deleted_at IS NULL').get(token) as any;
    if (!row) { res.status(404).json({ error: 'Bu plan bulunamadı. Linki kontrol et.' }); return; }
    const parts = planParts(db, row);
    if (row.status === 'closed' || parts.expiresAt <= Date.now()) { res.status(410).json({ error: 'Bu link kapatılmış veya süresi dolmuş.' }); return; }
    return { row, parts };
  };

  const view = (row: any, key: string): PublicPlanView => {
    const { activities, times, voters, final } = planParts(db, row);
    const own = keyPattern.test(key) ? db.prepare('SELECT id FROM link_plan_voters WHERE plan_id = ? AND key_hash = ?').get(row.id, digest(key)) as any : undefined;
    const base: PublicPlanView = { ownerName: row.owner_name, status: row.status, activities, times, final };
    if (!own) return base;
    const ids = db.prepare('SELECT id FROM link_plan_voters WHERE plan_id = ? ORDER BY id').all(row.id) as any[];
    return { ...base, voters, mine: voters[ids.findIndex(v => v.id === own.id)] };
  };

  app.get('/api/public/plans/:token', (req, res) => {
    const found = find(req.params.token, res);
    if (found) res.json(view(found.row, req.get('X-Voter-Key') || ''));
  });

  app.put('/api/public/plans/:token/response', (req, res) => {
    if (!takeWrite(req.ip || 'unknown', Date.now())) {
      res.setHeader('Retry-After', 60); res.status(429).json({ error: 'Çok fazla deneme. Bir dakika sonra tekrar dene.' }); return;
    }
    const key = req.get('X-Voter-Key') || '';
    const { name, optionIds } = req.body || {};
    if (!keyPattern.test(key) || typeof name !== 'string' || !name.trim() || name.trim().length > 40 || !Array.isArray(optionIds) || optionIds.length > 10) {
      res.status(400).json({ error: 'Adını yaz (en çok 40 karakter) ve seçimlerini kontrol et.' }); return;
    }
    db.transaction(() => {
      const found = find(req.params.token, res);
      if (!found) return;
      const { row, parts } = found;
      if (row.status !== 'open') { res.status(409).json({ error: 'Plan kesinleşti; artık oy verilemiyor.' }); return; }
      const known = new Set([...parts.activities, ...parts.times].map(o => o.id));
      if (!optionIds.every((id: unknown) => known.has(id as number))) { res.status(400).json({ error: 'Seçenekler değişmiş. Sayfayı yenile.' }); return; }
      const hash = digest(key);
      let voter = db.prepare('SELECT id FROM link_plan_voters WHERE plan_id = ? AND key_hash = ?').get(row.id, hash) as any;
      if (!voter) {
        if (voterLimitReached(parts.voters.length)) { res.status(409).json({ error: 'Bu plan en fazla 30 cevap alabilir.' }); return; }
        voter = { id: db.prepare('INSERT INTO link_plan_voters(plan_id, key_hash, name, updated_at) VALUES (?, ?, ?, ?)').run(row.id, hash, name.trim(), Date.now()).lastInsertRowid };
        // The organizer hears about each new friend once, not about every change of mind.
        notify(db, row.owner_id, 'plan', `${name.trim()} “${String(row.prompt).slice(0, 60)}” planına oy verdi.`, `link-vote:${voter.id}`);
      } else db.prepare('UPDATE link_plan_voters SET name = ?, updated_at = ? WHERE id = ?').run(name.trim(), Date.now(), voter.id);
      db.prepare('DELETE FROM link_plan_votes WHERE voter_id = ?').run(voter.id);
      const add = db.prepare('INSERT INTO link_plan_votes(voter_id, option_id) VALUES (?, ?)');
      for (const id of new Set<number>(optionIds)) { add.run(voter.id, id); learn(db, id, 'vote', `v:${voter.id}`, row.owner_id); }
      db.prepare('UPDATE link_plans SET revision = revision + 1 WHERE id = ?').run(row.id);
      res.json(view(row, key));
    }).immediate();
  });
}
