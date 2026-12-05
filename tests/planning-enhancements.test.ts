import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import path from 'node:path';
import { availabilityAlternatives, rotatingWinner } from '../src/lib/planning';
import { testServer } from './helpers/server';

test('alternatives distinguish conflicts from missing responses and rank overlapping times', () => {
  const members=[{id:1,name:'A'},{id:2,name:'B'},{id:3,name:'C'}];
  const slots=availabilityAlternatives(members,{'1':[{start:100,end:300}],'2':[{start:200,end:400}]},50);
  assert.deepEqual(slots[0],{start:200,end:300,available:[1,2],unavailable:[],unknown:[3]});
  assert.deepEqual(slots.find(s=>s.start===100)?.unavailable,[2]);
  assert.deepEqual(availabilityAlternatives(members,{'1':[{start:1,end:10}]},50),[]);
});

test('tied ideas rotate between authors without overriding the vote winner', () => {
  const ideas=[{authorId:1,votes:[1]},{authorId:2,votes:[2]}];
  assert.equal(rotatingWinner(ideas)?.authorId,1);
  assert.equal(rotatingWinner(ideas,{'1':1})?.authorId,2);
  assert.equal(rotatingWinner([{authorId:1,votes:[1,2]},ideas[1]],{'1':20})?.authorId,1);
});

test('deadline, late participation, versioned confirmations and persistent fair rotation', {timeout:30000}, async () => {
  const server=await testServer();const r=server.request;
  const db=new Database(path.join(server.directory,'test.db'));db.pragma('busy_timeout=5000');
  try {
    const register=async(name:string)=>(await r('/api/auth/register',{name,email:`${name}@example.test`,password:'correct password 123'}));
    const a=await register('a'), b=await register('b');
    const id=(await r('/api/squads',{name:'Enhanced planning'},a.cookie)).body.id;
    const invite=await r(`/api/squads/${id}/invite`,{},a.cookie);
    await r('/api/squads/join',{token:invite.body.token},b.cookie);
    const act=(body:object,cookie=a.cookie)=>r(`/api/squads/${id}/action`,body,cookie);
    const get=()=>r(`/api/squads/${id}`,undefined,a.cookie);
    const expire=()=>{const row:any=db.prepare('SELECT state FROM squads WHERE id=?').get(id);const state=JSON.parse(row.state);state.votingDeadline=Date.now()-1;db.prepare('UPDATE squads SET state=? WHERE id=?').run(JSON.stringify(state),id);};
    const first=(await act({action:'idea',title:'A idea'})).body.state.ideas[0];
    const second=(await act({action:'idea',title:'B idea'},b.cookie)).body.state.ideas[1];
    const voting=await act({action:'phase',phase:'voting'});
    assert.ok(voting.body.state.votingDeadline>Date.now());
    assert.equal((await act({action:'deadline',deadline:Date.now()+3600000},b.cookie)).status,403);
    assert.equal((await act({action:'deadline',deadline:Date.now()-1})).status,400);
    assert.equal((await act({action:'deadline',deadline:Date.now()+3600000})).status,200);
    await act({action:'vote',ideaId:first.id});
    expire();
    // Expiry is processed without a browser being open.
    for(let i=0;i<30;i++){const row:any=db.prepare('SELECT state FROM squads WHERE id=?').get(id);if(JSON.parse(row.state).phase==='time')break;await new Promise(resolve=>setTimeout(resolve,100));}
    const elapsed=(await get()).body;
    assert.equal(elapsed.state.phase,'time');
    assert.deepEqual(elapsed.state.planningMemberIds,[a.body.user.id]);
    assert.equal((await act({action:'vote',ideaId:second.id},b.cookie)).status,409);
    assert.equal((await act({action:'availability',intervals:[]},b.cookie)).status,409);
    assert.equal((await act({action:'join-planning'},b.cookie)).status,200);
    const start=Date.now()+86400000,end=start+3600000;
    assert.equal((await act({action:'availability',intervals:[{start,end}]})).body.state.locked,null);
    const locked=(await act({action:'availability',intervals:[{start,end}]},b.cookie)).body;
    assert.ok(locked.state.locked.version);
    const planId=locked.state.planId,version=locked.state.locked.version;
    assert.equal((await act({action:'rsvp',planId,version,response:'invalid'},b.cookie)).status,400);
    assert.equal((await act({action:'rsvp',planId,version,response:'going'},b.cookie)).status,200);
    assert.equal((await get()).body.state.confirmations[b.body.user.id],'going');
    await act({action:'reopen',planId},b.cookie);
    assert.equal((await act({action:'rsvp',planId,version,response:'going'},b.cookie)).status,409);
    const changed=(await act({action:'lock',ideaId:first.id,start:start+1000,end},b.cookie)).body;
    assert.notEqual(changed.state.locked.version,version);
    assert.deepEqual(changed.state.confirmations,{});
    assert.equal(changed.state.authorWins[a.body.user.id],1); // Reopening does not consume another turn.
    assert.equal((await act({action:'rsvp',planId,version,response:'declined'},b.cookie)).status,409);
    await act({action:'rsvp',planId,version:changed.state.locked.version,response:'declined'},b.cookie);
    assert.equal((await get()).body.state.confirmations[b.body.user.id],'declined');
    await act({action:'complete',planId});
    const nextA=(await act({action:'idea',title:'A next'})).body.state.ideas[0];
    const nextB=(await act({action:'idea',title:'B next'},b.cookie)).body.state.ideas[1];
    await act({action:'phase',phase:'voting'});
    await act({action:'vote',ideaId:nextA.id});await act({action:'vote',ideaId:nextB.id},b.cookie);
    await act({action:'phase',phase:'time'});
    await act({action:'availability',intervals:[{start,end}]});
    const rotated=(await act({action:'availability',intervals:[{start,end}]},b.cookie)).body;
    assert.equal(rotated.state.locked.title,'B next');
    assert.equal(rotated.state.authorWins[b.body.user.id],1);
    await act({action:'cancel',planId:rotated.state.planId});
    await act({action:'idea',title:'No responses'});await act({action:'phase',phase:'voting'});
    expire();
    const noVotes=(await get()).body;
    assert.equal(noVotes.state.phase,'ideas');assert.equal(noVotes.state.locked,null);
    assert.equal(noVotes.state.planningMemberIds,undefined);
  } finally {db.close();await server.close();}
});
