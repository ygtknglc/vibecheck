import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';

export function initJobs(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS background_jobs (
    name TEXT PRIMARY KEY, next_run INTEGER NOT NULL, lease_until INTEGER NOT NULL DEFAULT 0,
    owner TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_started INTEGER, last_success INTEGER,
    last_error TEXT, last_finished INTEGER
  )`);
}

// A durable recurring job: claim, retry and schedule survive process restarts.
// Handlers must be idempotent: a process can die after work commits but before acknowledgement.
export function recurringJob(db: Database.Database, name: string, interval: number, handler: () => unknown | Promise<unknown>) {
  initJobs(db);
  db.prepare('INSERT OR IGNORE INTO background_jobs(name,next_run) VALUES (?,?)').run(name,Date.now());
  const owner=randomUUID();let stopping=false;let current:Promise<void>|null=null;
  const claim=db.transaction(()=>{
    const now=Date.now();
    return db.prepare(`UPDATE background_jobs SET owner=?,lease_until=?,last_started=?
      WHERE name=? AND next_run<=? AND lease_until<=?`).run(owner,now+120000,now,name,now,now).changes>0;
  });
  const tick=()=>{
    if(stopping||current||!db.open)return;
    try{if(!claim.immediate())return;}catch{console.error(JSON.stringify({event:'job_claim_failed',job:name}));return;}
    current=(async()=>{
      const heartbeat=setInterval(()=>{try{if(db.open)db.prepare('UPDATE background_jobs SET lease_until=? WHERE name=? AND owner=?').run(Date.now()+120000,name,owner);}catch{console.error(JSON.stringify({event:'job_heartbeat_failed',job:name}));}},30000);heartbeat.unref();
      try {
        await handler();
        db.prepare(`UPDATE background_jobs SET next_run=?,lease_until=0,owner=NULL,attempts=0,last_success=?,last_finished=?,last_error=NULL WHERE name=? AND owner=?`).run(Date.now()+interval,Date.now(),Date.now(),name,owner);
      } catch(error) {
        const row=db.prepare('SELECT attempts FROM background_jobs WHERE name=?').get(name) as {attempts:number};
        // Store only error class, never provider responses or credentials.
        db.prepare(`UPDATE background_jobs SET next_run=?,lease_until=0,owner=NULL,attempts=attempts+1,last_finished=?,last_error=? WHERE name=? AND owner=?`).run(Date.now()+Math.min(3600000,1000*2**Math.min(row.attempts,12)),Date.now(),error instanceof Error?error.name:'UnknownError',name,owner);
        console.error(JSON.stringify({event:'job_failed',job:name}));
      } finally {clearInterval(heartbeat);}
    })().catch(()=>console.error(JSON.stringify({event:'job_state_write_failed',job:name}))).finally(()=>{current=null;});
  };
  const timer=setInterval(tick,500);timer.unref();tick();
  return async()=>{stopping=true;clearInterval(timer);await current;};
}
