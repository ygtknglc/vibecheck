import {uploadRemoteBackup} from './remoteBackup';
import {recurringJob} from './jobs';
import Database from 'better-sqlite3';
import { mkdir, cp, rename, stat, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { mediaDirectory } from './media';
export async function verifyBackup(location:string){
  const info=await stat(location);const file=info.isDirectory()?path.join(location,'database.db'):location;
  const restored=new Database(file,{readonly:true});
  try{
    const integrity=restored.pragma('integrity_check') as any[];if(integrity.some(row=>Object.values(row)[0]!=='ok'))throw new Error('Veritabanı bütünlük kontrolü başarısız.');
    if((restored.pragma('foreign_key_check') as any[]).length)throw new Error('Veritabanı ilişki kontrolü başarısız.');
    const mediaTable=restored.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='media_files'").get();
    if(mediaTable&&info.isDirectory()){
      const rows=restored.prepare('SELECT filename FROM media_files WHERE deleted_at IS NULL').all() as any[];
      for(const row of rows)await stat(path.join(location,'uploads',row.filename));
    }
    return {ok:true};
  }finally{restored.close();}
}
export const KEEP_NEWEST=30;
export async function pruneBackups(root:string,days=Number(process.env.BACKUP_RETENTION_DAYS??30)) {
  if(!Number.isFinite(days)||days<1)return;
  const entries=await readdir(root,{withFileTypes:true});
  const completed=entries.filter(e=>e.isDirectory()&&/^vibecheck-\d{4}-\d{2}-\d{2}T[\dTZ.-]+$/.test(e.name)).map(e=>e.name).sort().reverse();
  // Preserve the newest snapshots whatever their age, so a long pause never leaves a single recovery point.
  for(const name of completed.slice(KEEP_NEWEST))if((await stat(path.join(root,name))).mtimeMs<Date.now()-days*86400000)await rm(path.join(root,name),{recursive:true});
}
export async function createBackup(db:Database.Database){
  const root=path.resolve(process.env.BACKUP_DIR||path.join(path.dirname(process.env.DB_PATH||'vibecheck.db'),'backups'));
  await mkdir(root,{recursive:true});const label=`vibecheck-${new Date().toISOString().replace(/[:.]/g,'-')}`;const pending=path.join(root,`${label}.pending`);const destination=path.join(root,label);
  await mkdir(pending,{recursive:false});await db.backup(path.join(pending,'database.db'));
  try{await cp(mediaDirectory(),path.join(pending,'uploads'),{recursive:true});}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;await mkdir(path.join(pending,'uploads'),{recursive:true});}
  await verifyBackup(pending);await rename(pending,destination);
  const mirror=process.env.BACKUP_MIRROR_DIR?path.resolve(process.env.BACKUP_MIRROR_DIR):null;
  if(mirror){
    if(mirror===root || mirror.startsWith(root+path.sep))throw new Error('Backup mirror must be outside the primary backup directory');
    await mkdir(mirror,{recursive:true});const mirrorPending=path.join(mirror,`${label}.pending`);
    await cp(destination,mirrorPending,{recursive:true});await verifyBackup(mirrorPending);await rename(mirrorPending,path.join(mirror,label));await pruneBackups(mirror);
  }
  await uploadRemoteBackup(destination);
  await pruneBackups(root);return destination;
}
export function scheduleBackups(db:Database.Database){
  const hours=Number(process.env.BACKUP_INTERVAL_HOURS??24);if(!Number.isFinite(hours)||hours<=0)return async()=>{};
  return recurringJob(db,'verified-backup',Math.min(Math.max(hours,1)*3600000,2147483647),async()=>{
    const location=await createBackup(db);const {recoveryDrill}=await import('./recoveryDrill');await recoveryDrill(db,location);console.log(JSON.stringify({event:'backup_completed',location}));
  });
}
