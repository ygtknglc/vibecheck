import {recurringJob} from './jobs';
import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { mutation } from './mutations';
export function initNotifications(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL,
    title TEXT NOT NULL, squad_id TEXT, source TEXT NOT NULL, created_at INTEGER NOT NULL, read_at INTEGER,
    UNIQUE(user_id, source)
  ); CREATE INDEX IF NOT EXISTS notifications_user ON notifications(user_id, id);`);
}
export function notify(db: Database.Database, userId: number, kind: string, title: string, source: string, squadId?: string) {
  if(squadId&&(db.prepare('SELECT muted FROM squad_members WHERE squad_id=? AND user_id=?').get(squadId,userId) as any)?.muted)return;
  db.prepare('INSERT OR IGNORE INTO notifications(user_id,kind,title,squad_id,source,created_at) VALUES (?,?,?,?,?,?)').run(userId, kind, title.slice(0,300), squadId || null, source, Date.now());
}
export function notifySquad(db: Database.Database, squadId: string, actor: number, kind: string, title: string, source: string) {
  const rows = db.prepare('SELECT user_id FROM squad_members WHERE squad_id = ? AND user_id != ?').all(squadId, actor) as { user_id: number }[];
  for (const row of rows) notify(db, row.user_id, kind, title, source, squadId);
}
export function installNotifications(app: Express, db: Database.Database) {
  initNotifications(db);
  app.get('/api/notifications', (req, res) => {
    const cursor = Number(req.query.before || Number.MAX_SAFE_INTEGER);
    const items = db.prepare('SELECT * FROM notifications WHERE user_id = ? AND id < ? ORDER BY id DESC LIMIT 30').all(res.locals.user.id, Number.isFinite(cursor) ? cursor : Number.MAX_SAFE_INTEGER);
    const unread: any = db.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id = ? AND read_at IS NULL').get(res.locals.user.id);
    res.json({ items, unread: unread.count });
  });
  app.post('/api/notifications/read', mutation(db, (req,res) => {
    if (req.body?.all === true) db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(Date.now(), res.locals.user.id);
    else if (Number.isInteger(req.body?.id)) db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND id = ?').run(Date.now(), res.locals.user.id, req.body.id);
    else { res.status(400).json({ error: 'Geçersiz bildirim.' }); return; }
    res.json({ success: true });
  }));
}

// Materialize reminders even when no browser is open. UNIQUE(user_id,source)
// makes restart/retry safe, and a rescheduled plan gets a new reminder.
export function createDueReminders(db:Database.Database,now=Date.now()) {
  return db.transaction(()=>{
    const upcoming=db.prepare(`SELECT p.id,p.squad_id,p.title,p.start,m.user_id FROM group_plans p
      JOIN squad_members m ON m.squad_id=p.squad_id JOIN squads s ON s.id=p.squad_id
      WHERE s.archived_at IS NULL AND p.status='locked' AND p.start>? AND p.start<=?`).all(now,now+3600000) as any[];
    for(const p of upcoming)notify(db,p.user_id,'reminder',`Yaklaşan plan: ${p.title}`,`reminder:${p.id}:${p.start}`,p.squad_id);
  }).immediate();
}
export function startReminderWorker(db:Database.Database){return recurringJob(db,'plan-reminders',30000,()=>createDueReminders(db));}
