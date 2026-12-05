import { migrate } from './migrations';
import { createHash } from 'node:crypto';
import type { Request, Response, RequestHandler } from 'express';
import type Database from 'better-sqlite3';

const initialized = new WeakSet<object>();
// Only synchronous SQLite-backed handlers use this wrapper. Mutation and receipt
// commit in the same transaction; a lost HTTP response can safely be replayed.
export function mutation(db: Database.Database, handler: (req: Request, res: Response) => unknown): RequestHandler {
  if (!initialized.has(db)) {
    db.exec(`CREATE TABLE IF NOT EXISTS mutation_receipts (
      user_id INTEGER NOT NULL REFERENCES users(id), request_id TEXT NOT NULL,
      fingerprint TEXT NOT NULL, status INTEGER NOT NULL, response TEXT NOT NULL,
      PRIMARY KEY(user_id, request_id)
    )`);
    migrate(db,'20261019-receipt-retention',()=>{
      const columns=db.prepare('PRAGMA table_info(mutation_receipts)').all() as {name:string}[];
      if(!columns.some(c=>c.name==='created_at'))db.exec('ALTER TABLE mutation_receipts ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0');
      db.prepare('UPDATE mutation_receipts SET created_at=? WHERE created_at=0').run(Date.now());
      db.exec('CREATE INDEX IF NOT EXISTS mutation_receipts_created ON mutation_receipts(created_at)');
    });
    initialized.add(db);
  }
  return (req, res, next) => {
    const id = req.get('Idempotency-Key');
    if (!id) { handler(req, res); return; }
    if (!/^[a-zA-Z0-9-]{16,80}$/.test(id)) { res.status(400).json({ error: 'Geçersiz istek kimliği.' }); return; }
    const fingerprint = createHash('sha256').update(`${req.method}:${req.originalUrl}:${JSON.stringify(req.body ?? null)}`).digest('hex');
    const originalJSON = res.json;
    let response: { status: number; body: unknown } | undefined;
    try {
      db.transaction(() => {
        const cached: any = db.prepare('SELECT * FROM mutation_receipts WHERE user_id = ? AND request_id = ?').get(res.locals.user.id, id);
        if (cached) {
          if (cached.fingerprint !== fingerprint) { response = { status: 409, body: { error: 'İstek kimliği farklı bir işlemde kullanılmış.' } }; return; }
          res.setHeader('Idempotency-Replayed', 'true');
          response = { status: cached.status, body: JSON.parse(cached.response) }; return;
        }
        res.json = function (body: unknown) { response = { status: res.statusCode, body }; return res; };
        try { handler(req, res); } finally { res.json = originalJSON; }
        if (!response) throw new Error('Mutation handler must respond synchronously with JSON.');
        if (response.status >= 500) throw new Error('Mutation failed.');
        db.prepare('INSERT INTO mutation_receipts(user_id,request_id,fingerprint,status,response,created_at) VALUES (?, ?, ?, ?, ?, ?)').run(res.locals.user.id, id, fingerprint, response.status, JSON.stringify(response.body),Date.now());
      }).immediate();
      res.status(response!.status).json(response!.body);
    } catch (error) { res.json = originalJSON; next(error); }
  };
}
