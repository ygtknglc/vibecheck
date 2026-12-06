import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile, utimes, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { validateRuntime } from '../server/runtimeConfig';
import { pruneBackups } from '../server/maintenance';
import { testServer } from './helpers/server';

test('public deployment fails closed for missing settings and accepts only explicit proxy ranges',()=>{
  assert.throws(()=>validateRuntime({PUBLIC_DEPLOYMENT:'true',NODE_ENV:'production'}),/HTTPS/);
  assert.throws(()=>validateRuntime({TRUST_PROXY_CIDRS:'true'}),/explicit IPs/);
  assert.throws(()=>validateRuntime({TRUST_PROXY_CIDRS:'0.0.0.0\/0'}),/nonzero prefix/);
  assert.throws(()=>validateRuntime({APP_URL:'https://example.test/path'}),/plain HTTP/);
  const valid={NODE_ENV:'production',PUBLIC_DEPLOYMENT:'true',APP_URL:'https://app.example.test',DB_PATH:'/data/test.db',MEDIA_DIR:'/data/uploads',BACKUP_DIR:'/data/backups',MAIL_API_KEY:'test',MAIL_FROM:'test@example.test',RESTIC_REPOSITORY:'s3:https://backup.example.test/bucket',RESTIC_PASSWORD:'test-only',ADMIN_EMAILS:'admin@example.test',TRUST_PROXY_CIDRS:'172.30.40.2/32'};
  assert.equal(validateRuntime(valid).publicDeployment,true);
  assert.throws(()=>validateRuntime({...valid,MAIL_TRANSPORT:'outbox'}),/real mail/);
  assert.throws(()=>validateRuntime({...valid,RESTIC_PASSWORD:''}),/remote backup/);
});

test('backup retention preserves recent snapshots, thirty last recovery points and unrelated files',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'vibe-retention-'));
  try {
    for(let n=1;n<=35;n++){const day=String(n).padStart(2,'0');const dir=path.join(root,`vibecheck-2025-01-${day}T00-00-00-000Z`);await mkdir(dir);await utimes(dir,new Date('2025-01-01'),new Date('2025-01-01'));}
    await mkdir(path.join(root,'unrelated'));await writeFile(path.join(root,'keep.txt'),'keep');
    await pruneBackups(root,1);
    const names=await readdir(root);assert.equal(names.filter(n=>n.startsWith('vibecheck')).length,30);assert.ok(names.includes('unrelated'));assert.ok(names.includes('keep.txt'));
  } finally {await rm(root,{recursive:true,force:true});}
});

test('data export is private and deletion revokes sessions, removes private content and preserves other accounts', {timeout:30000},async()=>{
  const server=await testServer();const r=server.request;
  const db=new Database(path.join(server.directory,'test.db'));
  try {
    const a=await r('/api/auth/register',{name:'Privacy A',email:'privacy-a@example.test',password:'privacy password 123'});
    const b=await r('/api/auth/register',{name:'Privacy B',email:'privacy-b@example.test',password:'privacy password 456'});
    const aId=a.body.user.id,bId=b.body.user.id;
    const secondSession=await r('/api/auth/login',{email:'privacy-a@example.test',password:'privacy password 123'});
    const group=(await r('/api/squads',{name:'Shared group'},a.cookie)).body;
    const invite=await r(`/api/squads/${group.id}/invite`,{},a.cookie);
    await r('/api/squads/join',{token:invite.body.token},b.cookie);
    await r(`/api/squads/${group.id}/action`,{action:'message',text:'Private authored text'},a.cookie);
    await r(`/api/squads/${group.id}/action`,{action:'message',text:'Other member text'},b.cookie);
    await r('/api/state/preferences',{value:{city:'SecretCity'},revision:0},a.cookie,'PUT');
    await r('/api/state/preferences',{value:{city:'OtherCity'},revision:0},b.cookie,'PUT');
    const image=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,1,2,3]);
    const uploaded=await fetch(server.base+'/api/media',{method:'POST',headers:{Cookie:a.cookie,'Content-Type':'image/png'},body:image});
    const photo=await uploaded.json();assert.equal(uploaded.status,201);
    assert.equal((await r('/api/account/export',{password:'wrong password'},a.cookie)).status,401);
    assert.equal((await r('/api/account/export',{password:'privacy password 123'})).status,401);
    const exported=await r('/api/account/export',{password:'privacy password 123'},a.cookie);
    assert.equal(exported.status,200);assert.equal(exported.body.profile.id,aId);
    assert.ok(JSON.stringify(exported.body).includes('SecretCity'));assert.ok(!JSON.stringify(exported.body).includes('OtherCity'));
    for(const secret of ['password_hash','token_hash',a.cookie,secondSession.cookie])assert.ok(!JSON.stringify(exported.body).includes(secret));
    assert.equal(exported.body.photos[0].url,photo.url);
    assert.equal((await r('/api/account/delete',{password:'privacy password 123',confirmation:'wrong'},a.cookie)).status,400);
    assert.equal((await r('/api/account/delete',{password:'wrong password',confirmation:'HESABIMI SİL'},a.cookie)).status,401);
    const deleted=await r('/api/account/delete',{password:'privacy password 123',confirmation:'HESABIMI SİL'},a.cookie);
    assert.equal(deleted.status,200);
    assert.equal((await r('/api/auth/me',undefined,secondSession.cookie)).body.user,null);
    assert.equal((await r('/api/auth/login',{email:'privacy-a@example.test',password:'privacy password 123'})).status,401);
    assert.equal((await r('/api/state/preferences',undefined,b.cookie)).body.value.city,'OtherCity');
    const shared=(await r(`/api/squads/${group.id}`,undefined,b.cookie)).body;
    assert.equal(shared.ownerId,bId);assert.equal(shared.members.length,1);
    assert.ok(shared.state.messages.some((m:any)=>m.text==='Other member text'));
    assert.ok(!JSON.stringify(shared).includes('Private authored text'));
    assert.equal((await r(`/api/people/${aId}`,undefined,b.cookie)).status,404);
    assert.equal((await fetch(server.base+photo.url,{headers:{Cookie:b.cookie}})).status,404);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM user_documents WHERE user_id=?').get(aId) as any).n,0);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id=?').get(aId) as any).n,0);
    assert.deepEqual(db.pragma('foreign_key_check'),[]);
    assert.equal((await fetch(server.base+'/ready')).status,200);
  } finally {db.close();await server.close();}
});

