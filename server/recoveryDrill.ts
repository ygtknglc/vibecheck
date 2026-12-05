import type Database from 'better-sqlite3';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {deletionLedger,restoreBackup} from './restore';
// Exercise the real restore path, including the latest deletion ledger, without
// touching the live database. Successful integrity checks alone are insufficient.
export async function recoveryDrill(db:Database.Database,snapshot:string){
  const temporary=await mkdtemp(path.join(tmpdir(),'vibecheck-recovery-drill-'));
  try{
    const ledger=path.join(temporary,'deletions.json');
    await writeFile(ledger,JSON.stringify(deletionLedger(db)),{mode:0o600});
    await restoreBackup(snapshot,path.join(temporary,'restored'),ledger);
  }finally{await rm(temporary,{recursive:true,force:true});}
}
