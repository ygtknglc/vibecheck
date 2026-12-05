import {spawn} from 'node:child_process';
export function remoteBackupConfigured(){return !!(process.env.RESTIC_REPOSITORY&&process.env.RESTIC_PASSWORD);}
export function restic(args:string[]){
  if(!remoteBackupConfigured())throw new Error('Remote backup credentials are not configured');
  if(!/^(s3:|b2:|rest:|sftp:|azure:|gs:|swift:)/.test(process.env.RESTIC_REPOSITORY!))throw new Error('Remote backup requires a remote repository');
  return new Promise<void>((resolve,reject)=>{
    // Keep provider output out of application logs: it may contain remote URLs.
    const child=spawn('restic',args,{stdio:'ignore',env:process.env,timeout:600000,killSignal:'SIGKILL'});
    child.once('error',()=>reject(new Error('RemoteBackupProcessError')));
    child.once('exit',code=>code===0?resolve():reject(new Error('RemoteBackupFailed')));
  });
}
export async function uploadRemoteBackup(snapshot:string){
  if(!remoteBackupConfigured())return;
  await restic(['backup','--tag','vibecheck',snapshot]);
}
