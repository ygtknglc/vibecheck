import path from 'node:path';
import { isIP } from 'node:net';
export function validateRuntime(env:NodeJS.ProcessEnv=process.env) {
  const errors:string[]=[];
  const publicDeployment=env.PUBLIC_DEPLOYMENT==='true';
  const port=Number(env.PORT||3000);
  if(!Number.isInteger(port)||port<1||port>65535)errors.push('PORT must be 1–65535');
  let origin:URL|undefined;
  if(env.APP_URL) {
    try {origin=new URL(env.APP_URL);if(!['http:','https:'].includes(origin.protocol)||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw new Error();}
    catch {errors.push('APP_URL must be a plain HTTP(S) origin');}
  }
  const proxy=env.TRUST_PROXY_CIDRS?.split(',').map(s=>s.trim()).filter(Boolean)||[];
  for(const cidr of proxy){const [address,prefix,...extra]=cidr.split('/');const family=isIP(address);if(!family||extra.length||(prefix!==undefined&&(!/^\d+$/.test(prefix)||Number(prefix)<1||Number(prefix)>(family===4?32:128))))errors.push('TRUST_PROXY_CIDRS must contain explicit IPs or CIDRs with a nonzero prefix');}
  if(publicDeployment) {
    if(env.NODE_ENV!=='production')errors.push('Public deployment requires NODE_ENV=production');
    if(!origin||origin.protocol!=='https:'||['localhost','127.0.0.1','[::1]'].includes(origin.hostname))errors.push('Public deployment requires a public HTTPS APP_URL');
    for(const key of ['DB_PATH','MEDIA_DIR','BACKUP_DIR'])if(!env[key]||!path.isAbsolute(env[key]!))errors.push(`${key} must be an absolute persistent path`);
    if(!env.MAIL_API_KEY||!env.MAIL_FROM||env.MAIL_TRANSPORT==='outbox')errors.push('Public deployment requires real mail delivery settings');
    if(!env.RESTIC_PASSWORD||!env.RESTIC_REPOSITORY||!/^(s3:|b2:|rest:|sftp:|azure:|gs:|swift:)/.test(env.RESTIC_REPOSITORY))errors.push('Public deployment requires encrypted remote backup settings');
    if(!env.ADMIN_EMAILS?.trim())errors.push('Public deployment requires ADMIN_EMAILS');
    if(!(Number(env.BACKUP_INTERVAL_HOURS??24)>0))errors.push('Public deployment requires scheduled backups');
    if(env.DB_PATH&&env.MEDIA_DIR&&path.resolve(env.DB_PATH)===path.resolve(env.MEDIA_DIR))errors.push('Database and media paths must differ');
  }
  if(errors.length)throw new Error(`Invalid runtime configuration: ${errors.join('; ')}`);
  return {publicDeployment,proxy,port};
}
