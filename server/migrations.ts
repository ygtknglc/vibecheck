import type Database from 'better-sqlite3';
// New schema changes are recorded transactionally. Existing module bootstrap remains idempotent.
export function migrate(db:Database.Database,id:string,apply:()=>void) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(id TEXT PRIMARY KEY,applied_at INTEGER NOT NULL)');
  db.transaction(()=>{
    if(db.prepare('SELECT 1 FROM schema_migrations WHERE id=?').get(id))return;
    apply();db.prepare('INSERT INTO schema_migrations VALUES (?,?)').run(id,Date.now());
  })();
}
