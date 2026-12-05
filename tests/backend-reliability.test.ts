import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import path from 'node:path';
import {testServer} from './helpers/server';
import {initJobs,recurringJob} from '../server/jobs';
import {createDueReminders} from '../server/notifications';
const wait=async(check:()=>boolean)=>{for(let i=0;i<80;i++){if(check())return;await new Promise(r=>setTimeout(r,100));}assert.fail('Condition timed out');};

test('durable jobs recover expired leases, retry failures and prevent overlapping workers',async()=>{
 const db=new Database(':memory:');initJobs(db);let calls=0,release!:()=>void;
 const hold=new Promise<void>(r=>release=r);
 db.prepare('INSERT INTO background_jobs(name,next_run,lease_until,owner) VALUES (?,?,?,?)').run('recover',0,Date.now()+60000,'dead-process');
 const a=recurringJob(db,'recover',60000,async()=>{calls++;await hold;});
 const b=recurringJob(db,'recover',60000,()=>{calls++;});
 try{
   assert.equal(calls,0);db.prepare('UPDATE background_jobs SET lease_until=0 WHERE name=?').run('recover');await wait(()=>calls===1);assert.equal(calls,1);release();await wait(()=>!!(db.prepare('SELECT last_success FROM background_jobs').get() as any).last_success);
   const success=(db.prepare('SELECT last_success FROM background_jobs').get() as any).last_success;assert.ok(success);
 }finally{release();await a();await b();}
 let attempts=0;const failing=recurringJob(db,'retry',60000,()=>{if(++attempts===1)throw new TypeError('secret provider URL');});
 await wait(()=>!!(db.prepare("SELECT last_error FROM background_jobs WHERE name='retry'").get() as any).last_error);
 assert.equal((db.prepare("SELECT last_error FROM background_jobs WHERE name='retry'").get() as any).last_error,'TypeError');
 await failing();db.prepare("UPDATE background_jobs SET next_run=0 WHERE name='retry'").run();
 const resumed=recurringJob(db,'retry',60000,()=>{attempts++;});try{await wait(()=>!!(db.prepare("SELECT last_success FROM background_jobs WHERE name='retry'").get() as any).last_success);assert.equal(attempts,2);}finally{await resumed();db.close();}
});

test('live updates are authenticated, transaction-bound, user scoped and revoked with the session',async()=>{
 const s=await testServer(),db=new Database(path.join(s.directory,'test.db'));const abort=new AbortController();let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
 try{
  assert.equal((await fetch(s.base+'/api/live')).status,401);
  const a=await s.request('/api/auth/register',{name:'A',email:'live-a@example.test',password:'live password 123'}),b=await s.request('/api/auth/register',{name:'B',email:'live-b@example.test',password:'live password 123'}),c=await s.request('/api/auth/register',{name:'C',email:'live-c@example.test',password:'live password 123'});
  const g=(await s.request('/api/squads',{name:'Private'},a.cookie)).body;const inv=await s.request(`/api/squads/${g.id}/invite`,{},a.cookie);await s.request('/api/squads/join',{token:inv.body.token},b.cookie);
  const stream=await fetch(s.base+'/api/live',{headers:{Cookie:b.cookie},signal:abort.signal});assert.match(stream.headers.get('content-type')!,/event-stream/);reader=stream.body!.getReader();assert.match(new TextDecoder().decode((await reader.read()).value),/event: refresh/);
  const before=()=>JSON.stringify(db.prepare('SELECT * FROM realtime_versions ORDER BY user_id').all());const old=before();assert.throws(()=>db.transaction(()=>{db.prepare('UPDATE squads SET revision=revision+1 WHERE id=?').run(g.id);throw new Error('rollback');})());assert.equal(before(),old);
  const outsider=JSON.stringify(db.prepare('SELECT * FROM realtime_versions WHERE user_id=?').get(c.body.user.id));
  await s.request(`/api/squads/${g.id}/action`,{action:'message',text:'PRIVATE MESSAGE CONTENT'},a.cookie);
  const change=await Promise.race([reader.read(),new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('Live event timed out')),3000))]);const payload=new TextDecoder().decode(change.value);assert.match(payload,/event: refresh/);assert.ok(!payload.includes('PRIVATE MESSAGE'));assert.equal(JSON.stringify(db.prepare('SELECT * FROM realtime_versions WHERE user_id=?').get(c.body.user.id)),outsider);
  await s.request('/api/auth/logout',{},b.cookie);let expired='';for(let i=0;i<3&&!expired.includes('event: expired');i++){const next=await reader.read();expired+=new TextDecoder().decode(next.value);if(next.done)break;}assert.match(expired,/event: expired/);
 }finally{abort.abort();await reader?.cancel().catch(()=>{});db.close();await s.close();}
});

