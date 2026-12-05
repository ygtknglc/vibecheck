import {installParticipation} from './participation';
import {validPoint} from '../src/lib/chatPlanning';
import {areFriends} from './connections';
import { mutation } from './mutations';
import { notify,notifySquad } from './notifications';
import path from 'node:path';
import {mediaDirectory} from './media';
import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import type Database from 'better-sqlite3';
export function installSocial(app: Express, db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS social_posts(id TEXT PRIMARY KEY, author_id INTEGER NOT NULL REFERENCES users(id), data TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS social_reactions(post_id TEXT NOT NULL REFERENCES social_posts(id), user_id INTEGER NOT NULL REFERENCES users(id), type TEXT NOT NULL, PRIMARY KEY(post_id,user_id,type));
    CREATE TABLE IF NOT EXISTS social_comments(id TEXT PRIMARY KEY,post_id TEXT NOT NULL REFERENCES social_posts(id),user_id INTEGER NOT NULL REFERENCES users(id),text TEXT NOT NULL,created_at INTEGER NOT NULL,deleted_at INTEGER);
    CREATE TABLE IF NOT EXISTS user_blocks(user_id INTEGER NOT NULL REFERENCES users(id),blocked_id INTEGER NOT NULL REFERENCES users(id),PRIMARY KEY(user_id,blocked_id));
    CREATE TABLE IF NOT EXISTS content_reports(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),post_id TEXT NOT NULL REFERENCES social_posts(id),reason TEXT NOT NULL,created_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending');`);
  const columns=db.prepare('PRAGMA table_info(social_posts)').all() as any[];
  for(const [name,type] of [['expires_at','INTEGER NOT NULL DEFAULT 0'],['deleted_at','INTEGER'],['revision','INTEGER NOT NULL DEFAULT 0'],['moderation_removed','INTEGER NOT NULL DEFAULT 0'],['memory_id','TEXT'],['audience',"TEXT NOT NULL DEFAULT 'public'"]])if(!columns.some(c=>c.name===name))db.exec(`ALTER TABLE social_posts ADD COLUMN ${name} ${type}`);
  db.prepare('UPDATE social_posts SET expires_at = ? WHERE expires_at = 0').run(Date.now()+7*86400000);
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS social_memory_source ON social_posts(author_id,memory_id) WHERE memory_id IS NOT NULL');
  const blocked=(a:number,b:number)=>!!db.prepare('SELECT 1 FROM user_blocks WHERE (user_id = ? AND blocked_id = ?) OR (user_id = ? AND blocked_id = ?)').get(a,b,b,a);
  const visible=(id:string,userId:number):any=>{
    const row:any=db.prepare('SELECT * FROM social_posts WHERE id = ? AND deleted_at IS NULL AND expires_at > ?').get(id,Date.now());
    return row&&!blocked(userId,row.author_id)&&(row.audience==='public'||row.author_id===userId||areFriends(db,userId,row.author_id))?row:null;
  };
  const list=(userId:number,before=Number.MAX_SAFE_INTEGER,mine=false,kind='all',audience='all')=>{
    const rows:any[]=db.prepare(`SELECT p.*,p.rowid AS cursor,u.name,u.username FROM social_posts p JOIN users u ON u.id=p.author_id
      WHERE p.rowid < ? AND ${mine?'p.author_id = ?':`p.deleted_at IS NULL AND p.expires_at > ? AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.user_id = ? AND b.blocked_id = p.author_id) OR (b.blocked_id = ? AND b.user_id = p.author_id)) AND (p.audience = 'public' OR p.author_id = ? OR EXISTS(SELECT 1 FROM friendships f WHERE f.status='accepted' AND f.user_low = MIN(?,p.author_id) AND f.user_high = MAX(?,p.author_id)))`}
      AND (? = 'all' OR p.audience = ?)
      AND (? = 'all' OR (? = 'memory' AND json_extract(p.data,'$.kind') = 'memory') OR (? = 'ad' AND COALESCE(json_extract(p.data,'$.kind'),'ad') = 'ad')) ORDER BY p.rowid DESC LIMIT 30`).all(...(mine?[before,userId]:[before,Date.now(),userId,userId,userId,userId,userId]),audience,audience,kind,kind,kind);
    return rows.map(row=>{
      const reactions:any[]=db.prepare('SELECT r.user_id,r.type,u.name FROM social_reactions r JOIN users u ON u.id=r.user_id WHERE post_id = ?').all(row.id);
      const comments:any=db.prepare('SELECT COUNT(*) AS count FROM social_comments WHERE post_id = ? AND deleted_at IS NULL').get(row.id);
      const source=JSON.parse(row.data);
      if(source.kind==='memory'){
        const media=(url:string)=>url?.startsWith('/api/media/')?`/api/social/${row.id}/media/${url.slice('/api/media/'.length)}`:url;
        return {id:row.id,cursor:row.cursor,audience:row.audience,authorName:row.name,username:row.username,authorId:row.author_id,owned:row.author_id===userId,revision:row.revision,expiresAt:row.expires_at,deletedAt:row.deleted_at,moderationRemoved:!!row.moderation_removed,type:'memory',likes:reactions.filter(r=>r.type==='like').length,likedByYou:reactions.some(r=>r.type==='like'&&r.user_id===userId),commentsCount:comments.count,timestamp:new Date(row.created_at).toLocaleString('tr-TR'),memoryData:{...source.memory,coverImage:media(source.memory.coverImage),photos:source.memory.photos.map(media)}};
      }
      return {id:row.id,cursor:row.cursor,audience:row.audience,authorName:row.name,username:row.username,authorId:row.author_id,owned:row.author_id===userId,revision:row.revision,expiresAt:row.expires_at,deletedAt:row.deleted_at,moderationRemoved:!!row.moderation_removed,type:'ad',likes:reactions.filter(r=>r.type==='like').length,likedByYou:reactions.some(r=>r.type==='like'&&r.user_id===userId),commentsCount:comments.count,timestamp:new Date(row.created_at).toLocaleString('tr-TR'),adData:{...JSON.parse(row.data),id:row.id,author:row.author_id===userId?'Sen':row.name,authorAvatar:`https://api.dicebear.com/7.x/bottts/svg?seed=${row.author_id}`,interestedUsers:reactions.filter(r=>r.type==='interested'&&!blocked(userId,r.user_id)).map(r=>r.user_id===userId?'Sen':r.name),createdAt:row.created_at}};
    });
  };
  const fields=['activity','tag','location','timeframe','lookingFor'];
  const valid=(body:any)=>(body?.point===undefined||body.point===null||validPoint(body.point))&&fields.every(key=>typeof body?.[key]==='string'&&body[key].trim()&&body[key].length<=(key==='activity'?1000:100));
  const data=(body:any)=>JSON.stringify({...Object.fromEntries(fields.map(key=>[key,body[key].trim()])),...(body.point?{point:{lat:body.point.lat,lng:body.point.lng,name:String(body.point.name||body.location).slice(0,150),address:String(body.point.address||'').slice(0,500)}}:{})});
  app.get('/api/social', (req,res)=>{const before=Number(req.query.before||Number.MAX_SAFE_INTEGER);res.json(list(res.locals.user.id,Number.isFinite(before)?before:Number.MAX_SAFE_INTEGER,false,req.query.type==='memory'?'memory':req.query.type==='ad'?'ad':'all',['public','friends'].includes(String(req.query.audience))?String(req.query.audience):'all'));});
  app.get('/api/social/mine',(_req,res)=>res.json(list(res.locals.user.id,Number.MAX_SAFE_INTEGER,true)));
  app.get('/api/social/blocks',(_req,res)=>res.json(db.prepare('SELECT u.id,u.name FROM user_blocks b JOIN users u ON u.id=b.blocked_id WHERE b.user_id = ?').all(res.locals.user.id)));
  app.post('/api/social/block',mutation(db,(req,res)=>{
    const {userId,blocked:shouldBlock}=req.body||{};
    if(!Number.isInteger(userId)||userId===res.locals.user.id||typeof shouldBlock!=='boolean'||!db.prepare('SELECT id FROM users WHERE id = ?').get(userId)){res.status(400).json({error:'Geçerli bir kullanıcı seçin.'});return;}
    if(shouldBlock)db.prepare('INSERT OR IGNORE INTO user_blocks VALUES (?,?)').run(res.locals.user.id,userId);else db.prepare('DELETE FROM user_blocks WHERE user_id = ? AND blocked_id = ?').run(res.locals.user.id,userId);
    res.json({success:true});
  }));
  app.post('/api/social',mutation(db,(req,res)=>{
    const body=req.body||{};const expires=body.expiresAt??Date.now()+7*86400000;
    if(body.audience!==undefined&&!['public','friends'].includes(body.audience)){res.status(400).json({error:'Paylaşım görünürlüğü geçersiz.'});return;}
    if(!valid(body)||!Number.isFinite(expires)||expires<=Date.now()||expires>Date.now()+366*86400000){res.status(400).json({error:'İlan alanlarını ve gelecek bitiş tarihini kontrol edin.'});return;}
    db.prepare('INSERT INTO social_posts(id,author_id,data,created_at,expires_at,audience) VALUES (?,?,?,?,?,?)').run(randomUUID(),res.locals.user.id,data(body),new Date().toISOString(),expires,body.audience||'public');
    res.status(201).json(list(res.locals.user.id));
  }));
  app.post('/api/social/memories',mutation(db,(req,res)=>{
    const id=req.body?.memoryId;
    if(typeof id!=='string'||id.length>150){res.status(400).json({error:'Geçerli bir anı seçin.'});return;}
    const document:any=db.prepare("SELECT value FROM user_documents WHERE user_id = ? AND key = 'memories'").get(res.locals.user.id);
    const albums=document?JSON.parse(document.value):[];const album=Array.isArray(albums)?albums.find((m:any)=>m.id===id):null;
    if(!album){res.status(404).json({error:'Önce anıyı sunucuya kaydedin.'});return;}
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    if(typeof album.title!=='string'||!album.title.trim()||typeof album.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(album.date)||!Number.isFinite(Date.parse(album.date))||album.date>today){res.status(400).json({error:'Yalnızca gerçekleşmiş buluşmaların anılarını paylaşabilirsin.'});return;}
    if(id.startsWith('plan-')){const plan:any=db.prepare('SELECT status,attendees FROM group_plans WHERE id = ?').get(id.slice(5));if(!plan||plan.status!=='completed'||!JSON.parse(plan.attendees).some((m:any)=>m.id===res.locals.user.id)){res.status(403).json({error:'Bu tamamlanmış plana katılımın doğrulanamadı.'});return;}}
    const urls=[album.coverImage,...(Array.isArray(album.photos)?album.photos:[])].filter(Boolean);
    if(urls.some((url:any)=>typeof url!=='string'||(!/^data:image\/(jpeg|png|webp);base64,/.test(url)&&(!url.startsWith('/api/media/')||!db.prepare('SELECT id FROM media_files WHERE id = ? AND user_id = ? AND deleted_at IS NULL').get(url.slice('/api/media/'.length),res.locals.user.id))))){res.status(400).json({error:'Fotoğraflar bu hesaba ait ve erişilebilir olmalı.'});return;}
    const memory={id:album.id,squadId:'',squadName:String(album.squadName||'').slice(0,80),title:album.title.slice(0,100),venue:String(album.venue||'').slice(0,500),date:album.date,coverImage:album.coverImage||'',photos:Array.isArray(album.photos)?album.photos:[],attendees:[],category:String(album.category||'Buluşma').slice(0,60),recap:{mvp:'',funniestMoment:'',vibeScore:'',notes:String(album.recap?.notes||'').slice(0,1000)}};
    const previous:any=db.prepare('SELECT id,moderation_removed FROM social_posts WHERE author_id = ? AND memory_id = ?').get(res.locals.user.id,id);
    if(previous?.moderation_removed){res.status(403).json({error:'İnceleme sonucu kaldırılan paylaşım tekrar yayımlanamaz.'});return;}
    const postId=previous?.id||randomUUID();const data=JSON.stringify({kind:'memory',memory});
    if(previous)db.prepare('UPDATE social_posts SET data = ?,deleted_at = NULL,expires_at = ?,revision = revision+1 WHERE id = ?').run(data,Date.now()+366*86400000,postId);
    else db.prepare('INSERT INTO social_posts(id,author_id,data,created_at,expires_at,memory_id) VALUES (?,?,?,?,?,?)').run(postId,res.locals.user.id,data,new Date().toISOString(),Date.now()+366*86400000,id);
    res.json({success:true,postId});
  }));
  const sharePeople=(userId:number)=>db.prepare(`SELECT DISTINCT u.id,u.name,u.username FROM users u WHERE u.id!=? AND u.deleted_at IS NULL AND (EXISTS(SELECT 1 FROM friendships f WHERE f.user_low=MIN(?,u.id) AND f.user_high=MAX(?,u.id) AND f.status='accepted') OR EXISTS(SELECT 1 FROM message_threads t WHERE t.user_low=MIN(?,u.id) AND t.user_high=MAX(?,u.id) AND t.status='accepted')) ORDER BY u.name LIMIT 100`).all(userId,userId,userId,userId,userId) as {id:number;name:string;username:string}[];
  const shareGroup=(groupId:string,me:number)=>db.prepare('SELECT s.* FROM squads s JOIN squad_members m ON m.squad_id=s.id WHERE s.id=? AND m.user_id=? AND s.archived_at IS NULL').get(groupId,me) as any;
  const groupAllowed=(postId:string,gid:string,me:number)=>{const people=db.prepare('SELECT user_id FROM squad_members WHERE squad_id=?').all(gid) as {user_id:number}[];return people.every(p=>!blocked(me,p.user_id)&&!!visible(postId,p.user_id));};
  app.get('/api/social/:id/share-targets',(req,res)=>{const me=res.locals.user.id;if(!visible(req.params.id,me)){res.status(404).json({error:'Paylaşım bulunamadı.'});return;}
    const people=sharePeople(me).filter(p=>!blocked(me,p.id)).map(p=>({...p,allowed:!!visible(req.params.id,p.id)}));
    const groups=(db.prepare('SELECT s.id,s.name FROM squads s JOIN squad_members m ON m.squad_id=s.id WHERE m.user_id=? AND s.archived_at IS NULL ORDER BY s.name').all(me) as {id:string;name:string}[]).map(g=>({...g,allowed:groupAllowed(req.params.id,g.id,me)}));res.json({people,groups});
  });
  app.post('/api/social/:id/share',mutation(db,(req,res)=>{
    const me=res.locals.user.id;const post=visible(req.params.id,me);if(!post){res.status(404).json({error:'Paylaşım bulunamadı.'});return;}
    const {userId,groupId}=req.body||{};if((userId!==undefined)===(groupId!==undefined)){res.status(400).json({error:'Bir kişi veya grup seç.'});return;}
    const source=JSON.parse(post.data);const author=db.prepare('SELECT name,username FROM users WHERE id=?').get(post.author_id) as {name:string;username:string};
    const text=(source.kind==='memory'?`Akıştan bir anı · @${author.username}\n${source.memory.title}\n${source.memory.date} · ${source.memory.venue||''}`:`Akıştan bir çağrı · @${author.username}\n${source.activity}\n${source.location} · ${source.timeframe} · ${source.lookingFor}${source.point?`\nhttps://www.google.com/maps/search/?api=1&query=${source.point.lat},${source.point.lng}`:''}`).slice(0,2000);
    const id=randomUUID();
    if(groupId!==undefined){if(typeof groupId!=='string'||!shareGroup(groupId,me)){res.status(404).json({error:'Üyesi olduğun grup bulunamadı.'});return;}if(!groupAllowed(post.id,groupId,me)){res.status(403).json({error:'Bu paylaşım grubun tüm üyelerine açık değil.'});return;}
      db.transaction(()=>{const group=shareGroup(groupId,me);const state=JSON.parse(group.state);const latest=db.prepare('SELECT COALESCE(MAX(seq),0)+1 AS n FROM group_messages WHERE squad_id=?').get(groupId) as {n:number};const m={id,seq:latest.n,senderId:me,sender:res.locals.user.name,text,timestamp:new Date().toISOString()};db.prepare('INSERT INTO group_messages VALUES (?,?,?,?,?,?,?)').run(id,groupId,m.seq,me,m.sender,text,m.timestamp);state.messages=[...state.messages,m].slice(-50);state.messageSeq=m.seq;db.prepare('UPDATE squads SET state=?,activity_at=?,revision=revision+1 WHERE id=?').run(JSON.stringify(state),Date.now(),groupId);notifySquad(db,groupId,me,'message',`${res.locals.user.name} bir paylaşım gönderdi.`,`message:${id}`);})();res.json({success:true,groupId,messageId:id});return;
    }
    if(!Number.isSafeInteger(userId)||blocked(me,userId)||!sharePeople(me).some(p=>p.id===userId)){res.status(403).json({error:'Arkadaşını veya açık bir konuşmayı seç.'});return;}if(!visible(post.id,userId)){res.status(403).json({error:'Bu kişi paylaşımı göremiyor.'});return;}
    db.transaction(()=>{db.prepare("INSERT OR IGNORE INTO message_threads(user_low,user_high,requested_by,status) VALUES (?,?,?,'accepted')").run(Math.min(me,userId),Math.max(me,userId),me);db.prepare('INSERT INTO direct_messages VALUES (?,?,?,?,?)').run(id,me,userId,text.slice(0,1000),Date.now());notify(db,userId,'message',`${res.locals.user.name} sana bir paylaşım gönderdi.`,`dm:${id}`);})();res.json({success:true,userId,messageId:id});
  }));
  app.get('/api/social/:id/media/:mediaId',(req,res)=>{
    const post=visible(req.params.id,res.locals.user.id);if(!post){res.status(404).end();return;}
    const source=JSON.parse(post.data);const url=`/api/media/${req.params.mediaId}`;
    if(source.kind!=='memory'||![source.memory.coverImage,...source.memory.photos].includes(url)){res.status(404).end();return;}
    const file:any=db.prepare('SELECT * FROM media_files WHERE id = ? AND user_id = ? AND deleted_at IS NULL').get(req.params.mediaId,post.author_id);
    if(!file){res.status(404).end();return;}res.setHeader('Cache-Control','private, no-store');res.type(file.mime);res.sendFile(path.join(mediaDirectory(),file.filename));
  });
  app.post('/api/social/:id/manage',mutation(db,(req,res)=>{
    const row:any=db.prepare('SELECT * FROM social_posts WHERE id = ? AND author_id = ?').get(req.params.id,res.locals.user.id);
    if(!row){res.status(404).json({error:'İlan bulunamadı.'});return;}
    const {action,expectedRevision,expiresAt}=req.body||{};
    if(expectedRevision!==row.revision){res.status(409).json({error:'İlan başka bir yerde değişti. Güncel sürümü açıp tekrar deneyin.'});return;}
    if(action==='edit'&&JSON.parse(row.data).kind==='memory'){res.status(400).json({error:'Anıyı albümünden güncelleyip tekrar paylaşın.'});return;}
    if(action==='edit'){
      const previous=JSON.parse(row.data);const edited={...req.body,...(req.body.point===undefined&&previous.point&&req.body.location===previous.location?{point:previous.point}:{})};
      if((req.body.audience!==undefined&&!['public','friends'].includes(req.body.audience))||!valid(edited)||!Number.isFinite(expiresAt)||expiresAt<=Date.now()||expiresAt>Date.now()+366*86400000){res.status(400).json({error:'İlan alanlarını ve bitiş tarihini kontrol edin.'});return;}
      db.prepare('UPDATE social_posts SET data = ?,expires_at = ?,audience = ?,revision = revision + 1 WHERE id = ?').run(data(edited),expiresAt,req.body.audience||row.audience,row.id);
    }else if(action==='delete')db.prepare('UPDATE social_posts SET deleted_at = ?,revision = revision + 1 WHERE id = ?').run(Date.now(),row.id);
    else if(action==='restore'&&row.moderation_removed){res.status(403).json({error:'İnceleme sonucu kaldırılan ilanı geri alamazsınız.'});return;}
    else if(action==='restore')db.prepare('UPDATE social_posts SET deleted_at = NULL,revision = revision + 1 WHERE id = ?').run(row.id);
    else{res.status(400).json({error:'Geçersiz işlem.'});return;}
    res.json({success:true});
  }));
  app.post('/api/social/:id/report',mutation(db,(req,res)=>{
    const post=visible(req.params.id,res.locals.user.id);const reason=req.body?.reason;
    if(!post){res.status(404).json({error:'İlan bulunamadı.'});return;}
    if(typeof reason!=='string'||!reason.trim()||reason.length>500){res.status(400).json({error:'Bildirim nedenini belirtin.'});return;}
    const id=randomUUID();db.prepare('INSERT INTO content_reports(id,user_id,post_id,reason,created_at) VALUES (?,?,?,?,?)').run(id,res.locals.user.id,post.id,reason.trim(),Date.now());
    res.json({success:true,reportId:id});
  }));
  app.get('/api/social/:id/comments',(req,res)=>{
    if(!visible(req.params.id,res.locals.user.id)){res.status(404).json({error:'İlan bulunamadı.'});return;}
    const comments:any[]=db.prepare('SELECT c.*,u.name FROM social_comments c JOIN users u ON u.id=c.user_id WHERE c.post_id = ? AND c.deleted_at IS NULL ORDER BY c.created_at DESC LIMIT 50').all(req.params.id);
    res.json(comments.filter(c=>!blocked(res.locals.user.id,c.user_id)).map(c=>({...c,owned:c.user_id===res.locals.user.id})));
  });
  app.post('/api/social/:id/comments',mutation(db,(_req,res)=>{res.status(410).json({error:'Yorumlar kapatıldı. İlan sahibine mesaj yazabilirsin.'});}));
  app.post('/api/social/:id/comments/:commentId/delete',mutation(db,(req,res)=>{
    const result=db.prepare('UPDATE social_comments SET deleted_at = ? WHERE id = ? AND post_id = ? AND user_id = ?').run(Date.now(),req.params.commentId,req.params.id,res.locals.user.id);
    if(!result.changes){res.status(404).json({error:'Yorum bulunamadı.'});return;}res.json({success:true});
  }));
  app.post('/api/social/:id/reaction',mutation(db,(req,res)=>{
    const type=req.body?.type;if(!['like','interested'].includes(type)){res.status(400).json({error:'Geçersiz tepki.'});return;}
    if(!visible(req.params.id,res.locals.user.id)){res.status(404).json({error:'İlan bulunamadı.'});return;}
    const deleted=db.prepare('DELETE FROM social_reactions WHERE post_id = ? AND user_id = ? AND type = ?').run(req.params.id,res.locals.user.id,type);
    if(!deleted.changes)db.prepare('INSERT INTO social_reactions VALUES (?,?,?)').run(req.params.id,res.locals.user.id,type);
    res.json(list(res.locals.user.id));
  }));
  installParticipation(app,db);
}
