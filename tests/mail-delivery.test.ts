import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {initAccountTools,queueAccountMail,startMailWorker} from '../server/accountTools';
const wait=async(check:()=>boolean)=>{for(let i=0;i<60;i++){if(check())return;await new Promise(r=>setTimeout(r,100));}assert.fail('Mail worker timeout');};
test('mail delivery keeps a stable provider key across retries and exposes exhausted failures',async()=>{
 const db=new Database(':memory:');db.exec(`CREATE TABLE users(id INTEGER PRIMARY KEY,name TEXT,email TEXT);CREATE TABLE sessions(token_hash TEXT);INSERT INTO users VALUES(1,'A','a@example.test');`);initAccountTools(db);
 const oldFetch=globalThis.fetch;const saved=Object.fromEntries(['APP_URL','MAIL_TRANSPORT','MAIL_API_KEY','MAIL_FROM'].map(k=>[k,process.env[k]]));
 Object.assign(process.env,{APP_URL:'https://app.example.test',MAIL_TRANSPORT:'',MAIL_API_KEY:'test-only-not-real',MAIL_FROM:'test@example.test'});
 const keys:string[]=[];let reject=true;globalThis.fetch=async(_url,options)=>{keys.push((options?.headers as Record<string,string>)['Idempotency-Key']);return new Response('{}',{status:reject?503:200});};
 let stop:(()=>Promise<void>)|undefined;
 try{
  queueAccountMail(db,{id:1,email:'a@example.test'},'verify');stop=startMailWorker(db);await wait(()=>keys.length===1);await stop();
  let row=db.prepare('SELECT * FROM mail_outbox').get() as any;assert.equal(row.attempts,1);assert.equal(row.status,'pending');assert.ok(row.body);
  db.exec("UPDATE mail_outbox SET next_attempt=0;UPDATE background_jobs SET next_run=0");reject=false;stop=startMailWorker(db);await wait(()=>(db.prepare('SELECT status FROM mail_outbox').get() as any).status==='sent');await stop();
  row=db.prepare('SELECT * FROM mail_outbox').get() as any;assert.equal(row.body,'');assert.equal(keys[0],keys[1]);
  queueAccountMail(db,{id:1,email:'a@example.test'},'reset');db.exec("UPDATE mail_outbox SET attempts=5 WHERE status='pending';UPDATE background_jobs SET next_run=0");reject=true;stop=startMailWorker(db);await wait(()=>!!db.prepare("SELECT 1 FROM mail_outbox WHERE status='failed'").get());await stop();assert.equal((db.prepare("SELECT attempts FROM mail_outbox WHERE status='failed'").get() as any).attempts,6);assert.notEqual(keys[0],keys[2]);
 }finally{await stop?.();globalThis.fetch=oldFetch;for(const [key,value]of Object.entries(saved))if(value===undefined)delete process.env[key];else process.env[key]=value;db.close();}
});
