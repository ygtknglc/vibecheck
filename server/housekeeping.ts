import {recurringJob} from './jobs';
import type Database from 'better-sqlite3';
export function cleanOperationalData(db:Database.Database,now=Date.now()) {
  const day=86400000;
  db.transaction(()=>{
    db.prepare('DELETE FROM account_tokens WHERE expires<=?').run(now);
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(now);
    db.prepare('DELETE FROM error_events WHERE created_at<?').run(now-30*day);
    db.prepare("UPDATE mail_outbox SET body='',status='expired' WHERE status IN ('pending','failed') AND created_at<?").run(now-2*day);
    db.prepare("DELETE FROM mail_outbox WHERE status IN ('sent','expired') AND created_at<?").run(now-30*day);
    db.prepare('DELETE FROM notifications WHERE created_at<?').run(now-180*day);
    // Keep identity/fingerprint tombstones; an old retry must never apply the mutation twice.
    db.prepare("UPDATE mutation_receipts SET response=?,status=410 WHERE created_at<? AND status!=410").run(JSON.stringify({error:'İşlem yanıtının saklama süresi doldu. Güncel veriyi yeniden yükleyin.'}),now-90*day);
  })();
}
export function scheduleHousekeeping(db:Database.Database) {
  return recurringJob(db,'housekeeping',3600000,()=>cleanOperationalData(db));
}
