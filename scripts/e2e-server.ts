import { mkdtempSync, rmSync,writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const directory=mkdtempSync(path.join(tmpdir(),'vibecheck-e2e-'));
Object.assign(process.env,{NODE_ENV:'production',PUBLIC_DEPLOYMENT:'false',PORT:'3177',HOST:'127.0.0.1',APP_URL:'http://127.0.0.1:3177',DB_PATH:path.join(directory,'test.db'),MEDIA_DIR:path.join(directory,'uploads'),BACKUP_DIR:path.join(directory,'backups'),BACKUP_INTERVAL_HOURS:'0',MAIL_API_KEY:'',MAIL_FROM:'',MAIL_TRANSPORT:'',ADMIN_EMAILS:'',PLACES_DISABLED:'1',MODEL_DISABLED:'1',AUTH_ATTEMPTS_PER_15_MIN:'1000'});
if(process.env.VIBECHECK_E2E_MARKER)writeFileSync(process.env.VIBECHECK_E2E_MARKER,JSON.stringify({database:path.join(directory,'test.db')}));
process.once('exit',()=>{rmSync(directory,{recursive:true,force:true});if(process.env.VIBECHECK_E2E_MARKER)rmSync(process.env.VIBECHECK_E2E_MARKER,{force:true});});
await import('../server');
