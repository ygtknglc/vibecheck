import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import {testServer} from './helpers/server';
test('discovery, friendships, private calls, messaging and shared event lifecycle',async()=>{
 const server=await testServer(),r=server.request,db=new Database(server.env.DB_PATH);
 try{
 const a=await r('/api/auth/register',{name:'Organizatör',username:'organizer',email:'organizer@example.test',password:'password-for-test-123'}),b=await r('/api/auth/register',{name:'Arkadaş',username:'friend_test',email:'friend@example.test',password:'password-for-test-123'}),c=await r('/api/auth/register',{name:'Yabancı',email:'stranger@example.test',password:'password-for-test-123'});
 assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(c.status,200);
 assert.equal((await r('/api/people?q=friend_',undefined,a.cookie)).body[0].id,b.body.user.id);
 assert.equal((await r('/api/account/profile',{name:'Changed',username:12},a.cookie)).status,400);
 assert.equal((await r('/api/account/profile',{name:'Changed',username:'friend_test'},a.cookie)).status,409);
 const ideas=await r('/api/activity-ideas?environment=Outdoor',undefined,a.cookie);assert.equal(ideas.body.length,4);
 const outing=await r('/api/outings',{ideaId:ideas.body[0].id},a.cookie);assert.equal((await r(`/api/outings/${outing.body.id}/complete`,{},b.cookie)).status,404);
 const complete=await r(`/api/outings/${outing.body.id}/complete`,{},a.cookie);assert.equal(complete.status,200);assert.equal((await r('/api/memory-requests',undefined,a.cookie)).body.length,1);assert.equal((await r('/api/memory-requests',undefined,b.cookie)).body.length,0);
 const post={activity:'Parkta kitap okuyacağım',tag:'Kitap',location:'Park',timeframe:'Yarın 17:00',lookingFor:'Herkes',audience:'friends'};
 await r('/api/social',post,a.cookie);assert.equal((await r('/api/social',undefined,b.cookie)).body.length,0);
 await r(`/api/friends/${b.body.user.id}`,{action:'request'},a.cookie);assert.equal((await r(`/api/friends/${b.body.user.id}`,{action:'accept'},a.cookie)).status,400);assert.equal((await r('/api/social',undefined,b.cookie)).body.length,0);
 await r(`/api/friends/${a.body.user.id}`,{action:'accept'},b.cookie);assert.equal((await r('/api/social',undefined,b.cookie)).body.length,1);assert.equal((await r('/api/social',undefined,c.cookie)).body.length,0);
 assert.equal((await r(`/api/messages/${a.body.user.id}`,{text:'Merhaba'},c.cookie)).status,403);
 await r('/api/social',{...post,audience:'public'},a.cookie);const publicPost=(await r('/api/social',undefined,c.cookie)).body[0];
 assert.equal((await r(`/api/messages/${a.body.user.id}`,{text:'Katılabilir miyim?',postId:publicPost.id},c.cookie)).status,200);assert.equal((await r(`/api/messages/${c.body.user.id}`,{text:'Evet'},a.cookie)).status,409);await r(`/api/messages/${c.body.user.id}/manage`,{action:'accept'},a.cookie);assert.equal((await r(`/api/messages/${c.body.user.id}`,{text:'Evet'},a.cookie)).status,200);assert.equal((await r(`/api/messages/${a.body.user.id}`,undefined,b.cookie)).body.messages.length,0);
 const event={title:'Seramik atölyesi',description:'Birlikte çömlek yapalım',startAt:Date.now()+86400000,location:'Atölye',price:'500 TL',category:'Workshop',point:{lat:41,lng:29}};
 const created=await r('/api/community-events',event,a.cookie);assert.equal(created.status,201);const id=created.body.id;
 assert.equal((await r('/api/community-events',undefined,b.cookie)).body[0].title,event.title);
 assert.equal((await r(`/api/community-events/${id}/manage`,{...event,action:'edit',expectedRevision:0},b.cookie)).status,404);
 assert.equal((await r(`/api/community-events/${id}/attendance`,{action:'completed'},b.cookie)).status,409);
 assert.equal((await r(`/api/community-events/${id}/attendance`,{action:'going'},b.cookie)).status,200);
 assert.equal((await r(`/api/community-events/${id}/announce`,{},b.cookie)).status,200);
 assert.ok((await r('/api/social',undefined,a.cookie)).body.some((p:any)=>p.adData?.eventId===id));assert.ok(!(await r('/api/social',undefined,c.cookie)).body.some((p:any)=>p.adData?.eventId===id));
 const group=await r('/api/squads',{name:'Atölye grubu'},b.cookie);
 assert.equal((await r(`/api/community-events/${id}/send`,{groupId:group.body.id},c.cookie)).status,404);
 const sent=await r(`/api/community-events/${id}/send`,{groupId:group.body.id},b.cookie);assert.equal(sent.status,200);assert.match((await r(`/api/squads/${group.body.id}/messages`,undefined,b.cookie)).body.messages[0].text,/Seramik/);
 db.prepare('UPDATE community_events SET start_at=? WHERE id=?').run(Date.now()-60000,id);
 const attended=await r(`/api/community-events/${id}/attendance`,{action:'completed'},b.cookie);assert.equal(attended.status,200);assert.ok((await r('/api/memory-requests',undefined,b.cookie)).body.some((m:any)=>m.id===attended.body.memoryId));
 assert.equal((await r(`/api/community-events/${id}/manage`,{action:'cancel',expectedRevision:0},a.cookie)).status,200);assert.equal((await r('/api/community-events',undefined,b.cookie)).body.length,0);
 }finally{db.close();await server.close();}
});
