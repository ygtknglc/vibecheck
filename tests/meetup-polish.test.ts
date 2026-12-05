import test from 'node:test';
import assert from 'node:assert/strict';
import {testServer} from './helpers/server';

test('mute is personal and location edits reset confirmations and announce the actual changes',async()=>{
 const s=await testServer(),r=s.request;
 try{
  const a=await r('/api/auth/register',{name:'A',email:'polish-a@example.test',password:'polish password 123'});
  const b=await r('/api/auth/register',{name:'B',email:'polish-b@example.test',password:'polish password 456'});
  const c=await r('/api/auth/register',{name:'C',email:'polish-c@example.test',password:'polish password 789'});
  let group=(await r('/api/squads',{name:'Polish'},a.cookie)).body;
  const invite=await r(`/api/squads/${group.id}/invite`,{},a.cookie);await r('/api/squads/join',{token:invite.body.token},b.cookie);
  const act=(data:object,cookie=a.cookie)=>r(`/api/squads/${group.id}/action`,data,cookie);
  assert.equal((await r(`/api/squads/${group.id}/mute`,{muted:true},c.cookie)).status,404);
  await r(`/api/squads/${group.id}/mute`,{muted:true},b.cookie);
  assert.equal((await r(`/api/squads/${group.id}`,undefined,b.cookie)).body.muted,true);
  assert.equal((await r(`/api/squads/${group.id}`,undefined,a.cookie)).body.muted,false);
  await act({action:'message',text:'Muted message'});
  assert.equal((await r('/api/notifications',undefined,b.cookie)).body.items.length,0);
  await r(`/api/squads/${group.id}/mute`,{muted:false},b.cookie);
  await act({action:'message',text:'Visible message'});
  assert.equal((await r('/api/notifications',undefined,b.cookie)).body.items.length,1);
  group=(await act({action:'idea',title:'Picnic'})).body;const idea=group.state.ideas[0];
  await act({action:'phase',phase:'voting'});await act({action:'vote',ideaId:idea.id});await act({action:'vote',ideaId:idea.id},b.cookie);group=(await act({action:'phase',phase:'time'})).body;
  assert.equal((await act({action:'location',expectedRevision:group.revision,location:{lat:91,lng:2}})).status,400);
  group=(await act({action:'location',expectedRevision:group.revision,location:{lat:41,lng:29,name:'Park'}})).body;
  const start=Date.now()+86400000,end=start+3600000;
  await act({action:'availability',intervals:[{start,end}]});group=(await act({action:'availability',intervals:[{start,end}]},b.cookie)).body;
  assert.equal(group.state.locked.location.name,'Park');
  const version=group.state.locked.version;
  group=(await act({action:'rsvp',planId:group.state.planId,version,response:'going'},b.cookie)).body;
  assert.equal((await act({action:'location',expectedRevision:group.revision-1,location:{lat:40,lng:28,name:'Cafe'}})).status,409);
  group=(await act({action:'location',expectedRevision:group.revision,location:{lat:40,lng:28,name:'Cafe'}})).body;
  assert.equal(group.state.locked.location.name,'Cafe');assert.notEqual(group.state.locked.version,version);assert.deepEqual(group.state.confirmations,{});
  assert.ok(group.state.messages.at(-1).text.includes('Yer: Park → Cafe'));
  group=(await act({action:'reopen',planId:group.state.planId})).body;
  group=(await act({action:'lock',ideaId:idea.id,start:start+1800000,end})).body;
  assert.ok(group.state.messages.at(-1).text.includes('Saat:'));
 }finally{await s.close();}
});
