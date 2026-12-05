import { config } from 'dotenv';
import { validateRuntime } from '../server/runtimeConfig';
config({path:'.env.production',quiet:true});
try {
  validateRuntime({...process.env,NODE_ENV:'production',PUBLIC_DEPLOYMENT:'true',DB_PATH:process.env.DB_PATH||'/data/vibecheck.db',MEDIA_DIR:process.env.MEDIA_DIR||'/data/uploads',BACKUP_DIR:process.env.BACKUP_DIR||'/data/backups'});
  const domain=process.env.APP_DOMAIN;
  if(!domain || new URL(process.env.APP_URL!).hostname!==domain)throw new Error('APP_DOMAIN must match APP_URL');
  console.log('Production configuration structure is valid. DNS, TLS, mail delivery and off-site backup still require live verification.');
}catch(error){console.error(error instanceof Error?error.message:'Configuration check failed');process.exitCode=1;}
