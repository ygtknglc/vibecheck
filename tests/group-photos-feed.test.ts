import test from 'node:test';
import assert from 'node:assert/strict';
import {testServer} from './helpers/server';

test('group photos are editable by members, private to the group and validate media ownership',async()=>{
 const s=await testServer();const r=s.request;
 try{
  const register=(name:string)=>r('/api/auth/register',{name,email:`${name}@example.test`,password:'photo password 123'});
  const a=await register('photoa'),b=await register('photob'),c=await register('photoc');
  let group=(await r('/api/squads',{name:'Photos'},a.cookie)).body;
  assert.equal(group.photoUrl,null);
  const invite=await r(`/api/squads/${group.id}/invite`,{},a.cookie);
  await r('/api/squads/join',{token:invite.body.token},b.cookie);
  group=(await r(`/api/squads/${group.id}`,undefined,b.cookie)).body;
  const image=Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0,1,2,3]);
  const response=await fetch(s.base+'/api/media',{method:'POST',headers:{Cookie:b.cookie,'Content-Type':'image/png'},body:image});
  const photo=await response.json();
  assert.equal((await r(`/api/squads/${group.id}/photo`,{mediaId:photo.id,expectedRevision:group.revision},c.cookie)).status,404);
  assert.equal((await r(`/api/squads/${group.id}/photo`,{mediaId:photo.id,expectedRevision:group.revision},a.cookie)).status,400);
  const changed=await r(`/api/squads/${group.id}/photo`,{mediaId:photo.id,expectedRevision:group.revision},b.cookie);
  assert.equal(changed.status,200);group=changed.body;assert.ok(group.photoUrl);
  assert.equal((await fetch(s.base+group.photoUrl)).status,401);
  assert.equal((await fetch(s.base+group.photoUrl,{headers:{Cookie:c.cookie}})).status,404);
  const visible=await fetch(s.base+group.photoUrl,{headers:{Cookie:a.cookie}});assert.equal(visible.status,200);assert.equal(visible.headers.get('cache-control'),'private, no-store');
  assert.equal((await fetch(s.base+photo.url,{headers:{Cookie:a.cookie}})).status,404);
  assert.equal((await r(`/api/squads/${group.id}/photo`,{mediaId:null,expectedRevision:group.revision-1},a.cookie)).status,409);
  const removed=await r(`/api/squads/${group.id}/photo`,{mediaId:null,expectedRevision:group.revision},a.cookie);assert.equal(removed.body.photoUrl,null);
  assert.equal((await fetch(s.base+group.photoUrl,{headers:{Cookie:b.cookie}})).status,404);
 }finally{await s.close();}
});

test('audience filtering preserves friendship and blocking authorization',async()=>{
 const s=await testServer();const r=s.request;
 try{
  const a=await r('/api/auth/register',{name:'Feed A',email:'fa@example.test',password:'feed password 123'});
  const b=await r('/api/auth/register',{name:'Feed B',email:'fb@example.test',password:'feed password 456'});
  const body={activity:'Public call',tag:'Test',location:'Park',timeframe:'Tomorrow',lookingFor:'2',audience:'public'};
  await r('/api/social',body,a.cookie);await r('/api/social',{...body,activity:'Friends call',audience:'friends'},a.cookie);
  assert.equal((await r('/api/social?audience=public',undefined,b.cookie)).body.length,1);
  assert.equal((await r('/api/social?audience=friends',undefined,b.cookie)).body.length,0);
  await r(`/api/friends/${a.body.user.id}`,{action:'request'},b.cookie);
  await r(`/api/friends/${b.body.user.id}`,{action:'accept'},a.cookie);
  const friends=(await r('/api/social?audience=friends',undefined,b.cookie)).body;
  assert.equal(friends.length,1);assert.equal(friends[0].adData.activity,'Friends call');
  assert.equal((await r('/api/social?audience=all',undefined,b.cookie)).body.length,2);
  await r('/api/social/block',{userId:a.body.user.id,blocked:true},b.cookie);
  assert.equal((await r('/api/social?audience=public',undefined,b.cookie)).body.length,0);
  assert.equal((await r('/api/social?audience=friends',undefined,b.cookie)).body.length,0);
 }finally{await s.close();}
});
