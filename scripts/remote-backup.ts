import {config} from 'dotenv';
import {restic} from '../server/remoteBackup';
config({path:['.env.production','.env.local','.env'],quiet:true});
const action=process.argv[2];
try{
  if(action==='init')await restic(['init']);
  else if(action==='check')await restic(['check','--read-data-subset=10%']);
  else throw new Error('Usage: npm run backup:remote -- init|check');
  console.log(`Remote repository ${action}: OK`);
}catch(error){console.error(error instanceof Error?error.message:'Remote backup failed');process.exitCode=1;}
