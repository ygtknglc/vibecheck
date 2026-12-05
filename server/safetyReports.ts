import type Database from 'better-sqlite3';
export function initSafetyReports(db:Database.Database){db.exec(`CREATE TABLE IF NOT EXISTS safety_reports(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),target_type TEXT NOT NULL,target_id TEXT NOT NULL,reason TEXT NOT NULL,evidence TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL);`);}
