import type Database from 'better-sqlite3';
import { activityById } from './catalog';
import { areaKey } from './places';

// A pass counts against an idea for its owner only; it is never shared with the community totals.
const weights = { chosen: 1, vote: 2, final: 4, passed: -1 } as const;
export type Signal = { activity: string; area: string; kind: keyof typeof weights; actor: string; owner: number };

export function initSignals(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS idea_signals(activity TEXT NOT NULL, area TEXT NOT NULL, kind TEXT NOT NULL, actor TEXT NOT NULL, owner_id INTEGER NOT NULL, day INTEGER NOT NULL, weight INTEGER NOT NULL, PRIMARY KEY(activity, area, kind, actor, day));
  CREATE TABLE IF NOT EXISTS idea_hidden(user_id INTEGER NOT NULL, activity TEXT NOT NULL, PRIMARY KEY(user_id, activity));
  CREATE TABLE IF NOT EXISTS idea_settings(user_id INTEGER PRIMARY KEY, share INTEGER NOT NULL);`);
}

const allowed = 'owner_id NOT IN (SELECT user_id FROM idea_settings WHERE share = 0)';
export const sharing = (db: Database.Database, userId: number) => (db.prepare('SELECT share FROM idea_settings WHERE user_id = ?').get(userId) as any)?.share !== 0;
export const setSharing = (db: Database.Database, userId: number, share: boolean) => { db.prepare('INSERT OR REPLACE INTO idea_settings VALUES (?, ?)').run(userId, share ? 1 : 0); };

/** Stored once per person, activity, event and day. Nothing is stored for people who turned learning off. */
export function recordSignal(db: Database.Database, { activity, area, kind, actor, owner }: Signal, now = Date.now()) {
  if (!activityById.has(activity) || !sharing(db, owner)) return;
  db.prepare('INSERT OR IGNORE INTO idea_signals VALUES (?, ?, ?, ?, ?, ?, ?)').run(activity, areaKey(area), kind, actor, owner, Math.floor(now / 86400000), weights[kind]);
}

/** Anonymous totals for an area, from everyone except the person asking. */
export function communitySignals(db: Database.Database, area: string, viewer: number) {
  const rows = db.prepare(`SELECT activity, SUM(weight) AS score, COUNT(DISTINCT owner_id) AS accounts FROM idea_signals WHERE area = ? AND owner_id != ? AND weight > 0 AND ${allowed} GROUP BY activity`).all(areaKey(area), viewer) as { activity: string; score: number; accounts: number }[];
  return new Map(rows.map(r => [r.activity, { score: r.score, accounts: r.accounts }]));
}

export function ownSignals(db: Database.Database, userId: number) {
  const rows = db.prepare(`SELECT activity, SUM(weight) AS score FROM idea_signals WHERE owner_id = ? AND actor = ? AND ${allowed} GROUP BY activity`).all(userId, `u:${userId}`) as { activity: string; score: number }[];
  return new Map(rows.map(r => [r.activity, r.score]));
}

export const totalSignals = (db: Database.Database) => (db.prepare(`SELECT COUNT(*) AS n FROM idea_signals WHERE ${allowed}`).get() as { n: number }).n;
export const hideIdea = (db: Database.Database, userId: number, activity: string) => { if (activityById.has(activity)) db.prepare('INSERT OR IGNORE INTO idea_hidden VALUES (?, ?)').run(userId, activity); };
export const hiddenIdeas = (db: Database.Database, userId: number) => new Set((db.prepare('SELECT activity FROM idea_hidden WHERE user_id = ?').all(userId) as { activity: string }[]).map(r => r.activity));
export const exportSignals = (db: Database.Database, userId: number) => ({
  share: sharing(db, userId), hidden: [...hiddenIdeas(db, userId)],
  signals: db.prepare('SELECT activity, area, kind, day, weight FROM idea_signals WHERE owner_id = ? ORDER BY day').all(userId),
});
