import { exportLinkPlans } from './linkPlans';
import { exportSignals } from './engine/signals';
import { migrate } from './migrations';
import type { Express } from 'express';
import type Database from 'better-sqlite3';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { asyncRoute, verifyPassword } from './passwords';
import { mediaDirectory } from './media';
import { notifySquad } from './notifications';

export function eraseAccount(db:Database.Database,id:number,now=Date.now()) {
  if(!db.prepare('SELECT 1 FROM users WHERE id=?').get(id)) {
    db.prepare('INSERT INTO users(id,name,email,username,password_hash,salt,email_verified,deleted_at) VALUES (?,?,?,?,?,?,0,?)').run(id,'Silinmiş kullanıcı',`deleted-${id}-${randomBytes(12).toString('hex')}@invalid.example`,`d_${randomBytes(10).toString('hex')}`,randomBytes(64).toString('hex'),randomBytes(16).toString('hex'),now);
  }
    db.transaction(()=>{
      const user:any=db.prepare('SELECT name FROM users WHERE id=?').get(id);
      // A tombstone preserves referential integrity of shared histories without an active identity.
      db.prepare('UPDATE users SET name=?,email=?,username=?,password_hash=?,salt=?,email_verified=0,deleted_at=? WHERE id=?').run('Silinmiş kullanıcı',`deleted-${id}-${randomBytes(12).toString('hex')}@invalid.example`,`d_${randomBytes(10).toString('hex')}`,randomBytes(64).toString('hex'),randomBytes(16).toString('hex'),now,id);
      for(const table of ['sessions','account_tokens','mail_outbox','user_documents','mutation_receipts','notifications','personal_outings','dismissed_ideas','memory_snoozes','event_attendance','event_announcements','call_participants','social_reactions'])db.prepare(`DELETE FROM ${table} WHERE user_id=?`).run(id);
      for(const table of ['vibe_ads','feed_items','buddies','friend_requests','saved_items'])db.prepare(`DELETE FROM ${table} WHERE owner_id=?`).run(id);
      db.prepare('DELETE FROM error_events WHERE user_id=?').run(id);
      // Restore replay may run against a database that predates these tables.
      for(const [table,column] of [['link_plans','owner_id'],['link_plan_ai_usage','user_id'],['idea_signals','owner_id'],['idea_hidden','user_id'],['idea_settings','user_id']])if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))db.prepare(`DELETE FROM ${table} WHERE ${column}=?`).run(id);
      db.prepare('DELETE FROM friendships WHERE user_low=? OR user_high=?').run(id,id);
      db.prepare('DELETE FROM user_blocks WHERE user_id=? OR blocked_id=?').run(id,id);
      db.prepare('DELETE FROM message_threads WHERE user_low=? OR user_high=?').run(id,id);
      db.prepare("UPDATE direct_messages SET text='[Hesap silindi]' WHERE sender_id=?").run(id);
      db.prepare("UPDATE group_messages SET sender='Silinmiş kullanıcı',text='[Hesap silindi]' WHERE sender_id=?").run(id);
      db.prepare("UPDATE social_comments SET text='[Hesap silindi]',deleted_at=? WHERE user_id=?").run(now,id);
      db.prepare("UPDATE social_posts SET data='{}',meeting_details=NULL,deleted_at=?,moderation_removed=1,revision=revision+1 WHERE author_id=?").run(now,id);
      db.prepare("UPDATE community_events SET title='İptal edilmiş etkinlik',description='',location='',point=NULL,status='cancelled',revision=revision+1 WHERE organizer_id=?").run(id);
      db.prepare('DELETE FROM content_reports WHERE user_id=?').run(id);
      db.prepare('DELETE FROM safety_reports WHERE user_id=?').run(id);
      db.prepare("UPDATE safety_reports SET evidence='{}',status='dismissed' WHERE target_type='message' AND target_id IN (SELECT id FROM direct_messages WHERE sender_id=?)").run(id);
      db.prepare("UPDATE safety_reports SET evidence='{}',status='dismissed' WHERE target_type='event' AND target_id IN (SELECT id FROM community_events WHERE organizer_id=?)").run(id);
      db.prepare('UPDATE media_files SET deleted_at=? WHERE user_id=?').run(now,id);
      for(const row of db.prepare('SELECT * FROM squads').all() as any[]) {
        const state=JSON.parse(row.state);
        const member=!!db.prepare('SELECT 1 FROM squad_members WHERE squad_id=? AND user_id=?').get(row.id,id);
        const authored=(state.ideas||[]).some((idea:any)=>idea.authorId===id);
        if(!member&&!state.guided?.answered?.includes(id)&&!state.guided?.audience?.includes(id)&&!(state.placeOptions||[]).some((p:any)=>p.authorId===id||p.votes.includes(id))&&!state.declinedIdeas?.includes(id)&&!(state.quickPolls||[]).some((p:any)=>p.authorId===id||p.responses?.[String(id)])&&!authored&&!(state.ideas||[]).some((idea:any)=>idea.votes.includes(id))&&!(state.messages||[]).some((m:any)=>m.senderId===id)&&!state.availability?.[String(id)]&&!state.confirmations?.[String(id)]&&!state.authorWins?.[String(id)]&&state.lastSelection?.authorId!==id)continue;
        state.ideas=(state.ideas||[]).filter((idea:any)=>idea.authorId!==id).map((idea:any)=>({...idea,votes:idea.votes.filter((v:number)=>v!==id)}));
        state.quickPolls=(state.quickPolls||[]).filter((p:any)=>p.authorId!==id).map((p:any)=>{delete p.responses[String(id)];return p;});
        state.placeOptions=(state.placeOptions||[]).filter((p:any)=>p.authorId!==id).map((p:any)=>({...p,votes:p.votes.filter((v:number)=>v!==id)}));
        if(state.guided){state.guided.answered=state.guided.answered.filter((v:number)=>v!==id);if(state.guided.audience)state.guided.audience=state.guided.audience.filter((v:number)=>v!==id);}
        delete state.availability?.[String(id)];delete state.confirmations?.[String(id)];delete state.authorWins?.[String(id)];
        if(state.lastSelection?.authorId===id)delete state.lastSelection;
        if(state.declinedIdeas)state.declinedIdeas=state.declinedIdeas.filter((v:number)=>v!==id);
        if(state.planningMemberIds)state.planningMemberIds=state.planningMemberIds.filter((v:number)=>v!==id);
        state.messages=(state.messages||[]).map((m:any)=>m.senderId===id?{...m,sender:'Silinmiş kullanıcı',text:'[Hesap silindi]'}:m);
        if(member||authored){
          if(state.locked?.id)db.prepare("UPDATE group_plans SET status='draft',updated_at=? WHERE id=?").run(now,state.locked.id);
          state.locked=null;state.confirmations={};state.autoFinalize=false;
          if(state.guided){state.guided.stage='collecting';state.guided.collectUntil=now+5*60000;state.guided.voteUntil=state.guided.collectUntil+30*60000;state.guided.answered=[];state.phase='ideas';state.votingDeadline=undefined;}
          if(state.phase==='time'){state.phase='voting';state.votingDeadline=now+86400000;state.planningMemberIds=undefined;}
        }
        db.prepare('DELETE FROM squad_members WHERE squad_id=? AND user_id=?').run(row.id,id);
        const next:any=db.prepare('SELECT user_id FROM squad_members WHERE squad_id=? ORDER BY user_id LIMIT 1').get(row.id);
        const owner=row.owner_id===id?(next?.user_id||id):row.owner_id;
        db.prepare('UPDATE squads SET state=?,owner_id=?,archived_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(state),owner,!next?now:row.archived_at,row.id);
        if(!next)db.prepare("UPDATE squads SET name='Silinmiş grup',description='',invite=?,invite_expires=0 WHERE id=?").run(randomBytes(24).toString('hex'),row.id);
        if(member)notifySquad(db,row.id,id,'plan','Bir üye hesabını sildi. Planı ve katılımcıları yeniden kontrol edin.',`account-deleted:${id}:${row.id}`);
      }
      for(const plan of db.prepare('SELECT id,attendees FROM group_plans').all() as any[]) {
        const attendees=JSON.parse(plan.attendees).map((m:any)=>m.id===id?{id,name:'Silinmiş kullanıcı'}:m);
        db.prepare('UPDATE group_plans SET attendees=? WHERE id=?').run(JSON.stringify(attendees),plan.id);
      }
      // Old replay responses may contain copies of deleted content. Keep fingerprints so retries cannot reapply mutations.
      db.prepare("UPDATE mutation_receipts SET status=410,response=?").run(JSON.stringify({error:'Önceki işlem yanıtı artık saklanmıyor. Güncel veriyi yeniden yükleyin.'}));
      db.prepare("UPDATE notifications SET title='Bir kullanıcı hesabını sildi.' WHERE substr(title,1,?)=?").run(user.name.length,user.name);
      db.prepare('INSERT OR REPLACE INTO account_deletions VALUES (?,?)').run(id,now);
    })();
    // Retryable file tombstones are also cleaned on the next server startup.
    for(const file of db.prepare('SELECT filename FROM media_files WHERE user_id=? AND deleted_at IS NOT NULL').all(id) as {filename:string}[]) {
      try {const target=path.join(mediaDirectory(),file.filename);if(existsSync(target))unlinkSync(target);}catch {console.error(JSON.stringify({event:'deleted_media_cleanup_failed'}));}
    }
}

