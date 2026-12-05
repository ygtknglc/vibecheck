import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
export async function testServer(){
  const directory=await mkdtemp(path.join(tmpdir(),'vibecheck-features-'));const port=32000+Math.floor(Math.random()*10000);const base=`http://127.0.0.1:${port}`;
  const env={...process.env,NODE_ENV:'production',PUBLIC_DEPLOYMENT:'false',PORT:String(port),HOST:'127.0.0.1',DB_PATH:path.join(directory,'test.db'),MEDIA_DIR:path.join(directory,'uploads'),BACKUP_DIR:path.join(directory,'backups'),BACKUP_INTERVAL_HOURS:'0',MAIL_TRANSPORT:'outbox',MAIL_API_KEY:'',MAIL_FROM:'',APP_URL:base,ADMIN_EMAILS:'a@example.test',PLACES_DISABLED:'1',MODEL_DISABLED:'1'};
  let child=spawn(process.execPath,['--import','tsx',path.join(root,'server.ts')],{cwd:root,env,stdio:['ignore','pipe','pipe']});let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
  const close=async()=>{child.kill('SIGTERM');await new Promise<void>(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',()=>resolve());});await rm(directory,{recursive:true,force:true});};
  try{let started=false;for(let i=0;i<100;i++){try{await fetch(base+'/health');started=true;break;}catch{}if(child.exitCode!==null)throw new Error(logs);await new Promise(r=>setTimeout(r,100));}if(!started)throw new Error(logs||'Test server failed to start');}catch(error){await close();throw error;}
  const request=async(url:string,body?:object,cookie='',method=body?'POST':'GET')=>{const response=await fetch(base+url,{method,headers:{'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined});return{status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]||''};};
  const restart=async()=>{
    child.kill('SIGTERM');await new Promise<void>(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',()=>resolve());});
    child=spawn(process.execPath,['--import','tsx',path.join(root,'server.ts')],{cwd:root,env,stdio:['ignore','pipe','pipe']});
    logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
    for(let i=0;i<100;i++){if(child.exitCode!==null)throw new Error(logs);try{const ready=await fetch(base+'/ready');if(ready.ok)return;}catch{}await new Promise(r=>setTimeout(r,100));}
    throw new Error(logs||'Restart failed');
  };
  return{directory,base,env,request,close,restart};
}
