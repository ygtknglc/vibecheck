import test from 'node:test';
import assert from 'node:assert/strict';
import {testServer} from './helpers/server';
test('guided suggestions, independent group polls, automatic voting and private place shortcuts',async()=>{
 const s=await testServer(),r=s.request;
 try{
 const a=await r('/api/auth/register',{name:'A',email:'guided-a@example.test',password:'guided password 123'}),b=await r('/api/auth/register',{name:'B',email:'guided-b@example.test',password:'guided password 456'}),c=await r('/api/auth/register',{name:'C',email:'guided-c@example.test',password:'guided password 789'});
 const ideas=await r('/api/activity-ideas?company=solo&people=1&environment=Indoor&limit=many',undefined,a.cookie);assert.equal(ideas.status,200);assert.ok(ideas.body.length>4);assert.ok(ideas.body.every((i:any)=>i.minPeople<=1&&['Indoor','Any'].includes(i.environment)));
 assert.equal((await r('/api/activity-ideas?company=solo&people=2',undefined,a.cookie)).status,400);
 let g=(await r('/api/squads',{name:'Guided'},a.cookie)).body;const act=(data:object,cookie=a.cookie)=>r(`/api/squads/${g.id}/action`,data,cookie);
 const invite=await r(`/api/squads/${g.id}/invite`,{},a.cookie);await r('/api/squads/join',{token:invite.body.token},b.cookie);
 g=(await act({action:'idea',title:'Walk'})).body;const id=g.state.ideas[0].id;await act({action:'phase',phase:'voting'});await act({action:'vote',ideaId:id});g=(await act({action:'vote',ideaId:id},b.cookie)).body;assert.equal(g.state.phase,'time');
 assert.equal((await act({action:'quick-poll',ideaId:'walk'},c.cookie)).status,404);
 g=(await act({action:'quick-poll',ideaId:'walk'})).body;assert.equal(g.state.phase,'time');assert.equal(g.state.ideas.length,1);const poll=g.state.quickPolls[0];
 assert.equal((await act({action:'quick-poll-vote',pollId:poll.id,response:'oops'},b.cookie)).status,400);
 g=(await act({action:'quick-poll-vote',pollId:poll.id,response:'going'},b.cookie)).body;assert.equal(g.state.quickPolls[0].responses[String(b.body.user.id)],'going');
 const point={lat:41,lng:29,name:'Park'};g=(await act({action:'location',expectedRevision:g.revision,location:point})).body;
 assert.equal((await r('/api/place-shortcuts',undefined,a.cookie)).body.recent[0].name,'Park');assert.deepEqual((await r('/api/place-shortcuts',undefined,b.cookie)).body.recent,[]);
 assert.equal((await r('/api/place-shortcuts/favorite',{point:{lat:Infinity,lng:29},favorite:true},a.cookie)).status,400);
 await r('/api/place-shortcuts/favorite',{point,favorite:true},a.cookie);await r('/api/place-shortcuts/favorite',{point,favorite:true},a.cookie);assert.equal((await r('/api/place-shortcuts',undefined,a.cookie)).body.favorites.length,1);
 await r('/api/place-shortcuts/favorite',{point,favorite:false},a.cookie);assert.equal((await r('/api/place-shortcuts',undefined,a.cookie)).body.favorites.length,0);
 }finally{await s.close();}
});
