import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import { testServer,root } from './helpers/server';

test('group management, history, account recovery, social safety and media', {timeout:60000},async t=>{
  const server=await testServer();const request=server.request;const db=new Database(server.env.DB_PATH);
  try{
    const a=await request('/api/auth/register',{name:'A',email:'a@example.test',password:'password-for-a-123'});
    const b=await request('/api/auth/register',{name:'B',email:'b@example.test',password:'password-for-b-123'});
    const c=await request('/api/auth/register',{name:'C',email:'c@example.test',password:'password-for-c-123'});
    assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(c.status,200);
    const aId=a.body.user.id,bId=b.body.user.id,cId=c.body.user.id;
    const group=await request('/api/squads',{name:'Lifecycle group'},a.cookie);const id=group.body.id;
    const getGroup=async(cookie=a.cookie)=>(await request(`/api/squads/${id}`,undefined,cookie)).body;
    const manage=async(body:object,cookie=a.cookie)=>request(`/api/squads/${id}/manage`,{...body,expectedRevision:(await getGroup(cookie)).revision},cookie);
    const action=async(body:object,cookie=a.cookie)=>request(`/api/squads/${id}/action`,{...body,planId:(await getGroup(cookie)).state.planId},cookie);
    const invite=await request(`/api/squads/${id}/invite`,{rotate:true,days:1},a.cookie);
    await request('/api/squads/join',{token:invite.body.token},b.cookie);await request('/api/squads/join',{token:invite.body.token},c.cookie);
    await t.test('management requires ownership and rejects stale revisions',async()=>{
      assert.equal((await manage({action:'edit',name:'Changed',description:'Updated'})).status,200);
      assert.equal((await manage({action:'edit',name:'Bad',description:''},b.cookie)).status,403);
      assert.equal((await request(`/api/squads/${id}/manage`,{action:'edit',name:'Stale',description:'',expectedRevision:0},a.cookie)).status,409);
      assert.equal((await manage({action:'transfer',memberId:bId})).status,200);
      assert.equal((await manage({action:'remove',memberId:cId})).status,403);
      assert.equal((await manage({action:'remove',memberId:cId},b.cookie)).status,200);
      assert.equal((await request(`/api/squads/${id}`,undefined,c.cookie)).status,404);
      assert.equal((await request('/api/squads/join',{token:invite.body.token},c.cookie)).status,404);
      assert.equal((await manage({action:'leave'},b.cookie)).status,409);
    });
    await t.test('inbox isolation and read state',async()=>{
      await action({action:'message',text:'A real notification'},a.cookie);
      const box=await request('/api/notifications',undefined,b.cookie);assert.ok(box.body.unread>0);
      await request('/api/notifications/read',{id:box.body.items[0].id},a.cookie);
      assert.equal((await request('/api/notifications',undefined,b.cookie)).body.unread,box.body.unread);
      await request('/api/notifications/read',{all:true},b.cookie);assert.equal((await request('/api/notifications',undefined,b.cookie)).body.unread,0);
    });
    await t.test('read receipts are private, monotonic and cannot acknowledge unseen messages',async()=>{
      const first=await action({action:'message',text:'Receipt one'},b.cookie);const one=first.body.state.messages.at(-1).id;
      const unread=(await getGroup(a.cookie)).unread;assert.ok(unread>0);
      assert.equal((await request(`/api/squads/${id}/read`,{messageId:one},c.cookie)).status,404);
      assert.equal((await request(`/api/squads/${id}/read`,{messageId:'not-real'},a.cookie)).status,400);
      await request(`/api/squads/${id}/read`,{messageId:one},a.cookie);assert.equal((await getGroup(a.cookie)).unread,0);
      const second=await action({action:'message',text:'Receipt two'},b.cookie);const two=second.body.state.messages.at(-1).id;
      await request(`/api/squads/${id}/read`,{messageId:one},a.cookie);assert.equal((await getGroup(a.cookie)).unread,1);
      await request(`/api/squads/${id}/read`,{messageId:two},a.cookie);await request(`/api/squads/${id}/read`,{messageId:one},a.cookie);assert.equal((await getGroup(a.cookie)).unread,0);
      assert.equal((await getGroup(a.cookie)).lastMessage.text,'Receipt two');
    });
    await t.test('ownership transfer, leaving and historical plan preservation',async()=>{
      await manage({action:'transfer',memberId:aId},b.cookie);assert.equal((await manage({action:'leave'},b.cookie)).status,200);
      assert.equal((await request(`/api/squads/${id}`,undefined,b.cookie)).status,404);
      const createPlan=async(title:string)=>{
        assert.equal((await action({action:'idea',title:'Invalid map',location:{lat:91,lng:0}})).status,400);
        const added=await action({action:'idea',title,location:{lat:41.01,lng:29.02}});assert.deepEqual(added.body.state.ideas.at(-1).location,{lat:41.01,lng:29.02});const ideaId=added.body.state.ideas[0].id;const start=Date.now()+86400000,end=start+3600000;
        await action({action:'phase',phase:'voting'});await action({action:'vote',ideaId});await action({action:'phase',phase:'time'});
        const locked=await action({action:'availability',intervals:[{start,end}]});assert.equal(locked.status,200);assert.deepEqual(locked.body.state.locked.location,{lat:41.01,lng:29.02});return locked.body.state.locked.id;
      };
      const cancelled=await createPlan('Cancelled plan');assert.equal((await action({action:'cancel'})).status,200);
      const completed=await createPlan('Completed plan');assert.notEqual(completed,cancelled);assert.equal((await action({action:'complete'})).status,200);
      const history=await getGroup();assert.equal(history.plans.length,2);assert.equal(history.plans.find((p:any)=>p.id===cancelled).status,'cancelled');assert.equal(history.plans.find((p:any)=>p.id===completed).status,'completed');
      assert.equal((await request(`/api/squads/${id}/plans/${completed}/memory`,{},a.cookie)).status,200);
      assert.equal((await request(`/api/squads/${id}/plans/${completed}/memory`,{},a.cookie)).status,200);
      const memories=await request('/api/state/memories',undefined,a.cookie);assert.equal(memories.body.value.length,1);assert.equal(memories.body.value[0].title,'Completed plan');
    });
    await t.test('legacy plan upgrade preserves votes and selects the corresponding stage',async()=>{
      const created=await request('/api/squads',{name:'Legacy upgrade'},a.cookie);const legacyId=created.body.id;
      const state={...created.body.state,ideas:[{id:'legacy-idea',title:'Existing idea',authorId:aId,votes:[aId]}]};delete state.phase;
      db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),legacyId);
      const loaded=await request(`/api/squads/${legacyId}`,undefined,a.cookie);assert.equal(loaded.body.state.phase,'voting');assert.deepEqual(loaded.body.state.ideas[0].votes,[aId]);
    });
    await t.test('expiring invite cannot admit a new member',async()=>{
      const fresh=await request(`/api/squads/${id}/invite`,{rotate:true,days:1},a.cookie);
      db.prepare('UPDATE squads SET invite_expires = ? WHERE id = ?').run(Date.now()-1,id);
      assert.equal((await request('/api/squads/join',{token:fresh.body.token},c.cookie)).status,404);
    });
    let postId:string;
    await t.test('social ownership, expiry, closed comments, blocking and reversible removal',async()=>{
      const published=await request('/api/social',{activity:'Coffee',tag:'Social',location:'Central',timeframe:'Tomorrow',lookingFor:'2 people'},a.cookie);postId=published.body[0].id;
      assert.equal((await request(`/api/social/${postId}/manage`,{action:'delete',expectedRevision:0},b.cookie)).status,404);
      assert.equal((await request(`/api/social/${postId}/comments`,{text:'I will join'},b.cookie)).status,410);
      db.prepare('INSERT INTO social_comments(id,post_id,user_id,text,created_at) VALUES (?,?,?,?,?)').run('legacy-comment',postId,bId,'A previous comment',Date.now());
      const comments=await request(`/api/social/${postId}/comments`,undefined,a.cookie);assert.equal(comments.body.length,1);
      assert.equal((await request(`/api/social/${postId}/comments/${comments.body[0].id}/delete`,{},c.cookie)).status,404);
      await request('/api/social/block',{userId:aId,blocked:true},b.cookie);assert.equal((await request('/api/social',undefined,b.cookie)).body.length,0);
      assert.equal((await request(`/api/social/${postId}/reaction`,{type:'like'},b.cookie)).status,404);
      await request('/api/social/block',{userId:aId,blocked:false},b.cookie);
      await request(`/api/social/${postId}/manage`,{action:'delete',expectedRevision:0},a.cookie);assert.equal((await request('/api/social',undefined,c.cookie)).body.length,0);
      const mine=await request('/api/social/mine',undefined,a.cookie);assert.ok(mine.body[0].deletedAt);
      await request(`/api/social/${postId}/manage`,{action:'restore',expectedRevision:1},a.cookie);assert.equal((await request('/api/social',undefined,c.cookie)).body.length,1);
      db.prepare('UPDATE social_posts SET expires_at = ? WHERE id = ?').run(Date.now()-1,postId);assert.equal((await request('/api/social',undefined,c.cookie)).body.length,0);
      db.prepare('UPDATE social_posts SET expires_at = ? WHERE id = ?').run(Date.now()+86400000,postId);
    });
    await t.test('single-use verification gates moderation access',async()=>{
      assert.equal((await request('/api/moderation/reports',undefined,a.cookie)).status,403);
      const mail:any=db.prepare('SELECT body FROM mail_outbox WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(aId);const token=mail.body.match(/#verify=([a-f0-9]{64})/)[1];
      assert.equal((await request('/api/recovery/verify',{token})).status,200);assert.equal((await request('/api/recovery/verify',{token})).status,400);
      assert.equal((await request('/api/auth/me',undefined,a.cookie)).body.user.emailVerified,true);
      const report=await request(`/api/social/${postId}/report`,{reason:'Spam'},b.cookie);assert.equal(report.status,200);
      assert.equal((await request('/api/moderation/reports',undefined,b.cookie)).status,403);
      const pending=await request('/api/moderation/reports',undefined,a.cookie);assert.equal(pending.body.length,1);
      assert.equal((await request(`/api/moderation/reports/${report.body.reportId}/resolve`,{action:'remove',postRevision:pending.body[0].postRevision},a.cookie)).status,200);
      assert.equal((await request('/api/social',undefined,c.cookie)).body.length,0);
    });
    await t.test('private photo storage validates bytes, prevents duplicate files and isolates accounts',async()=>{
      const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8Z0AAAAASUVORK5CYII=','base64');
      const upload=async(cookie:string,body:Buffer)=>{const response=await fetch(server.base+'/api/media',{method:'POST',headers:{'Content-Type':'image/png',Cookie:cookie},body:body as any});return{status:response.status,body:await response.json()};};
      assert.equal((await upload(a.cookie,Buffer.from('not a real image at all'))).status,400);
      const first=await upload(a.cookie,bytes);const second=await upload(a.cookie,bytes);assert.equal(first.status,201);assert.equal(second.status,200);assert.equal(first.body.id,second.body.id);
      const own=await fetch(server.base+first.body.url,{headers:{Cookie:a.cookie}});assert.equal(own.status,200);assert.deepEqual(Buffer.from(await own.arrayBuffer()),bytes);
      assert.equal((await fetch(server.base+first.body.url,{headers:{Cookie:b.cookie}})).status,404);
    });
    await t.test('memory sharing uses owned albums, protected photos and frees quota on permanent deletion',async()=>{
      const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j8Z0AAAAASUVORK5CYII=','base64');
      const uploaded=await fetch(server.base+'/api/media',{method:'POST',headers:{'Content-Type':'image/png',Cookie:a.cookie},body:bytes as any});const photo=await uploaded.json();
      const doc=await request('/api/state/memories',undefined,a.cookie);const album={id:'manual-share',title:'Completed walk',date:'2026-01-01',squadId:'',squadName:'Friends',venue:'Park',photos:[photo.url],coverImage:photo.url,attendees:['Private guest'],category:'Buluşma',recap:{notes:'A good day',mvp:'',vibeScore:'',funniestMoment:''}};
      await request('/api/state/memories',{value:[album,...doc.body.value],revision:doc.body.revision},a.cookie,'PUT');
      assert.equal((await request('/api/social/memories',{memoryId:album.id},b.cookie)).status,404);
      const published=await request('/api/social/memories',{memoryId:album.id},a.cookie);assert.equal(published.status,200);
      assert.equal((await request('/api/social/memories',{memoryId:album.id},a.cookie)).body.postId,published.body.postId);
      const feed=await request('/api/social?type=memory',undefined,b.cookie);const item=feed.body.find((p:any)=>p.id===published.body.postId);assert.equal(item.type,'memory');assert.deepEqual(item.memoryData.attendees,[]);assert.ok(!item.memoryData.coverImage.startsWith('/api/media/'));
      assert.equal((await fetch(server.base+photo.url,{headers:{Cookie:b.cookie}})).status,404);
      assert.equal((await fetch(server.base+item.memoryData.coverImage,{headers:{Cookie:b.cookie}})).status,200);
      await request('/api/social/block',{userId:aId,blocked:true},b.cookie);assert.equal((await fetch(server.base+item.memoryData.coverImage,{headers:{Cookie:b.cookie}})).status,404);await request('/api/social/block',{userId:aId,blocked:false},b.cookie);
      assert.equal((await request(`/api/media/${photo.id}/delete`,{},b.cookie)).status,404);
      const file:any=db.prepare('SELECT filename FROM media_files WHERE id = ?').get(photo.id);
      assert.equal((await request(`/api/media/${photo.id}/delete`,{},a.cookie)).status,200);
      // The server removes the file only after the response is sent, so give it a moment.
      const stored=path.join(server.env.MEDIA_DIR,file.filename);for(let i=0;i<100&&existsSync(stored);i++)await new Promise(r=>setTimeout(r,20));assert.equal(existsSync(stored),false);
      assert.equal((await request('/api/media/usage',undefined,a.cookie)).body.files,0);
      assert.equal((await fetch(server.base+item.memoryData.coverImage,{headers:{Cookie:b.cookie}})).status,404);
      const fresh=await request('/api/state/memories',undefined,a.cookie);assert.deepEqual(fresh.body.value.find((m:any)=>m.id===album.id).photos,[]);
      assert.equal((await request('/api/state/memories',{value:[album],revision:fresh.body.revision},a.cookie,'PUT')).status,409);
      const reupload=await fetch(server.base+'/api/media',{method:'POST',headers:{'Content-Type':'image/png',Cookie:a.cookie},body:bytes as any});assert.notEqual((await reupload.json()).id,photo.id);
    });
    await t.test('chat retains and pages more than 200 messages without duplicates or cross-group access',async()=>{
      const created=await request('/api/squads',{name:'Long history'},a.cookie);const gid=created.body.id;const stamp=new Date().toISOString();
      db.transaction(()=>{for(let seq=1;seq<=215;seq++)db.prepare('INSERT INTO group_messages VALUES (?,?,?,?,?,?,?)').run(`history-${seq}`,gid,seq,aId,'A',`Message ${seq}`,stamp);const state={...created.body.state,messageSeq:215,messages:[]};db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),gid);})();
      const sent=await request(`/api/squads/${gid}/action`,{action:'message',text:'Message 216'},a.cookie);assert.equal(sent.status,200);assert.equal(sent.body.state.messages.at(-1).seq,216);assert.equal(sent.body.state.messages.length,50);
      let before=Number.MAX_SAFE_INTEGER;const seen:number[]=[];let more=true;while(more){const page=await request(`/api/squads/${gid}/messages?before=${before}`,undefined,a.cookie);assert.equal(page.status,200);seen.push(...page.body.messages.map((m:any)=>m.seq));more=page.body.hasMore;before=page.body.nextBefore;}
      assert.equal(seen.length,216);assert.equal(new Set(seen).size,216);assert.ok(seen.includes(1));assert.equal((await request(`/api/squads/${gid}/messages`,undefined,c.cookie)).status,404);assert.equal((await request(`/api/squads/${gid}/messages?before=bad`,undefined,a.cookie)).status,400);
    });
    await t.test('backup restores into an isolated directory and verifies database and photo files',async()=>{
      const backup=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/backup.ts')],{cwd:root,env:server.env,encoding:'utf8'});assert.equal(backup.status,0,backup.stderr);
      const snapshots=await readdir(server.env.BACKUP_DIR);assert.equal(snapshots.length,1);
      const verify=spawnSync(process.execPath,['--import','tsx',path.join(root,'scripts/verify-backup.ts'),path.join(server.env.BACKUP_DIR,snapshots[0])],{cwd:root,env:server.env,encoding:'utf8'});assert.equal(verify.status,0,verify.stderr);
    });
    await t.test('profile and session revocation only affect the current account',async()=>{
      const another=await request('/api/auth/login',{email:'a@example.test',password:'password-for-a-123'});
      const rows=await request('/api/account/sessions',undefined,a.cookie);assert.equal(rows.body.length,2);assert.equal(rows.body.filter((s:any)=>s.current).length,1);
      await request('/api/account/profile',{name:'Updated A'},a.cookie);assert.equal((await request('/api/auth/me',undefined,a.cookie)).body.user.name,'Updated A');
      await request('/api/account/sessions/revoke',{others:true},a.cookie);assert.equal((await request('/api/squads',undefined,another.cookie)).status,401);assert.equal((await request('/api/squads',undefined,b.cookie)).status,200);
    });
    await t.test('password reset is single-use and revokes every old session',async()=>{
      const known=await request('/api/recovery/forgot',{email:'a@example.test'});const unknown=await request('/api/recovery/forgot',{email:'nobody@example.test'});assert.deepEqual(known.body,unknown.body);
      const mail:any=db.prepare('SELECT body FROM mail_outbox WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(aId);const token=mail.body.match(/#reset=([a-f0-9]{64})/)[1];
      assert.equal((await request('/api/recovery/reset',{token,password:'short'})).status,400);
      assert.equal((await request('/api/recovery/reset',{token,password:'new-password-for-a-123'})).status,200);
      assert.equal((await request('/api/recovery/reset',{token,password:'another-password-123'})).status,400);
      assert.equal((await request('/api/squads',undefined,a.cookie)).status,401);
      assert.equal((await request('/api/auth/login',{email:'a@example.test',password:'password-for-a-123'})).status,401);
      assert.equal((await request('/api/auth/login',{email:'a@example.test',password:'new-password-for-a-123'})).status,200);
    });
  }finally{db.close();await server.close();}
});