test('operational cleanup expires response bodies without permitting duplicate mutations', {timeout:30000},async()=>{
  const {cleanOperationalData}=await import('../server/housekeeping');
  const server=await testServer();const db=new Database(path.join(server.directory,'test.db'));
  try {
    const a=await server.request('/api/auth/register',{name:'Retention',email:'retention@example.test',password:'retention password 123'});
    const request=()=>fetch(server.base+'/api/saved',{method:'POST',headers:{Cookie:a.cookie,'Content-Type':'application/json','Idempotency-Key':'retention-receipt-000001'},body:JSON.stringify({name:'Private place',type:'location',category:'Test'})});
    assert.equal((await request()).status,200);
    db.prepare('UPDATE mutation_receipts SET created_at=?').run(Date.now()-91*86400000);
    db.prepare('INSERT INTO error_events(user_id,message,created_at) VALUES (?,?,?)').run(a.body.user.id,'Old error',Date.now()-31*86400000);
    cleanOperationalData(db);
    assert.equal((await request()).status,410);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM saved_items').get() as any).n,1);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM error_events').get() as any).n,0);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get() as any).n,5);
  } finally {db.close();await server.close();}
});

test('isolated restore reapplies a newer deletion ledger and cannot resurrect credentials', {timeout:30000},async()=>{
  const {createBackup}=await import('../server/maintenance');
  const {deletionLedger,restoreBackup}=await import('../server/restore');
  const server=await testServer();const db=new Database(path.join(server.directory,'test.db'));
  const previous={MEDIA_DIR:process.env.MEDIA_DIR,BACKUP_DIR:process.env.BACKUP_DIR,BACKUP_MIRROR_DIR:process.env.BACKUP_MIRROR_DIR};
  Object.assign(process.env,{MEDIA_DIR:path.join(server.directory,'uploads'),BACKUP_DIR:path.join(server.directory,'snapshots'),BACKUP_MIRROR_DIR:''});
  try {
    const account=await server.request('/api/auth/register',{name:'Restore Test',email:'restore@example.test',password:'restore password 123'});
    await server.request('/api/state/preferences',{value:{city:'Must disappear'},revision:0},account.cookie,'PUT');
    const backup=await createBackup(db);
    const late=await server.request('/api/auth/register',{name:'Later account',email:'later@example.test',password:'later password 123'});
    assert.equal((await server.request('/api/account/delete',{password:'later password 123',confirmation:'HESABIMI SİL'},late.cookie)).status,200);
    assert.equal((await server.request('/api/account/delete',{password:'restore password 123',confirmation:'HESABIMI SİL'},account.cookie)).status,200);
    const ledger=path.join(server.directory,'deletions.json');await writeFile(ledger,JSON.stringify(deletionLedger(db)));
    const {recoveryDrill}=await import('../server/recoveryDrill');await recoveryDrill(db,backup);
    const target=path.join(server.directory,'restored');await restoreBackup(backup,target,ledger);
    const restored=new Database(path.join(target,'database.db'),{readonly:true});
    try {
      const user:any=restored.prepare('SELECT * FROM users WHERE id=?').get(account.body.user.id);
      assert.ok(user.deleted_at);assert.notEqual(user.email,'restore@example.test');
      assert.ok((restored.prepare('SELECT deleted_at FROM users WHERE id=?').get(late.body.user.id) as any).deleted_at);
      assert.equal((restored.prepare('SELECT COUNT(*) AS n FROM user_documents').get() as any).n,0);
      assert.equal((restored.prepare('SELECT COUNT(*) AS n FROM sessions').get() as any).n,0);
      assert.deepEqual(restored.pragma('foreign_key_check'),[]);
    }finally{restored.close();}
    await assert.rejects(()=>restoreBackup(backup,target,ledger),/EEXIST/);
    const wrong=path.join(server.directory,'wrong.json');await writeFile(wrong,JSON.stringify({...deletionLedger(db),instanceId:'another-app'}));
    await assert.rejects(()=>restoreBackup(backup,path.join(server.directory,'wrong-target'),wrong),/another database/);
  }finally{
    for(const key of Object.keys(previous))if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];
    db.close();await server.close();
  }
});
