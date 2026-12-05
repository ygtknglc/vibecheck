import test from 'node:test';
import assert from 'node:assert/strict';
import {testServer} from './helpers/server';
import {notificationDestination} from '../src/lib/groupDestination';
test('profile appearance validates owned photos, revisions and blocking without exposing originals',async()=>{
 const s=await testServer(),r=s.request;try{
 const a=await r('/api/auth/register',{name:'Profile A',email:'appearance-a@example.test',password:'appearance test password'}),b=await r('/api/auth/register',{name:'Profile B',email:'appearance-b@example.test',password:'appearance test password'});
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8Z0AAAAASUVORK5CYII=','base64');const uploaded=await fetch(s.base+'/api/media',{method:'POST',headers:{'Content-Type':'image/png',Cookie:a.cookie},body:bytes});const photo=await uploaded.json();
 assert.equal((await r('/api/account/appearance',{bio:'x'.repeat(201),expectedRevision:0},a.cookie)).status,400);
 assert.equal((await r('/api/account/appearance',{bio:'Hi',expectedRevision:0,mediaId:photo.id},b.cookie)).status,400);
 const result=await r('/api/account/appearance',{bio:'Parkta yürümeyi severim.',expectedRevision:0,mediaId:photo.id},a.cookie);assert.equal(result.status,200);assert.equal(result.body.revision,1);
 assert.equal((await r('/api/account/appearance',{bio:'Stale',expectedRevision:0},a.cookie)).status,409);
 const profile=await r(`/api/people/${a.body.user.id}`,undefined,b.cookie);assert.equal(profile.body.bio,'Parkta yürümeyi severim.');assert.ok(!('email'in profile.body));assert.equal((await fetch(s.base+profile.body.photoUrl,{headers:{Cookie:b.cookie}})).status,200);assert.equal((await fetch(s.base+`/api/media/${photo.id}`,{headers:{Cookie:b.cookie}})).status,404);
 await r('/api/social/block',{userId:a.body.user.id,blocked:true},b.cookie);assert.equal((await fetch(s.base+profile.body.photoUrl,{headers:{Cookie:b.cookie}})).status,404);
 await r('/api/account/appearance',{bio:'Kept',expectedRevision:1,mediaId:null},a.cookie);assert.equal((await fetch(s.base+profile.body.photoUrl,{headers:{Cookie:a.cookie}})).status,404);
 }finally{await s.close();}
});
test('notification destinations distinguish quick polls, plan ideas and ordinary messages',()=>{
 assert.deepEqual(notificationDestination({kind:'idea',source:'quick-poll:abc'}),{kind:'poll',id:'abc'});
 assert.deepEqual(notificationDestination({kind:'idea',source:'idea:def'}),{kind:'idea',id:'def'});
 assert.deepEqual(notificationDestination({kind:'plan',source:'plan:xyz:2'}),{kind:'plan',id:'xyz'});
 assert.deepEqual(notificationDestination({kind:'plan',source:'rsvp:version-a:4:going'}),{kind:'plan',version:'version-a'});
 assert.deepEqual(notificationDestination({kind:'message',source:'message:m'}),{kind:'message',id:'m'});
});
