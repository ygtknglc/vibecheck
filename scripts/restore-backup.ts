import {restoreBackup} from '../server/restore';
const [source,destination,ledger]=process.argv.slice(2);
if(!source||!destination||!ledger){console.error('Usage: npm run backup:restore -- /snapshot /new-destination /latest-deletions.json');process.exitCode=1;}
else {try{console.log(`Restore verified: ${await restoreBackup(source,destination,ledger)}`);}catch(error){console.error(error instanceof Error?error.message:'Restore failed');process.exitCode=1;}}