export function installAccountPrivacy(app:Express,db:Database.Database) {
  migrate(db,'20261019-database-identity',()=>{db.exec('CREATE TABLE IF NOT EXISTS application_metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL)');db.prepare("INSERT OR IGNORE INTO application_metadata VALUES ('instance_id',?)").run(randomUUID());});
  db.exec('CREATE TABLE IF NOT EXISTS account_deletions(user_id INTEGER PRIMARY KEY,deleted_at INTEGER NOT NULL)');
  const attempts=new Map<number,{count:number;until:number}>();
  app.use(['/api/account/export','/api/account/delete'],(req,res,next)=>{
    if(req.method!=='POST'){next();return;}
    const now=Date.now();for(const [id,row]of attempts)if(row.until<=now)attempts.delete(id);
    const id=res.locals.user.id,entry=attempts.get(id)||{count:0,until:now+900000};attempts.set(id,entry);
    if(++entry.count>10){res.setHeader('Retry-After',Math.ceil((entry.until-now)/1000));res.status(429).json({error:'Çok fazla deneme. 15 dakika sonra tekrar deneyin.'});return;}
    next();
  });
  const authenticate=async(id:number,password:unknown,sessionHash:string)=>{
    if(typeof password!=='string'||password.length<10||password.length>128)return false;
    const user:any=db.prepare('SELECT * FROM users WHERE id=? AND deleted_at IS NULL').get(id);
    return await verifyPassword(password,user) && !!db.prepare('SELECT 1 FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND u.password_hash=? AND s.token_hash=? AND s.expires>?').get(id,user.password_hash,sessionHash,Date.now());
  };
  app.post('/api/account/export',asyncRoute(async(req,res)=>{
    const id=res.locals.user.id;
    if(!await authenticate(id,req.body?.password,res.locals.sessionHash)){res.status(401).json({error:'Şifrenizi kontrol edin.'});return;}
    const rows=(table:string,where='user_id = ?')=>db.prepare(`SELECT * FROM ${table} WHERE ${where}`).all(id);
    const profile=db.prepare('SELECT id,name,username,email,email_verified FROM users WHERE id=?').get(id);
    const documents=rows('user_documents').map((row:any)=>({key:row.key,value:JSON.parse(row.value),revision:row.revision}));
    const data={formatVersion:1,exportedAt:new Date().toISOString(),profile,documents,
      posts:rows('social_posts','author_id = ?'),comments:rows('social_comments'),reactions:rows('social_reactions'),
      messages:db.prepare('SELECT id,sender_id,recipient_id,text,created_at FROM direct_messages WHERE sender_id=? OR recipient_id=?').all(id,id),
      groupMessages:rows('group_messages','sender_id = ?'),
      groups:db.prepare('SELECT s.id,s.name,s.description,s.owner_id FROM squads s JOIN squad_members m ON m.squad_id=s.id WHERE m.user_id=?').all(id),
      friendships:db.prepare('SELECT * FROM friendships WHERE user_low=? OR user_high=?').all(id,id),
      events:rows('community_events','organizer_id = ?'),eventAttendance:rows('event_attendance'),callParticipation:rows('call_participants'),
      outings:rows('personal_outings'),dismissedIdeas:rows('dismissed_ideas'),savedItems:rows('saved_items','owner_id = ?'),
      notifications:rows('notifications'),
      linkPlans:exportLinkPlans(db,id),ideaLearning:exportSignals(db,id),
      photos:(rows('media_files') as any[]).filter(f=>!f.deleted_at).map(f=>({id:f.id,mime:f.mime,bytes:f.size,url:`/api/media/${f.id}`})),
      notes:['Fotoğraf dosyaları bu JSON içine gömülmez; photos alanındaki bağlantılardan oturum açıkken ayrı indirilebilir. Hesabı silmeden önce dosyaları indirin.','Parola özetleri, oturum kimlikleri ve doğrulama tokenleri dışa aktarılmaz.']};
    res.setHeader('Content-Disposition','attachment; filename="vibecheck-verilerim.json"');res.json(data);
  }));
  app.post('/api/account/delete',asyncRoute(async(req,res)=>{
    const id=res.locals.user.id;
    if(req.body?.confirmation!=='HESABIMI SİL'){res.status(400).json({error:'Onay alanına HESABIMI SİL yazın.'});return;}
    if(!await authenticate(id,req.body?.password,res.locals.sessionHash)){res.status(401).json({error:'Şifrenizi kontrol edin.'});return;}
    eraseAccount(db,id);
    res.setHeader('Set-Cookie',`vibe_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${process.env.NODE_ENV==='production'?'; Secure':''}`);
    res.json({success:true});
  }));
}
