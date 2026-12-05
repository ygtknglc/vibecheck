import { randomBytes, randomUUID } from 'node:crypto';
import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { mutation } from './mutations';
import { cleanIdea, isIdea, type OwnerPlan, type PlanStatus } from '../src/lib/linkPlan';

const DAY = 86400000;

export function initLinkPlans(db: Database.Database) {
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
      for (const idea of activities) add.run(id, 'activity', JSON.stringify(cleanIdea(idea)));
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
}
