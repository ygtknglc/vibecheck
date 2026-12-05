import {migrate} from './migrations';
import Database from 'better-sqlite3';
import { mkdir, cp, readFile } from 'node:fs/promises';
import path from 'node:path';
import {verifyBackup} from './maintenance';
import {eraseAccount} from './accountPrivacy';
export type DeletionLedger={formatVersion:1;instanceId:string;exportedAt:string;deletions:{userId:number;deletedAt:number}[]};
export function deletionLedger(db:Database.Database):DeletionLedger {
  const metadata:any=db.prepare("SELECT value FROM application_metadata WHERE key='instance_id'").get();
  if(!metadata)throw new Error('Database identity is missing; create a fresh snapshot with the updated application.');
  return {formatVersion:1,instanceId:metadata.value,exportedAt:new Date().toISOString(),deletions:db.prepare('SELECT user_id AS userId,deleted_at AS deletedAt FROM account_deletions ORDER BY user_id').all() as DeletionLedger['deletions']};
}
export async function restoreBackup(source:string,destination:string,ledgerFile:string) {
  source=path.resolve(source);destination=path.resolve(destination);
  if(destination===source||destination.startsWith(source+path.sep))throw new Error('Restore destination must be outside the snapshot');
  const ledger:DeletionLedger=JSON.parse(await readFile(ledgerFile,'utf8'));
  if(ledger.formatVersion!==1||typeof ledger.instanceId!=='string'||!Number.isFinite(Date.parse(ledger.exportedAt))||!Array.isArray(ledger.deletions)||!ledger.deletions.every(d=>Number.isSafeInteger(d.userId)&&d.userId>0&&Number.isSafeInteger(d.deletedAt)&&d.deletedAt>0))throw new Error('Invalid deletion ledger');
  await verifyBackup(source);
  const snapshot=new Database(path.join(source,'database.db'),{readonly:true});
  try {if(deletionLedger(snapshot).instanceId!==ledger.instanceId)throw new Error('Deletion ledger belongs to another database');}finally{snapshot.close();}
  // Never overwrite a running database or an existing directory.
  await mkdir(destination,{recursive:false,mode:0o700});
  await cp(path.join(source,'database.db'),path.join(destination,'database.db'),{errorOnExist:true,force:false});
  await cp(path.join(source,'uploads'),path.join(destination,'uploads'),{recursive:true});
  const db=new Database(path.join(destination,'database.db'));db.pragma('foreign_keys=ON');
  const previousMedia=process.env.MEDIA_DIR;process.env.MEDIA_DIR=path.join(destination,'uploads');
  try {
    migrate(db,'20261019-group-mute',()=>{if(!(db.prepare('PRAGMA table_info(squad_members)').all() as {name:string}[]).some(c=>c.name==='muted'))db.exec('ALTER TABLE squad_members ADD COLUMN muted INTEGER NOT NULL DEFAULT 0');});
    for(const item of ledger.deletions)eraseAccount(db,item.userId,item.deletedAt);
    // A restored snapshot must not resurrect old sessions or recovery links.
    db.exec("DELETE FROM sessions;DELETE FROM account_tokens;UPDATE mail_outbox SET body='',status='expired' WHERE status IN ('pending','failed')");
  } finally {db.close();if(previousMedia===undefined)delete process.env.MEDIA_DIR;else process.env.MEDIA_DIR=previousMedia;}
  await verifyBackup(destination);return destination;
}
