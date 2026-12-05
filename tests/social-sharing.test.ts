import test from 'node:test';
import assert from 'node:assert/strict';
import {testServer} from './helpers/server';
test('forwarding checks recipient consent and original audience for every group member',async()=>{
 const s=await testServer(),r=s.request;try{
 const users=await Promise.all(['A','B','C','D'].map(name=>r('/api/auth/register',{name,email:`share-${name}@example.test`,password:'social share password'})));const [a,b,c,d]=users;
 const friend=async(x:any,y:any)=>{await r(`/api/friends/${y.body.user.id}`,{action:'request'},x.cookie);await r(`/api/friends/${x.body.user.id}`,{action:'accept'},y.cookie);};await friend(a,b);await friend(b,c);
 const point={lat:41,lng:29,name:'Park'};const body={activity:'Private coffee',tag:'Coffee',location:'Park',timeframe:'Tomorrow',lookingFor:'2',audience:'friends',point};const post=(await r('/api/social',body,a.cookie)).body[0];
 let g=(await r('/api/squads',{name:'Forwarding'},b.cookie)).body;const inv=await r(`/api/squads/${g.id}/invite`,{},b.cookie);await r('/api/squads/join',{token:inv.body.token},c.cookie);
 const targets=(await r(`/api/social/${post.id}/share-targets`,undefined,b.cookie)).body;assert.equal(targets.people.find((p:any)=>p.id===c.body.user.id).allowed,false);assert.equal(targets.groups[0].allowed,false);
 assert.equal((await r(`/api/social/${post.id}/share`,{userId:c.body.user.id},b.cookie)).status,403);assert.equal((await r(`/api/social/${post.id}/share`,{groupId:g.id},b.cookie)).status,403);assert.equal((await r(`/api/social/${post.id}/share`,{userId:c.body.user.id,groupId:g.id},b.cookie)).status,400);
 await friend(a,c);assert.equal((await r(`/api/social/${post.id}/share`,{userId:d.body.user.id},b.cookie)).status,403);
 const shared=await r(`/api/social/${post.id}/share`,{userId:c.body.user.id},b.cookie);assert.equal(shared.status,200);const messages=await r(`/api/messages/${b.body.user.id}`,undefined,c.cookie);assert.ok(messages.body.messages.some((m:any)=>m.text.includes('Private coffee')));assert.equal(messages.body.status,'accepted');
 assert.equal((await r(`/api/social/${post.id}/share`,{groupId:g.id},b.cookie)).status,200);g=(await r(`/api/squads/${g.id}`,undefined,c.cookie)).body;assert.ok(g.state.messages.at(-1).text.includes('https://www.google.com/maps/'));assert.equal((await r(`/api/social/${post.id}/share`,{groupId:g.id},d.cookie)).status,404);
 await r('/api/social/block',{userId:a.body.user.id,blocked:true},c.cookie);assert.equal((await r(`/api/social/${post.id}/share`,{userId:c.body.user.id},b.cookie)).status,403);assert.equal((await r(`/api/social/${post.id}/share`,{groupId:g.id},b.cookie)).status,403);
 assert.equal((await r(`/api/social/${post.id}/comments`,{text:'No new comments'},b.cookie)).status,410);
 await r(`/api/social/${post.id}/manage`,{action:'delete',expectedRevision:post.revision},a.cookie);assert.equal((await r(`/api/social/${post.id}/share`,{userId:b.body.user.id},a.cookie)).status,404);
 }finally{await s.close();}
});
