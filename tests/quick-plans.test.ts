import test from 'node:test';
import assert from 'node:assert/strict';
import {testServer} from './helpers/server';
test('negative votes count as answers, exclude declining members and reopen ideas if everyone declines',async()=>{
 const s=await testServer(),r=s.request;try{
 const a=await r('/api/auth/register',{name:'A',email:'none-a@example.test',password:'none password 123'}),b=await r('/api/auth/register',{name:'B',email:'none-b@example.test',password:'none password 123'});let g=(await r('/api/squads',{name:'No pressure'},a.cookie)).body;const invite=await r(`/api/squads/${g.id}/invite`,{},a.cookie);await r('/api/squads/join',{token:invite.body.token},b.cookie);const act=(data:object,cookie=a.cookie)=>r(`/api/squads/${g.id}/action`,data,cookie);
 g=(await act({action:'idea',title:'Walk'})).body;const idea=g.state.ideas[0].id;await act({action:'phase',phase:'voting'});await act({action:'vote',ideaId:idea});g=(await act({action:'vote-none'})).body;assert.equal(g.state.ideas[0].votes.length,0);assert.equal(g.state.phase,'voting');g=(await act({action:'vote',ideaId:idea})).body;assert.deepEqual(g.state.declinedIdeas,[]);g=(await act({action:'vote-none'},b.cookie)).body;assert.equal(g.state.phase,'time');assert.deepEqual(g.state.planningMemberIds,[a.body.user.id]);
 const start=Date.now()+86400000,end=start+3600000;g=(await act({action:'availability',intervals:[{start,end}]})).body;assert.equal(g.state.locked.title,'Walk');
 await act({action:'cancel',planId:g.state.planId});g=(await act({action:'idea',title:'Another'})).body;await act({action:'phase',phase:'voting'});await act({action:'vote-none'});g=(await act({action:'vote-none'},b.cookie)).body;assert.equal(g.state.phase,'ideas');assert.equal(g.state.voteOutcome,'all-declined');assert.equal(g.state.locked,null);
 }finally{await s.close();}
});
test('quick poll conversion carries consenting current members, guards stale state and never replaces a plan',async()=>{
 const s=await testServer(),r=s.request;try{
 const a=await r('/api/auth/register',{name:'A',email:'convert-a@example.test',password:'convert password 123'}),b=await r('/api/auth/register',{name:'B',email:'convert-b@example.test',password:'convert password 123'});let g=(await r('/api/squads',{name:'Convert'},a.cookie)).body;const invite=await r(`/api/squads/${g.id}/invite`,{},a.cookie);await r('/api/squads/join',{token:invite.body.token},b.cookie);const act=(data:object,cookie=a.cookie)=>r(`/api/squads/${g.id}/action`,data,cookie);
 g=(await act({action:'quick-poll',ideaId:'walk'})).body;const id=g.state.quickPolls[0].id;assert.equal((await act({action:'poll-to-plan',pollId:id,expectedRevision:g.revision})).status,400);g=(await act({action:'quick-poll-vote',pollId:id,response:'going'})).body;g=(await act({action:'quick-poll-vote',pollId:id,response:'declined'},b.cookie)).body;
 assert.equal((await act({action:'poll-to-plan',pollId:id,expectedRevision:g.revision-1})).status,409);g=(await act({action:'poll-to-plan',pollId:id,expectedRevision:g.revision})).body;assert.equal(g.state.phase,'time');assert.deepEqual(g.state.planningMemberIds,[a.body.user.id]);assert.equal(g.state.ideas[0].title,'Yeni bir sokak keşfet');assert.equal(g.state.quickPolls[0].plannedPlanId,g.state.planId);assert.equal((await act({action:'poll-to-plan',pollId:id,expectedRevision:g.revision})).status,409);assert.equal((await act({action:'quick-poll-vote',pollId:id,response:'declined'})).status,409);
 g=(await act({action:'quick-poll',ideaId:'film'})).body;const other=g.state.quickPolls[1].id;g=(await act({action:'quick-poll-vote',pollId:other,response:'going'})).body;assert.equal((await act({action:'poll-to-plan',pollId:other,expectedRevision:g.revision})).status,409);
 }finally{await s.close();}
});