test('concurrent ballots finalize once, a lost message response replays after restart, overdue plans recover without a browser',async()=>{
 const s=await testServer(),db=new Database(path.join(s.directory,'test.db'));try{
  const a=await s.request('/api/auth/register',{name:'A',email:'a@example.test',password:'restart password 123'}),b=await s.request('/api/auth/register',{name:'B',email:'restart-b@example.test',password:'restart password 123'});
  let g=(await s.request('/api/squads',{name:'Restart'},a.cookie)).body;const invite=await s.request(`/api/squads/${g.id}/invite`,{},a.cookie);await s.request('/api/squads/join',{token:invite.body.token},b.cookie);g=(await s.request(`/api/squads/${g.id}`,undefined,a.cookie)).body;
  const start=Date.now()+7200000,end=start+3600000;
  g=(await s.request(`/api/squads/${g.id}/action`,{action:'publish-plan',planId:g.state.planId,title:'Reliable plan',location:{lat:41,lng:29,name:'Park'},intervals:[{start,end}],collectMinutes:5},a.cookie)).body;
  const state=g.state;state.guided.collectUntil=Date.now()-1;db.prepare('UPDATE squads SET state=?,revision=revision+1 WHERE id=?').run(JSON.stringify(state),g.id);
  await s.request(`/api/squads/${g.id}`,undefined,a.cookie);
  const ballot={action:'guided-response',planId:state.planId,ideaIds:[state.ideas[0].id],none:false,placeId:state.placeOptions[0].id,intervals:[{start,end}]};
  const results=await Promise.all([s.request(`/api/squads/${g.id}/action`,ballot,a.cookie),s.request(`/api/squads/${g.id}/action`,ballot,b.cookie)]);assert.ok(results.every(r=>r.status===200));
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM group_plans WHERE squad_id=?').get(g.id) as any).n,1);
  const locked=JSON.parse((db.prepare('SELECT state FROM squads WHERE id=?').get(g.id) as any).state).locked;
  const send=()=>fetch(`${s.base}/api/squads/${g.id}/action`,{method:'POST',headers:{Cookie:a.cookie,'Content-Type':'application/json','Idempotency-Key':'lost-response-restart-123'},body:JSON.stringify({action:'message',text:'Exactly once'})});
  const response=await send();assert.equal(response.status,200);await response.arrayBuffer();await s.restart();const replay=await send();assert.equal(replay.headers.get('idempotency-replayed'),'true');assert.equal((db.prepare("SELECT COUNT(*) AS n FROM group_messages WHERE text='Exactly once'").get() as any).n,1);await replay.arrayBuffer();
  assert.equal(JSON.parse((db.prepare('SELECT state FROM squads WHERE id=?').get(g.id) as any).state).locked.version,locked.version);
  assert.equal((await s.request('/api/operations',undefined,b.cookie)).status,403);db.prepare('UPDATE users SET email_verified=1 WHERE id=?').run(a.body.user.id);const ops=await s.request('/api/operations',undefined,a.cookie);assert.equal(ops.status,200);assert.ok(ops.body.jobs.some((j:any)=>j.name==='planning-deadlines'));assert.ok(!JSON.stringify(ops.body).includes('restart password'));
  // An already persisted collection deadline is caught up by the worker after restart,
  // before anyone fetches the group.
  const current=JSON.parse((db.prepare('SELECT state FROM squads WHERE id=?').get(g.id) as any).state);current.locked=null;current.guided.stage='collecting';current.guided.answered=[];current.guided.collectUntil=Date.now()-1000;current.guided.voteUntil=Date.now()+60000;current.phase='ideas';db.prepare('UPDATE squads SET state=? WHERE id=?').run(JSON.stringify(current),g.id);await s.restart();
  await wait(()=>JSON.parse((db.prepare('SELECT state FROM squads WHERE id=?').get(g.id) as any).state).guided.stage==='voting');
  db.prepare('UPDATE group_plans SET start=?,end=? WHERE squad_id=?').run(Date.now()+1800000,Date.now()+3600000,g.id);createDueReminders(db);createDueReminders(db);assert.equal((db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE kind='reminder' AND squad_id=?").get(g.id) as any).n,2);
 }finally{db.close();await s.close();}
});
