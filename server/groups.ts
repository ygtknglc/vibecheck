import type {GroupState} from './groupState';
import {chooseGuidedOutcome} from './planningEngine';
import {recurringJob} from './jobs';
import {validPoint,validSlots} from '../src/lib/chatPlanning';
import path from 'node:path';
import {activityIdeas} from './activityIdeas';
import {installPlaceShortcuts,rememberPlace} from './placeShortcuts';
import {mediaDirectory} from './media';
import {migrate} from './migrations';
import { intersectAvailability, rotatingWinner } from '../src/lib/planning';
import {ensureMemory,newMemory} from './memoryRequests';
import { initNotifications, notifySquad } from "./notifications";
import { mutation } from "./mutations";
import { areFriends, isBlocked } from './connections';
import { randomBytes, randomUUID } from 'node:crypto';
import type { Express } from 'express';
import type Database from 'better-sqlite3';

const emptyState = (): GroupState => ({ phase:'ideas', messageSeq:0, planId: randomUUID(), ideas: [], availability: {}, messages: [], locked: null });
export function installGroups(app: Express, db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS squads (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL, description TEXT NOT NULL,
    owner_id INTEGER NOT NULL REFERENCES users(id), invite TEXT NOT NULL UNIQUE, state TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS squad_members (
    squad_id TEXT NOT NULL REFERENCES squads(id), user_id INTEGER NOT NULL REFERENCES users(id),
    PRIMARY KEY(squad_id, user_id)
  );`);
  initNotifications(db);
  installPlaceShortcuts(app,db);
  migrate(db,'20261019-group-mute',()=>{if(!(db.prepare('PRAGMA table_info(squad_members)').all() as {name:string}[]).some(c=>c.name==='muted'))db.exec('ALTER TABLE squad_members ADD COLUMN muted INTEGER NOT NULL DEFAULT 0');});
  migrate(db,'20261019-group-photos',()=>{if(!(db.prepare('PRAGMA table_info(squads)').all() as {name:string}[]).some(c=>c.name==='photo_id'))db.exec('ALTER TABLE squads ADD COLUMN photo_id TEXT');});
  const columns = db.prepare('PRAGMA table_info(squads)').all() as { name: string }[];
  if (!columns.some(c => c.name === 'invite_expires')) db.exec(`ALTER TABLE squads ADD COLUMN invite_expires INTEGER NOT NULL DEFAULT 0`);
  if (!columns.some(c => c.name === 'archived_at')) db.exec(`ALTER TABLE squads ADD COLUMN archived_at INTEGER`);
  db.prepare('UPDATE squads SET invite_expires = ? WHERE invite_expires = 0 AND archived_at IS NULL').run(Date.now()+7*86400000);
  db.exec(`CREATE TABLE IF NOT EXISTS group_plans (
    id TEXT PRIMARY KEY, squad_id TEXT NOT NULL REFERENCES squads(id), title TEXT NOT NULL,
    start INTEGER NOT NULL, end INTEGER NOT NULL, status TEXT NOT NULL,
    attendees TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
  ); CREATE INDEX IF NOT EXISTS group_plans_squad ON group_plans(squad_id, created_at);`);
  if (!(db.prepare('PRAGMA table_info(group_plans)').all() as {name:string}[]).some(c=>c.name==='location')) db.exec('ALTER TABLE group_plans ADD COLUMN location TEXT');
  if(!(db.prepare('PRAGMA table_info(squad_members)').all() as {name:string}[]).some(c=>c.name==='read_seq'))db.exec('ALTER TABLE squad_members ADD COLUMN read_seq INTEGER NOT NULL DEFAULT 0');
  if(!columns.some(c=>c.name==='activity_at'))db.exec('ALTER TABLE squads ADD COLUMN activity_at INTEGER NOT NULL DEFAULT 0');
  db.exec(`CREATE TABLE IF NOT EXISTS group_messages(id TEXT PRIMARY KEY,squad_id TEXT NOT NULL REFERENCES squads(id),seq INTEGER NOT NULL,sender_id INTEGER NOT NULL REFERENCES users(id),sender TEXT NOT NULL,text TEXT NOT NULL,timestamp TEXT NOT NULL,UNIQUE(squad_id,seq));CREATE INDEX IF NOT EXISTS group_messages_page ON group_messages(squad_id,seq);`);
  db.transaction(()=>{
    const rows=db.prepare('SELECT id,state FROM squads').all() as {id:string;state:string}[];
    const insert=db.prepare('INSERT OR IGNORE INTO group_messages(id,squad_id,seq,sender_id,sender,text,timestamp) VALUES (?,?,?,?,?,?,?)');
    for(const row of rows){const state:GroupState=JSON.parse(row.state);for(const [i,m]of state.messages.entries())insert.run(m.id,row.id,m.seq??i+1,m.senderId,m.sender,m.text,m.timestamp);const latest:any=db.prepare('SELECT COALESCE(MAX(seq),0) AS seq FROM group_messages WHERE squad_id = ?').get(row.id);state.messageSeq=latest.seq;state.messages=state.messages.slice(-50);db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),row.id);}
  })();
  const messagePage=(id:string,before=Number.MAX_SAFE_INTEGER)=>{
    const rows:any[]=db.prepare('SELECT id,seq,sender_id AS senderId,sender,text,timestamp FROM group_messages WHERE squad_id = ? AND seq < ? ORDER BY seq DESC LIMIT 51').all(id,before);
    const hasMore=rows.length>50;const messages=rows.slice(0,50).reverse();return {messages,hasMore,nextBefore:messages[0]?.seq??null};
  };
  const members = (id: string) => db.prepare('SELECT u.id, u.name FROM users u JOIN squad_members m ON m.user_id = u.id WHERE m.squad_id = ? ORDER BY u.id').all(id) as { id: number; name: string }[];
  const memberGroup = (id: string, userId: number): any => db.prepare('SELECT s.* FROM squads s JOIN squad_members m ON m.squad_id = s.id WHERE s.id = ? AND m.user_id = ? AND s.archived_at IS NULL').get(id, userId);
  const planningMembers = (id:string,state:GroupState) => members(id).filter(m => !state.planningMemberIds || state.planningMemberIds.includes(m.id));
  const announcement = (id:string,state:GroupState,actor:number,label:string) => {
    const seq=(db.prepare('SELECT COALESCE(MAX(seq),0)+1 AS n FROM group_messages WHERE squad_id=?').get(id) as any).n;
    const message={id:randomUUID(),seq,senderId:actor,sender:'Plan bildirimi',text:label,timestamp:new Date().toISOString()};
    db.prepare('INSERT INTO group_messages VALUES (?,?,?,?,?,?,?)').run(message.id,id,seq,actor,message.sender,label,message.timestamp);
    state.messageSeq=seq;state.messages=[...state.messages,message].slice(-50);
  };
  const finalizePlan=(row:any,state:GroupState,actor:number,idea:GroupState['ideas'][number],start:number,end:number)=>{
        const id = state.planId || randomUUID(); state.planId = id;
        const before=state.locked||state.previousLocked;
        const location=state.meetingLocation!==undefined?state.meetingLocation:idea.location;
        const changes:string[]=[];
        if(before){if(before.title!==idea.title)changes.push(`Etkinlik: ${before.title} → ${idea.title}`);if(before.start!==start||before.end!==end){const fmt=(t:number)=>new Date(t).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});changes.push(`Saat: ${fmt(before.start)}–${fmt(before.end)} → ${fmt(start)}–${fmt(end)}`);}if(JSON.stringify(before.location||null)!==JSON.stringify(location||null))changes.push(`Yer: ${before.location?.name||'Belirtilmedi'} → ${location?.name||'Belirtilmedi'}`);}
        const changeSummary=changes.length?`Plan değişti:\n${changes.join('\n')}\nKatılım yanıtları yenilendi.`:'';
        state.locked = {ideaId:idea.id,version:randomUUID(), id, title: idea.title, start, end, ...(location ? {location} : {}) };
        state.previousLocked=undefined;
        state.confirmations={};
        const wins=state.authorWins || (state.authorWins={});
        if(state.lastSelection?.planId===id)wins[String(state.lastSelection.authorId)]=Math.max(0,(wins[String(state.lastSelection.authorId)]||0)-1);
        wins[String(idea.authorId)]=(wins[String(idea.authorId)]||0)+1;
        state.lastSelection={planId:id,authorId:idea.authorId};
        db.prepare(`INSERT INTO group_plans(id,squad_id,title,start,end,status,attendees,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title = excluded.title, start = excluded.start, end = excluded.end, status = excluded.status, attendees = excluded.attendees, updated_at = excluded.updated_at`).run(id,row.id,idea.title,start,end,'locked',JSON.stringify(planningMembers(row.id,state)),Date.now(),Date.now());
        db.prepare('UPDATE group_plans SET location = ? WHERE id = ?').run(location ? JSON.stringify(location) : null,id);
        notifySquad(db,row.id,actor,'plan',changeSummary||`Plan kesinleşti: ${idea.title}`,`plan:${id}:${row.revision}`);
        return changeSummary;

  };
  const guidedPeople=(id:string,state:GroupState)=>members(id).filter(m=>!state.guided?.audience||state.guided.audience.includes(m.id));
  const settleGuided=(row:any,state:GroupState,actor:number,notifyAll=false)=>{
    const flow=state.guided;if(!flow||state.locked)return false;let changed=false;const now=Date.now();
    if(flow.stage==='collecting'&&flow.collectUntil<=now){flow.stage='voting';state.phase='voting';state.votingDeadline=flow.voteUntil;announcement(row.id,state,actor,'Fikirler toplandı. Şimdi favorini seç!');notifySquad(db,row.id,0,'plan','Oylama açıldı: favorini seç!',`guided-voting:${state.planId}:${flow.collectUntil}`);changed=true;}
    if(flow.stage!=='voting')return changed;
    const people=guidedPeople(row.id,state);const all=people.length>0&&people.every(m=>flow.answered.includes(m.id));const expired=flow.voteUntil<=now;if(!all&&!expired)return changed;
    const outcome=chooseGuidedOutcome(state,people,now);
    if(outcome.kind==='declined'){flow.stage='collecting';flow.collectUntil=now+5*60000;flow.voteUntil=flow.collectUntil+30*60000;flow.answered=[];flow.conflict=false;state.phase='ideas';state.votingDeadline=undefined;state.declinedIdeas=[];state.ideas.forEach(i=>i.votes=[]);state.placeOptions?.forEach(p=>p.votes=[]);announcement(row.id,state,actor,'Bu seçenekler olmadı. Yeni bir fikir deneyelim!');return true;}
    if(outcome.kind==='conflict'){if(!flow.conflict){flow.conflict=true;announcement(row.id,state,actor,'Saatler uyuşmadı. Bir saat daha önerelim.');return true;}return changed;}
    if(outcome.kind!=='selected')return changed;
    const {going,slot,idea,place}=outcome;
    state.planningMemberIds=going.map(m=>m.id);state.meetingLocation=place.point;state.phase='time';state.votingDeadline=undefined;flow.conflict=false;
    const summary=finalizePlan(row,state,notifyAll?0:actor,idea,slot.start,slot.end);announcement(row.id,state,actor,summary||'Seçimler tamam! Katılımını plan kartından yanıtla.');return true;
  };
  const settleDeadline = db.transaction((id:string) => {
    const row:any=db.prepare('SELECT * FROM squads WHERE id = ? AND archived_at IS NULL').get(id);
    if(!row)return;
    const state:GroupState=JSON.parse(row.state);
    if(state.guided){if(settleGuided(row,state,row.owner_id,true))db.prepare('UPDATE squads SET state=?,activity_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(state),Date.now(),id);return;}
    if(state.phase!=='voting' || state.locked || !state.votingDeadline || state.votingDeadline>Date.now())return;
    const voters=members(id).filter(m=>state.ideas.some(i=>i.votes.includes(m.id)));
    state.votingDeadline=undefined;
    state.planningMemberIds=voters.length ? voters.map(m=>m.id) : undefined;
    state.phase=voters.length?'time':'ideas';
    if(!voters.length){if(state.declinedIdeas?.length)state.voteOutcome='all-declined';state.declinedIdeas=[];}
    state.autoFinalize=true;state.availability={};
    const label=voters.length?'Oylama süresi doldu. Zaman seçimi oy verenlerle devam ediyor; diğer üyeler zaman seçimine katılabilir.':'Oylama süresi doldu; hiç oy gelmediği için fikir toplama yeniden açıldı.';
    announcement(id,state,row.owner_id,label);
    notifySquad(db,id,0,'plan',label,`deadline:${state.planId}:${row.revision}`);
    db.prepare('UPDATE squads SET state = ?,activity_at = ?,revision = revision+1 WHERE id = ?').run(JSON.stringify(state),Date.now(),id);
  });
  const stopDeadlines=recurringJob(db,'planning-deadlines',1000,()=>{
    for(const row of db.prepare("SELECT id FROM squads WHERE archived_at IS NULL AND ((json_extract(state,'$.phase') = 'voting' AND json_extract(state,'$.votingDeadline') <= ?) OR json_extract(state,'$.guided') IS NOT NULL)").all(Date.now()) as {id:string}[]) settleDeadline.immediate(row.id);
  });
  const view = (row: any, userId?:number) => {
    settleDeadline(row.id);
    row=db.prepare('SELECT * FROM squads WHERE id = ?').get(row.id);

    const state: GroupState = JSON.parse(row.state);
    // Preserve old locked plans when upgrading an existing database.
    if (!state.planId) {
      state.planId = randomUUID();
      if (state.locked) {
        state.locked.id = state.planId;
        db.prepare('INSERT OR IGNORE INTO group_plans(id,squad_id,title,start,end,status,attendees,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').run(state.planId,row.id,state.locked.title,state.locked.start,state.locked.end,'locked',JSON.stringify(members(row.id)),Date.now(),Date.now());
      }
      db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),row.id);
    }
    if(!state.phase){
      state.phase=state.locked || Object.values(state.availability).some(slots=>slots.length) ? 'time' : state.ideas.some(idea=>idea.votes.length) ? 'voting' : 'ideas';
      db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),row.id);
    }
    if(state.phase==='voting' && !state.votingDeadline){state.votingDeadline=Date.now()+86400000;db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),row.id);}
    if(state.locked && !state.locked.version){state.locked.version=randomUUID();state.confirmations={};db.prepare('UPDATE squads SET state = ? WHERE id = ?').run(JSON.stringify(state),row.id);}
    const read:any=userId?db.prepare('SELECT read_seq FROM squad_members WHERE squad_id = ? AND user_id = ?').get(row.id,userId):null;
    const page=messagePage(row.id);state.messages=page.messages;
    const unread=userId?(db.prepare('SELECT COUNT(*) AS total FROM group_messages WHERE squad_id = ? AND seq > ? AND sender_id != ?').get(row.id,read?.read_seq||0,userId) as {total:number}).total:0;
    const lastMessage=state.messages.at(-1);
    const photo=row.photo_id && db.prepare('SELECT id FROM media_files WHERE id=? AND deleted_at IS NULL').get(row.photo_id);
    const membership:any=userId?db.prepare('SELECT muted FROM squad_members WHERE squad_id=? AND user_id=?').get(row.id,userId):null;
    return {muted:!!membership?.muted, photoUrl:photo?`/api/squads/${row.id}/photo?v=${encodeURIComponent(row.photo_id)}`:null,id: row.id, name: row.name, emoji: row.emoji, description: row.description, ownerId: row.owner_id,
      hasOlderMessages:page.hasMore,unread,lastMessage,lastActivity:Math.max(row.activity_at||0,lastMessage?Date.parse(lastMessage.timestamp)||0:0), members: members(row.id), revision: row.revision, inviteExpires: row.invite_expires, plans: db.prepare('SELECT * FROM group_plans WHERE squad_id = ? ORDER BY created_at DESC LIMIT 30').all(row.id).map((plan:any)=>({...plan,location:plan.location?JSON.parse(plan.location):undefined})), state };
  };
  app.get('/api/squads', (_req, res) => {
    const rows = db.prepare('SELECT s.* FROM squads s JOIN squad_members m ON m.squad_id = s.id WHERE m.user_id = ? AND s.archived_at IS NULL ORDER BY s.rowid DESC').all(res.locals.user.id);
    res.json(rows.map(row=>view(row,res.locals.user.id)));
  });
  app.post('/api/squads', mutation(db, (req, res) => {
    const { name, emoji = '🔥', description = '', memberIds = [] } = req.body || {};
    const me: number = res.locals.user.id;
    // Only accepted friends can be put into a group directly; everyone else joins by invitation link.
    if (!Array.isArray(memberIds) || memberIds.length > 20 || !memberIds.every(id => Number.isSafeInteger(id) && id !== me && areFriends(db, me, id) && !isBlocked(db, me, id))) { res.status(400).json({ error: 'Gruba yalnızca arkadaşlarını ekleyebilirsin.' }); return; }
    const invited: number[] = [...new Set<number>(memberIds)];
    if (typeof name !== 'string' || !name.trim() || name.length > 80 || typeof description !== 'string' || description.length > 300 || typeof emoji !== 'string' || emoji.length > 16) { res.status(400).json({ error: 'Grup bilgileri geçersiz.' }); return; }
    const id = `sq-${randomUUID()}`;
    db.transaction(() => {
      db.prepare('INSERT INTO squads(id, name, emoji, description, owner_id, invite, state) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, name.trim(), emoji, description.trim(), res.locals.user.id, randomBytes(24).toString('hex'), JSON.stringify(emptyState()));
      db.prepare('INSERT INTO squad_members(squad_id,user_id) VALUES (?, ?)').run(id, res.locals.user.id);
      for (const friend of invited) db.prepare('INSERT INTO squad_members(squad_id,user_id) VALUES (?, ?)').run(id, friend);
      if (invited.length) notifySquad(db, id, me, 'message', `${res.locals.user.name} seni “${name.trim()}” grubuna ekledi.`, `group-added:${id}`);
      db.prepare('UPDATE squads SET invite_expires = ?, activity_at = ? WHERE id = ?').run(Date.now()+7*86400000,Date.now(),id);
    })();
    res.status(201).json(view(memberGroup(id, res.locals.user.id),res.locals.user.id));
  }));
  app.get('/api/squads/archived',(_req,res)=>res.json(db.prepare('SELECT id,name,description FROM squads WHERE owner_id = ? AND archived_at IS NOT NULL ORDER BY archived_at DESC').all(res.locals.user.id)));
  app.post('/api/squads/:id/restore',mutation(db,(req,res)=>{
    const row:any=db.prepare('SELECT * FROM squads WHERE id = ? AND owner_id = ? AND archived_at IS NOT NULL').get(req.params.id,res.locals.user.id);
    if(!row){res.status(404).json({error:'Arşivlenmiş grup bulunamadı.'});return;}
    db.prepare('INSERT OR IGNORE INTO squad_members(squad_id,user_id) VALUES (?,?)').run(row.id,res.locals.user.id);
    db.prepare('UPDATE squads SET archived_at = NULL, invite = ?,invite_expires = ?,revision = revision + 1 WHERE id = ?').run(randomBytes(24).toString('hex'),Date.now()+7*86400000,row.id);
    res.json(view(memberGroup(row.id,res.locals.user.id),res.locals.user.id));
  }));
  app.post('/api/squads/join', mutation(db, (req, res) => {
    const token = req.body?.token;
    if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) { res.status(400).json({ error: 'Davet bağlantısı geçersiz.' }); return; }
    const row: any = db.prepare('SELECT * FROM squads WHERE invite = ? AND archived_at IS NULL AND invite_expires > ?').get(token, Date.now());
    if (!row) { res.status(404).json({ error: 'Davet bulunamadı veya yenilenmiş.' }); return; }
    db.transaction(() => {
      const result = db.prepare('INSERT OR IGNORE INTO squad_members(squad_id,user_id) VALUES (?, ?)').run(row.id, res.locals.user.id);
      if (result.changes) {
        const state: GroupState = JSON.parse(row.state);
        if (state.locked?.id) db.prepare("UPDATE group_plans SET status = 'draft', updated_at = ? WHERE id = ?").run(Date.now(),state.locked.id);
        state.locked = null;
        if(state.phase==='time'){state.phase='voting';state.votingDeadline=Date.now()+86400000;}
        state.planningMemberIds=undefined;state.confirmations={};
        db.prepare('UPDATE squads SET state = ?, revision = revision + 1 WHERE id = ?').run(JSON.stringify(state), row.id);
      }
    })();
    res.json(view(memberGroup(row.id, res.locals.user.id),res.locals.user.id));
  }));
  app.get('/api/squads/:id', (req, res) => {
    const row = memberGroup(req.params.id, res.locals.user.id);
    if (!row) { res.status(404).json({ error: 'Grup bulunamadı.' }); return; }
    res.json(view(row,res.locals.user.id));
  });
  app.get('/api/squads/:id/photo',(req,res)=>{
    const row=memberGroup(req.params.id,res.locals.user.id);
    const file:any=row?.photo_id?db.prepare('SELECT * FROM media_files WHERE id=? AND deleted_at IS NULL').get(row.photo_id):null;
    if(!file){res.status(404).json({error:'Grup fotoğrafı bulunamadı.'});return;}
    res.setHeader('Cache-Control','private, no-store');res.type(file.mime);res.sendFile(path.join(mediaDirectory(),file.filename));
  });
  app.post('/api/squads/:id/mute',mutation(db,(req,res)=>{
    const row=memberGroup(req.params.id,res.locals.user.id);
    if(!row){res.status(404).json({error:'Grup bulunamadı.'});return;}
    if(typeof req.body?.muted!=='boolean'){res.status(400).json({error:'Geçerli bildirim tercihi seçin.'});return;}
    db.prepare('UPDATE squad_members SET muted=? WHERE squad_id=? AND user_id=?').run(req.body.muted?1:0,row.id,res.locals.user.id);
    res.json(view(memberGroup(row.id,res.locals.user.id),res.locals.user.id));
  }));
  app.post('/api/squads/:id/photo',mutation(db,(req,res)=>{
    const row=memberGroup(req.params.id,res.locals.user.id);
    if(!row){res.status(404).json({error:'Grup bulunamadı.'});return;}
    if(req.body?.expectedRevision!==row.revision){res.status(409).json({error:'Grup değişti. Güncel bilgileri açıp tekrar deneyin.'});return;}
    const id=req.body?.mediaId;
    if(id!==null && (typeof id!=='string'||!db.prepare('SELECT 1 FROM media_files WHERE id=? AND user_id=? AND deleted_at IS NULL').get(id,res.locals.user.id))){res.status(400).json({error:'Kendi hesabından yüklediğin bir fotoğraf seç.'});return;}
    db.prepare('UPDATE squads SET photo_id=?,revision=revision+1 WHERE id=?').run(id,row.id);
    res.json(view(memberGroup(row.id,res.locals.user.id),res.locals.user.id));
  }));
  app.get('/api/squads/:id/messages',(req,res)=>{
    if(!memberGroup(req.params.id,res.locals.user.id)){res.status(404).json({error:'Grup bulunamadı.'});return;}
    const before=req.query.before===undefined?Number.MAX_SAFE_INTEGER:Number(req.query.before);
    if(!Number.isSafeInteger(before)||before<1){res.status(400).json({error:'Geçersiz mesaj sayfası.'});return;}
    res.json(messagePage(req.params.id,before));
  });
  app.post('/api/squads/:id/read',mutation(db,(req,res)=>{
    const row=memberGroup(req.params.id,res.locals.user.id);if(!row){res.status(404).json({error:'Grup bulunamadı.'});return;}
    const message:any=db.prepare('SELECT seq FROM group_messages WHERE squad_id = ? AND id = ?').get(row.id,typeof req.body?.messageId==='string'?req.body.messageId:'');
    if(!message){res.status(400).json({error:'Mesaj bulunamadı.'});return;}
    db.prepare('UPDATE squad_members SET read_seq = MAX(read_seq, ?) WHERE squad_id = ? AND user_id = ?').run(message.seq,row.id,res.locals.user.id);
    res.json({success:true});
  }));
  app.post('/api/squads/:id/invite', mutation(db, (req, res) => {
    const row = memberGroup(req.params.id, res.locals.user.id);
    if (!row || row.owner_id !== res.locals.user.id) { res.status(403).json({ error: 'Daveti yalnızca grup sahibi oluşturabilir.' }); return; }
    const days = req.body?.days ?? 7;
    if (!Number.isInteger(days) || days < 1 || days > 30) { res.status(400).json({ error: 'Davet süresi 1–30 gün olmalı.' }); return; }
    if (req.body?.rotate === true) {
      row.invite = randomBytes(24).toString('hex');
      db.prepare('UPDATE squads SET invite = ?, invite_expires = ? WHERE id = ?').run(row.invite, Date.now()+days*86400000, row.id);
    }
    if (row.invite_expires <= Date.now() && req.body?.rotate !== true) { res.status(410).json({ error: 'Davetin süresi doldu. Yeni davet oluşturun.' }); return; }
    res.json({ token: row.invite, expiresAt: req.body?.rotate === true ? Date.now()+days*86400000 : row.invite_expires });
  }));
  app.post('/api/squads/:id/manage', mutation(db, (req,res) => {
    const row = memberGroup(req.params.id,res.locals.user.id);
    if (!row) { res.status(404).json({ error: 'Grup bulunamadı.' }); return; }
    const { action, memberId, name, description, expectedRevision } = req.body || {};
    if (!Number.isInteger(expectedRevision) || row.revision !== expectedRevision) { res.status(409).json({ error: 'Grup değişti. Güncel bilgileri açıp tekrar deneyin.' }); return; }
    const owner = row.owner_id === res.locals.user.id;
    const currentMembers = members(row.id);
    const target = currentMembers.find(m => m.id === memberId);
    const state: GroupState = JSON.parse(row.state);
    if (action === 'edit') {
      if (!owner) { res.status(403).json({ error: 'Grubu yalnızca sahibi düzenleyebilir.' }); return; }
      if (typeof name !== 'string' || !name.trim() || name.length > 80 || typeof description !== 'string' || description.length > 300) { res.status(400).json({ error: 'Geçerli ad ve açıklama girin.' }); return; }
      db.prepare('UPDATE squads SET name = ?, description = ?, revision = revision + 1 WHERE id = ?').run(name.trim(),description.trim(),row.id);
    } else if (action === 'transfer') {
      if (!owner || !target || target.id === row.owner_id) { res.status(403).json({ error: 'Sahiplik mevcut başka bir üyeye devredilebilir.' }); return; }
      db.prepare('UPDATE squads SET owner_id = ?, revision = revision + 1 WHERE id = ?').run(target.id,row.id);
    } else if (action === 'remove' || action === 'leave') {
      const removing = action === 'leave' ? res.locals.user.id : memberId;
      if (action === 'remove' && (!owner || !target || memberId === row.owner_id)) { res.status(403).json({ error: 'Bu üyeyi çıkaramazsınız.' }); return; }
      if (removing === row.owner_id && currentMembers.length > 1) { res.status(409).json({ error: 'Ayrılmadan önce sahipliği başka bir üyeye devredin.' }); return; }
      db.prepare('DELETE FROM squad_members WHERE squad_id = ? AND user_id = ?').run(row.id,removing);
      for (const idea of state.ideas) idea.votes = idea.votes.filter(id => id !== removing);
      delete state.availability[String(removing)];
      state.placeOptions?.forEach(p=>p.votes=p.votes.filter(id=>id!==removing));
      if(state.guided){state.guided.answered=[];if(state.guided.audience)state.guided.audience=state.guided.audience.filter(id=>id!==removing);state.guided.stage='collecting';state.guided.collectUntil=Date.now()+5*60000;state.guided.voteUntil=state.guided.collectUntil+30*60000;state.phase='ideas';state.votingDeadline=undefined;}
      state.planningMemberIds=state.planningMemberIds?.filter(id=>id!==removing);state.confirmations={};
      if (state.locked?.id) db.prepare("UPDATE group_plans SET status = 'draft', updated_at = ? WHERE id = ?").run(Date.now(),state.locked.id);
      state.locked = null;
      db.prepare('UPDATE squads SET state = ?, invite = ?, invite_expires = ?, archived_at = ?, revision = revision + 1 WHERE id = ?').run(JSON.stringify(state), randomBytes(24).toString('hex'),Date.now()+7*86400000,currentMembers.length===1 ? Date.now() : null,row.id);
      if (action === 'leave') { res.json({ left: true, id: row.id }); return; }
    } else { res.status(400).json({ error: 'Geçersiz grup işlemi.' }); return; }
    res.json(view(memberGroup(row.id,res.locals.user.id),res.locals.user.id));
  }));
  app.post('/api/squads/:id/plans/:planId/memory', mutation(db, (req,res) => {
    const row = memberGroup(req.params.id,res.locals.user.id);
    const plan: any = db.prepare('SELECT * FROM group_plans WHERE id = ? AND squad_id = ? AND status = ?').get(req.params.planId,req.params.id,'completed');
    if (!row || !plan || !JSON.parse(plan.attendees).some((m: any) => m.id === res.locals.user.id)) { res.status(404).json({ error: 'Tamamlanmış katıldığınız plan bulunamadı.' }); return; }
    const stored: any = db.prepare('SELECT * FROM user_documents WHERE user_id = ? AND key = ?').get(res.locals.user.id,'memories');
    const memories = stored ? JSON.parse(stored.value) : [];
    if (!Array.isArray(memories)) { res.status(409).json({ error: 'Anı kaydı okunamadı.' }); return; }
    const id = `plan-${plan.id}`;
    if (!memories.some((m: any) => m.id === id)) {
      memories.unshift({ id, squadId: row.id, squadName: row.name, title: plan.title, venue: plan.location ? `https://www.google.com/maps/search/?api=1&query=${JSON.parse(plan.location).lat},${JSON.parse(plan.location).lng}` : '', date: new Date(plan.start).toISOString().slice(0,10), coverImage: '', photos: [], attendees: JSON.parse(plan.attendees).map((m: any) => m.name), category: 'Buluşma', recap: { mvp: '', funniestMoment: '', vibeScore: '', notes: '' } });
      db.prepare('INSERT INTO user_documents(user_id,key,value,revision) VALUES (?,?,?,1) ON CONFLICT(user_id,key) DO UPDATE SET value = excluded.value, revision = revision + 1').run(res.locals.user.id,'memories',JSON.stringify(memories));
    }
    res.json({ success: true, memoryId: id });
  }));
  app.post('/api/squads/:id/action', mutation(db, (req, res) => {
    const user = res.locals.user;
    const result = db.transaction(() => {
      const row = memberGroup(req.params.id, user.id);
      if (!row) return { status: 404, error: 'Grup bulunamadı.' };
      view(row);
      const refreshed: any = memberGroup(row.id,user.id);
      const state: GroupState = JSON.parse(refreshed.state);
      const { action, title, text, ideaId, intervals, start, end } = req.body || {};
      let finalized = false;let advanced=false;let changeSummary="";
      const finalize=(idea:GroupState['ideas'][number],start:number,end:number)=>{changeSummary=finalizePlan(row,state,user.id,idea,start,end);finalized=true;};

      if (!['message','quick-poll','quick-poll-vote'].includes(action) && req.body?.planId && req.body.planId !== state.planId) return { status:409,error:'Bu plan değişti. Güncel planı açıp tekrar deneyin.' };
      if (['complete','cancel','reopen'].includes(action) && req.body?.planId !== state.locked?.id) return {status:409,error:'Plan değişti. Güncel planı açıp tekrar deneyin.'};
      if(state.guided&&['phase','vote','vote-none','availability','lock','idea','location','reopen','deadline'].includes(action))return {status:409,error:'Bu planı sohbet kartından güncelle.'};
      if(['publish-plan','guided-idea','guided-place','guided-response','guided-reopen','guided-time','guided-join'].includes(action)&&req.body.planId!==state.planId)return {status:409,error:'Plan değişti. Güncel sohbet kartını aç.'};
      if(action==='publish-plan'){
        if(state.locked||state.guided)return {status:409,error:'Bu grupta açık bir plan var. Önerini sohbet kartına ekle.'};
        if(typeof title!=='string'||!title.trim()||title.length>150||!validPoint(req.body.location)||!validSlots(intervals)||![5,30,120,360].includes(req.body.collectMinutes))return {status:400,error:'Fikir, gelecek bir saat ve haritadan bir yer seç.'};
        const point={lat:req.body.location.lat,lng:req.body.location.lng,name:String(req.body.location.name||'Buluşma noktası').slice(0,150),address:String(req.body.location.address||'').slice(0,500)};
        if(!state.ideas.some(i=>i.title===title.trim())){if(state.ideas.length>=50)return {status:400,error:'En fazla 50 fikir eklenebilir.'};state.ideas.push({id:randomUUID(),title:title.trim(),authorId:user.id,votes:[]});}
        state.ideas.forEach(i=>i.votes=[]);state.availability={...state.availability,[String(user.id)]:intervals};state.placeOptions=[{id:randomUUID(),point,authorId:user.id,votes:[]},...state.ideas.filter(i=>i.location&&validPoint(i.location)&&!(Math.abs(i.location.lat-point.lat)<.00001&&Math.abs(i.location.lng-point.lng)<.00001)).map(i=>({id:randomUUID(),point:i.location!,authorId:i.authorId,votes:[]}))].filter((p,i,all)=>all.findIndex(v=>Math.abs(v.point.lat-p.point.lat)<.00001&&Math.abs(v.point.lng-p.point.lng)<.00001)===i).slice(0,20);state.meetingLocation=point;state.declinedIdeas=[];state.confirmations={};state.voteOutcome=undefined;state.autoFinalize=false;state.phase='ideas';state.votingDeadline=undefined;
        const collectUntil=Date.now()+Math.min(15,Math.max(1,Math.floor(req.body.collectMinutes/6)))*60000;state.guided={stage:'collecting',collectUntil,voteUntil:Date.now()+req.body.collectMinutes*60000,answered:[],createdAt:Date.now(),...(state.planningMemberIds?{audience:state.planningMemberIds}:{})};
        announcement(row.id,state,user.id,`${user.name} bir plan açtı: ${title.trim()}. Fikrini ve yerini sohbet kartına ekleyebilirsin.`);notifySquad(db,row.id,user.id,'plan',`${title.trim()}: birlikte planlayalım!`,`plan:${state.planId}:${refreshed.revision}`);
      }else if(action==='guided-idea'||action==='guided-place'){
        if(!state.guided||state.locked)return {status:409,error:'Bu plan öneri toplamıyor. Önce planı yeniden aç.'};
        if(action==='guided-idea'){
          if(typeof title!=='string'||!title.trim()||title.length>150||state.ideas.length>=50)return {status:400,error:'Kısa bir fikir yaz (en fazla 50 fikir).'};
          if(state.ideas.some(i=>i.title.toLocaleLowerCase('tr')===title.trim().toLocaleLowerCase('tr')))return {status:409,error:'Bu fikir zaten var.'};state.ideas.push({id:randomUUID(),title:title.trim(),authorId:user.id,votes:[]});
        }else{
          const p=req.body.location;if(!validPoint(p)||(state.placeOptions||[]).length>=20)return {status:400,error:'Haritadan bir yer seç (en fazla 20 yer).'};
          if(state.placeOptions?.some(v=>Math.abs(v.point.lat-p.lat)<.00001&&Math.abs(v.point.lng-p.lng)<.00001))return {status:409,error:'Bu yer zaten önerildi.'};state.placeOptions=[...(state.placeOptions||[]),{id:randomUUID(),point:{lat:p.lat,lng:p.lng,name:String(p.name||'Buluşma noktası').slice(0,150),address:String(p.address||'').slice(0,500)},authorId:user.id,votes:[]}];
        }
        if(state.guided.stage==='voting'){state.guided.stage='collecting';state.guided.collectUntil=Date.now()+5*60000;state.guided.voteUntil=state.guided.collectUntil+30*60000;state.guided.answered=[];state.guided.conflict=false;state.phase='ideas';state.votingDeadline=undefined;announcement(row.id,state,user.id,'Yeni öneri geldi! Bakmak için 5 dakikamız var.');}
        notifySquad(db,row.id,user.id,'plan',`${user.name} yeni bir ${action==='guided-idea'?'fikir':'yer'} önerdi.`,`plan:${state.planId}:${refreshed.revision}`);
      }else if(action==='guided-time'){
        if(!state.guided||state.locked||!validSlots(intervals))return {status:400,error:'Gelecek bir saat seç.'};
        if(!guidedPeople(row.id,state).some(m=>m.id===user.id))return {status:403,error:'Önce bu plana katıl.'};state.availability[String(user.id)]=intervals;state.guided.conflict=false;
      }else if(action==='guided-join'){
        if(!state.guided||state.locked)return {status:409,error:'Bu planın katılımını sohbet kartından yanıtla.'};
        if(state.guided.audience)state.guided.audience=[...new Set([...state.guided.audience,user.id])];
      }else if(action==='guided-response'){
        const flow=state.guided;if(!flow||flow.stage!=='voting'||state.locked)return {status:409,error:'Fikirler toplanıyor. Oylama birazdan açılacak.'};
        if(!guidedPeople(row.id,state).some(m=>m.id===user.id))return {status:403,error:'Önce bu plana katıl.'};
        const ids=req.body.ideaIds;const none=req.body.none===true;if(typeof req.body.none!=='boolean'||!Array.isArray(ids)||ids.length>50||!ids.every((id:unknown)=>typeof id==='string'&&state.ideas.some(i=>i.id===id))||(none&&ids.length)||(!none&&!ids.length))return {status:400,error:'Bir fikir seç veya hiçbiri bana uymuyor de.'};
        const place=state.placeOptions?.find(p=>p.id===req.body.placeId);if(!none&&(!place||!validSlots(intervals)))return {status:400,error:'Bir yer ve uygun olduğun gelecek bir saat seç.'};
        state.ideas.forEach(i=>i.votes=[...i.votes.filter(id=>id!==user.id),...(!none&&ids.includes(i.id)?[user.id]:[])]);state.placeOptions?.forEach(p=>p.votes=[...p.votes.filter(id=>id!==user.id),...(!none&&p.id===place?.id?[user.id]:[])]);
        state.declinedIdeas=[...(state.declinedIdeas||[]).filter(id=>id!==user.id),...(none?[user.id]:[])];if(!none)state.availability[String(user.id)]=intervals;
        flow.answered=[...new Set([...flow.answered,user.id])];flow.conflict=false;
      }else if(action==='guided-reopen'){
        if(!state.guided||!state.locked)return {status:409,error:'Kesinleşmiş bir plan bulunamadı.'};
        db.prepare("UPDATE group_plans SET status='draft',updated_at=? WHERE id=?").run(Date.now(),state.locked.id);state.previousLocked=state.locked;state.locked=null;state.confirmations={};state.phase='ideas';state.guided.stage='collecting';state.guided.collectUntil=Date.now()+5*60000;state.guided.voteUntil=state.guided.collectUntil+30*60000;state.guided.answered=[];state.guided.conflict=false;state.declinedIdeas=[];announcement(row.id,state,user.id,'Plan yeniden açıldı. Öneriler için 5 dakika!');
      }else if(action==='quick-poll'){
        const idea=activityIdeas.find(i=>i.id===ideaId);if(!idea)return {status:400,error:'Geçerli bir öneri seçin.'};
        state.quickPolls=[...(state.quickPolls||[]),{id:randomUUID(),title:idea.title,authorId:user.id,responses:{}}].slice(-20);
        announcement(row.id,state,user.id,`${user.name}: ${idea.title} buldum, bunu yapalım mı?`);
        notifySquad(db,row.id,user.id,'idea',`${user.name}: ${idea.title} — katılım anketi`, `quick-poll:${state.quickPolls.at(-1)!.id}`);
      }else if(action==='quick-poll-vote'){
        const poll=state.quickPolls?.find(p=>p.id===req.body.pollId);if(!poll)return {status:404,error:'Anket bulunamadı.'};
        if(!['going','declined'].includes(req.body.response))return {status:400,error:'Geçerli bir yanıt seçin.'};
        if(poll.plannedPlanId)return {status:409,error:'Bu anket plana dönüştürüldü. Katılımını plan üzerinden güncelle.'};
        poll.responses[String(user.id)]=req.body.response;
      }else if(action==='poll-to-plan'){
        const poll=state.quickPolls?.find(p=>p.id===req.body.pollId);if(!poll)return {status:404,error:'Anket bulunamadı.'};
        if(poll.plannedPlanId)return {status:409,error:'Bu anket zaten plana dönüştürüldü.'};
        if(req.body.expectedRevision!==refreshed.revision)return {status:409,error:'Yanıtlar değişti. Güncel anketi açıp tekrar dene.'};
        if(state.locked||state.ideas.length||Object.values(state.availability).some(a=>a.length))return {status:409,error:'Devam eden plan var. Önce onu tamamla veya iptal et; mevcut plan korunuyor.'};
        const going=members(row.id).filter(m=>poll.responses[String(m.id)]==='going').map(m=>m.id);if(!going.length)return {status:400,error:'Önce en az bir kişi katılıyorum yanıtı vermeli.'};
        state.phase='time';state.planningMemberIds=going;state.autoFinalize=true;state.availability={};state.declinedIdeas=[];state.voteOutcome=undefined;state.votingDeadline=undefined;state.meetingLocation=undefined;
        state.ideas=[{id:randomUUID(),title:poll.title,authorId:poll.authorId,votes:going}];poll.plannedPlanId=state.planId;advanced=true;
        notifySquad(db,row.id,user.id,'plan',`${poll.title}: katılanlarla saat seçimi başladı.`,`plan:${state.planId}:${refreshed.revision}`);
      }else if (action === 'rsvp') {
        if(!state.locked || req.body.planId!==state.locked.id || req.body.version!==state.locked.version)return {status:409,error:'Plan değişti. Güncel plan için yeniden yanıt verin.'};
        if(!['going','declined'].includes(req.body.response))return {status:400,error:'Geçerli bir katılım yanıtı seçin.'};
        state.confirmations={...state.confirmations,[String(user.id)]:req.body.response};
        notifySquad(db,row.id,user.id,'plan',`${user.name}: ${req.body.response==='going'?'Geliyorum':'Gelemiyorum'}`,`rsvp:${state.locked.version}:${user.id}:${req.body.response}`);
      } else if(action==='location'){
        const point=req.body.location;
        if(point!==null&&(!point||!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||Math.abs(point.lat)>90||Math.abs(point.lng)>180))return {status:400,error:'Geçerli bir buluşma noktası seçin.'};
        if(req.body.expectedRevision!==refreshed.revision)return {status:409,error:'Plan değişti. Güncel planı açıp tekrar deneyin.'};
        state.meetingLocation=point?{lat:point.lat,lng:point.lng,...(typeof point.name==='string'?{name:point.name.slice(0,150)}:{}),...(typeof point.address==='string'?{address:point.address.slice(0,500)}:{})}:null;
        if(state.meetingLocation)rememberPlace(db,user.id,state.meetingLocation);
        if(state.locked){const idea=state.ideas.find(i=>i.id===state.locked!.ideaId)||state.ideas.find(i=>i.title===state.locked!.title);if(!idea)return {status:409,error:'Önce planı yeniden açın.'};finalize(idea,state.locked.start,state.locked.end);}
      } else if(action==='deadline') {
        if(row.owner_id!==user.id)return {status:403,error:'Son tarihi yalnızca grup sahibi değiştirebilir.'};
        if(state.phase!=='voting' || state.locked)return {status:409,error:'Oylama açık değil.'};
        if(!Number.isSafeInteger(req.body.deadline) || req.body.deadline<Date.now()+60000 || req.body.deadline>Date.now()+7*86400000)return {status:400,error:'Son tarih 1 dakika ile 7 gün arasında olmalı.'};
        state.votingDeadline=req.body.deadline;
        notifySquad(db,row.id,user.id,'plan','Oylama son tarihi güncellendi.',`deadline-update:${state.planId}:${row.revision}`);
      } else if(action==='join-planning') {
        if(state.phase!=='time' || state.locked)return {status:409,error:'Zaman seçimi açık değil.'};
        state.planningMemberIds=[...new Set([...planningMembers(row.id,state).map(m=>m.id),user.id])];
      } else if (action === 'message') {
        if (typeof text !== 'string' || !text.trim() || text.length > 2000) return { status: 400, error: 'Mesaj 1–2000 karakter olmalı.' };
        state.messageSeq=Math.max(state.messageSeq||0,...state.messages.map((m,i)=>m.seq??i+1))+1;
        state.messages=state.messages.map((m,i)=>({...m,seq:m.seq??i+1}));
        const message={seq:state.messageSeq,id:randomUUID(),senderId:user.id,sender:user.name,text:text.trim(),timestamp:new Date().toISOString()};
        db.prepare('INSERT INTO group_messages(id,squad_id,seq,sender_id,sender,text,timestamp) VALUES (?,?,?,?,?,?,?)').run(message.id,row.id,message.seq,user.id,message.sender,message.text,message.timestamp);
        state.messages.push(message);
        state.messages = state.messages.slice(-50);
        notifySquad(db,row.id,user.id,'message',`${user.name}: ${text.trim().slice(0,120)}`,`message:${state.messages.at(-1)!.id}`);
      } else if (action === 'phase') {
        if(row.owner_id!==user.id && !(state.phase==='time' && req.body.phase==='voting'))return {status:403,error:'Bu aşamayı yalnızca grup sahibi değiştirebilir.'};
        if(state.locked)return {status:409,error:'Plan kilitli.'};
        const phase=req.body.phase;const current=state.phase||'ideas';
        if(!['ideas','voting','time'].includes(phase))return {status:400,error:'Geçersiz aşama.'};
        if(phase===current)return {value:view(refreshed,user.id)};
        if(phase==='voting' && (!['ideas','time'].includes(current)||!state.ideas.length))return {status:409,error:'Önce fikir toplayın.'};
        if(phase==='time' && (current!=='voting'||!state.ideas.some(i=>i.votes.length)))return {status:409,error:'Önce oylamayı tamamlayın.'};
        if(phase==='time' && members(row.id).some(m=>!state.declinedIdeas?.includes(m.id)&&!state.ideas.some(idea=>idea.votes.includes(m.id))))return {status:409,error:'Zaman seçimine geçmek için tüm üyelerin en az bir seçeneğe oy vermesi gerekiyor.'};
        if(phase==='ideas'){state.declinedIdeas=[];state.ideas.forEach(i=>i.votes=[]);state.availability={};}
        if(phase==='voting' && current==='time')state.availability={};
        state.voteOutcome=undefined;if(phase==='voting'&&current==='ideas')state.declinedIdeas=[];
        state.planningMemberIds=phase==='time'?members(row.id).filter(m=>!state.declinedIdeas?.includes(m.id)).map(m=>m.id):undefined;
        state.votingDeadline=phase==='voting'?Date.now()+86400000:undefined;
        state.autoFinalize=true;
        state.phase=phase;
      } else if (action === 'idea') {
        if (state.locked) return { status: 409, error: 'Plan kilitli. Önce planı yeniden açın.' };
        if(state.phase && state.phase!=='ideas')return {status:409,error:'Fikir toplama aşaması sona erdi.'};
        if (typeof title !== 'string' || !title.trim() || title.length > 150 || state.ideas.length >= 50) return { status: 400, error: 'Geçerli bir fikir girin (en fazla 50 fikir).' };
        const location=req.body.location;
        if(location!=null && (typeof location!=='object'||!Number.isFinite(location.lat)||!Number.isFinite(location.lng)||Math.abs(location.lat)>90||Math.abs(location.lng)>180))return {status:400,error:'Geçerli bir harita noktası seçin.'};
        state.ideas.push({ id: randomUUID(), title: title.trim(), authorId: user.id, votes: [], ...(location ? {location:{lat:location.lat,lng:location.lng,...(typeof location.name==='string'?{name:location.name.slice(0,150)}:{}),...(typeof location.address==='string'?{address:location.address.slice(0,500)}:{})}} : {}) });
        notifySquad(db,row.id,user.id,'idea',`${user.name} bir fikir önerdi: ${title.trim()}`,`idea:${state.ideas.at(-1)!.id}`);
      } else if (action === 'vote'||action==='vote-none') {
        if (state.locked) return { status: 409, error: 'Plan kilitli.' };
        if(state.phase && state.phase!=='voting')return {status:409,error:'Oylama aşaması açık değil.'};
        if(action==='vote-none'){
          state.ideas.forEach(i=>i.votes=i.votes.filter(id=>id!==user.id));state.declinedIdeas=[...new Set([...(state.declinedIdeas||[]),user.id])];
        }else{
          const idea=state.ideas.find(i=>i.id===ideaId);if(!idea)return {status:404,error:'Fikir bulunamadı.'};
          state.declinedIdeas=(state.declinedIdeas||[]).filter(id=>id!==user.id);idea.votes=idea.votes.includes(user.id)?idea.votes.filter(id=>id!==user.id):[...idea.votes,user.id];
        }
        if(members(row.id).every(m=>state.declinedIdeas?.includes(m.id)||state.ideas.some(i=>i.votes.includes(m.id)))){
          const going=members(row.id).filter(m=>state.ideas.some(i=>i.votes.includes(m.id))).map(m=>m.id);
          state.phase=going.length?'time':'ideas';state.planningMemberIds=going.length?going:undefined;state.autoFinalize=true;state.votingDeadline=undefined;advanced=true;
          if(!going.length){state.voteOutcome='all-declined';state.declinedIdeas=[];state.availability={};}
        }
      } else if (action === 'availability') {
        if(state.phase && state.phase!=='time')return {status:409,error:'Önce oylamayı tamamlayın.'};
        if (state.locked) return { status: 409, error: 'Plan kilitli.' };
        if (!Array.isArray(intervals) || intervals.length > 30 || !intervals.every(i => i && Number.isFinite(i.start) && Number.isFinite(i.end) && i.start > Date.now() && i.end > i.start && i.end - i.start <= 86400000 && i.start < Date.now() + 366 * 86400000)) return { status: 400, error: 'Gelecek bir tarih ve geçerli saat aralıkları seçin.' };
        if(!planningMembers(row.id,state).some(m=>m.id===user.id))return {status:409,error:'Önce zaman seçimine katılın.'};
        state.availability[String(user.id)] = intervals;
      } else if (action === 'lock') {
        if (state.locked) return { status: 409, error: 'Plan zaten kilitli.' };
        if(!state.planningMemberIds && members(row.id).some(m=>!state.declinedIdeas?.includes(m.id)&&!state.ideas.some(idea=>idea.votes.includes(m.id))))return {status:409,error:'Tüm üyeler oy vermeden plan kesinleştirilemez.'};
        const idea = state.ideas.find(i => i.id === ideaId);
        if(state.phase && state.phase!=='time')return {status:409,error:'Önce zaman seçimine geçin.'};
        const max = Math.max(...state.ideas.map(i => i.votes.length));
        if (!planningMembers(row.id,state).length || max<1 || !idea || idea.votes.length !== max) return { status: 400, error: 'En çok oy alan fikirlerden birini seçin.' };
        if (!Number.isFinite(start) || !Number.isFinite(end) || start <= Date.now() || end <= start || !planningMembers(row.id,state).every(m => (state.availability[String(m.id)] || []).some(i => i.start <= start && i.end >= end))) return { status: 400, error: 'Bu turdaki tüm katılımcıların müsait olduğu gelecek bir aralık seçin.' };
        finalize(idea,start,end);
      } else if (action === 'reopen') {
        if (state.locked?.id) db.prepare("UPDATE group_plans SET status = 'draft', updated_at = ? WHERE id = ?").run(Date.now(),state.locked.id);
        state.previousLocked=state.locked;state.locked = null; state.phase='time'; state.autoFinalize=false; state.confirmations={};
      } else if (action === 'complete' || action === 'cancel') {
        if (row.owner_id !== user.id) return { status: 403, error: 'Bu işlemi yalnızca grup sahibi yapabilir.' };
        if (!state.locked?.id) return { status: 409, error: 'Kesinleşmiş plan bulunamadı.' };
        const id = state.locked.id;
        db.prepare('UPDATE group_plans SET status = ?, updated_at = ? WHERE id = ?').run(action === 'complete' ? 'completed' : 'cancelled',Date.now(),id);
        notifySquad(db,row.id,user.id,'plan',`${state.locked.title}: ${action === 'complete' ? 'tamamlandı' : 'iptal edildi'}`,`${action}:${id}`);
        if(action==='complete'){
          const plan:any=db.prepare('SELECT * FROM group_plans WHERE id = ?').get(id);
          for(const attendee of JSON.parse(plan.attendees)){const album=newMemory(`plan-${id}`,plan.title,new Date(plan.start).toLocaleDateString('en-CA'),row.id,row.name,plan.location?`https://www.google.com/maps/search/?api=1&query=${JSON.parse(plan.location).lat},${JSON.parse(plan.location).lng}`:'');ensureMemory(db,attendee.id,album);}
        }
        state.guided=undefined;state.placeOptions=[];state.declinedIdeas=[];state.voteOutcome=undefined;state.meetingLocation=undefined;state.previousLocked=undefined;state.votingDeadline=undefined;state.planningMemberIds=undefined;state.confirmations={};
        state.planId = randomUUID(); state.phase='ideas'; state.locked = null; state.ideas = []; state.availability = {};
      } else return { status: 400, error: 'Geçersiz işlem.' };
      if(state.guided&&['guided-response','guided-idea','guided-place','guided-time'].includes(action))settleGuided(refreshed,state,user.id);
      if (['availability','phase','vote','vote-none'].includes(action) && state.phase==='time' && !state.locked && state.autoFinalize!==false) {
        const people = planningMembers(row.id,state);
        const now = Date.now();
        const slot = intersectAvailability(people.map(m => state.availability[String(m.id)] || [])).find(s => s.start > now);
        const wins={...state.authorWins};
        if(state.lastSelection?.planId===state.planId)wins[String(state.lastSelection.authorId)]=Math.max(0,(wins[String(state.lastSelection.authorId)]||0)-1);
        const winner = rotatingWinner(state.ideas,wins);
        if (slot && winner?.votes.length && (state.planningMemberIds || people.every(m => state.ideas.some(i => i.votes.includes(m.id))))) finalize(winner,slot.start,slot.end);
      }
      if(finalized || advanced || ['phase','reopen','complete','cancel','deadline'].includes(action)){
        const label=changeSummary|| (state.voteOutcome==='all-declined'?'Hiçbir fikir uygun bulunmadı. Yeni öneriler ekleyerek tekrar deneyin.':action==='deadline'?`Oylama son tarihi güncellendi: ${new Date(state.votingDeadline!).toLocaleString('tr-TR')}`:finalized?`Plan kesinleşti: ${state.locked!.title} — ${new Date(state.locked!.start).toLocaleString('tr-TR')} – ${new Date(state.locked!.end).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})}${state.locked!.location?`\nBuluşma yeri: ${state.locked!.location.name||'Haritada seçilen nokta'}\nhttps://www.google.com/maps/search/?api=1&query=${state.locked!.location.lat},${state.locked!.location.lng}`:''}`:action==='reopen'?'Plan yeniden açıldı; saat ve yer henüz kesin değil.':action==='complete'?'Buluşma tamamlandı. Anı albümüne bir fotoğraf ekleyebilirsin.':action==='cancel'?'Buluşma iptal edildi.':state.phase==='ideas'?'Fikir toplama yeniden açıldı; önceki oylar ve müsaitlikler sıfırlandı.':state.phase==='voting'?'Oylama başladı. Herkes fikirlere oy verebilir.':'Oylama tamamlandı. Şimdi ortak zaman seçiliyor.');
        const seq=(db.prepare('SELECT COALESCE(MAX(seq),0)+1 AS n FROM group_messages WHERE squad_id=?').get(row.id) as any).n;
        const message={id:randomUUID(),seq,senderId:user.id,sender:'Plan bildirimi',text:label,timestamp:new Date().toISOString()};
        db.prepare('INSERT INTO group_messages VALUES (?,?,?,?,?,?,?)').run(message.id,row.id,seq,user.id,message.sender,label,message.timestamp);state.messageSeq=seq;state.messages=[...state.messages,message].slice(-50);
      }
      db.prepare('UPDATE squads SET state = ?, activity_at = ?, revision = revision + 1 WHERE id = ?').run(JSON.stringify(state), Date.now(),row.id);
      return { value: view(memberGroup(row.id, user.id),user.id) };
    })();
    if ('error' in result) { res.status(result.status).json({ error: result.error }); return; }
    res.json(result.value);
  }));
  return () => stopDeadlines();
}
