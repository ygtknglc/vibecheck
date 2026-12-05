import Database from 'better-sqlite3';
import {config} from 'dotenv';
import {writeFile} from 'node:fs/promises';
import {deletionLedger} from '../server/restore';
config({path:['.env.local','.env'],quiet:true});
const output=process.argv[2];
if(!output){console.error('Usage: npm run privacy:ledger -- /new/private/deletions.json');process.exitCode=1;}
else {
  const db=new Database(process.env.DB_PATH||'vibecheck.db',{readonly:true});
  try {await writeFile(output,JSON.stringify(deletionLedger(db),null,2),{flag:'wx',mode:0o600});console.log('Deletion ledger exported. Keep the latest copy separately from older snapshots.');}
  finally {db.close();}
}
